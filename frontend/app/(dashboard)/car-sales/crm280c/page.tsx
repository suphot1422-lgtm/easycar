"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileSpreadsheet,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Save,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Crm280FilterBar } from "./Crm280FilterBar"
import { Crm280HeaderCard } from "./Crm280HeaderCard"
import {
  BankLookupModal,
  CancelConfirmModal,
  OrderLookupModal,
  PayerLookupModal,
} from "./Crm280Modals"
import { Crm280PrintModal } from "./Crm280PrintModal"
import {
  BankOption,
  BRANCH_CASH_BANK,
  BranchOption,
  CompanyOption,
  getFirstOfMonthDDMMYY,
  getTodayDDMMYY,
  OtherReceiptDetail,
  OtherReceiptFormState,
  OtherReceiptItem,
} from "./types"

function createBlankForm(company = "99", branch = "00"): OtherReceiptFormState {
  const today = getTodayDDMMYY()
  const yy = parseInt(today.slice(-2), 10) || 26
  return {
    status: "A",
    company_code: company,
    branch_code: branch,
    receipt_date: today,
    pay_category: "1",
    order_year: yy,
    order_no: 0,
    customer_type: "2",
    customer_code: "2994499",
    customer_name: "ค่าล้างรถ",
    customer_address: "",
    chassis_no: "",
    model_name: "",
    payment_type: "1",
    amount: 0,
    clearing_type: "",
    bank_code: BRANCH_CASH_BANK[branch] || "SUR",
    bank_name: "",
    cheque_no: "",
    cheque_date: "",
    service_type_desc: "ค่าล้างรถ",
    narration: "ค่าล้างรถ",
    is_editable: true,
    is_cancellable: true,
  }
}

export default function OtherReceiptsPage() {
  const router = useRouter()
  const [screen, setScreen] = useState<"list" | "entry">("list")

  // Lookups
  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [banks, setBanks] = useState<BankOption[]>([])

  // Screen 1 List & Filters
  const [items, setItems] = useState<OtherReceiptItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [companyFilter, setCompanyFilter] = useState("ALL")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [paymentTypeFilter, setPaymentTypeFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [fromDate, setFromDate] = useState(getFirstOfMonthDDMMYY())
  const [toDate, setToDate] = useState(getTodayDDMMYY())
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [selectedDocNo, setSelectedDocNo] = useState<number | null>(null)

  // Screen 2 Entry Form
  const [formData, setFormData] = useState<OtherReceiptFormState>(createBlankForm())
  const [nextDocNo, setNextDocNo] = useState<number>(0)
  const [isEditMode, setIsEditMode] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState("")
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({})

  // Modals
  const [orderLookupOpen, setOrderLookupOpen] = useState(false)
  const [payerLookupOpen, setPayerLookupOpen] = useState(false)
  const [bankLookupOpen, setBankLookupOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<OtherReceiptItem | null>(null)
  const [cancelSubmitting, setCancelSubmitting] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<OtherReceiptDetail | null>(null)

  useEffect(() => {
    fetch("/api/car/crm280c/lookups")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setCompanies(d.companies || [])
          setBranches(d.branches || [])
          setBanks(d.banks || [])
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm)
      setPage(1)
    }, 180)
    return () => clearTimeout(t)
  }, [searchTerm])

  const fetchReceipts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: "10" })
      if (companyFilter !== "ALL") params.append("company_code", companyFilter)
      if (branchFilter !== "ALL") params.append("branch_code", branchFilter)
      if (paymentTypeFilter !== "ALL") params.append("payment_type", paymentTypeFilter)
      if (statusFilter !== "ALL") params.append("status", statusFilter)
      if (actionFilter !== "ALL") params.append("action_filter", actionFilter)
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      if (debouncedSearch) params.append("search", debouncedSearch)

      const res = await fetch(`/api/car/crm280c/receipts?${params}`)
      if (res.ok) {
        const d = await res.json()
        setItems(d.items || [])
        setTotalCount(d.total_count || 0)
        setTotalAmount(d.total_amount || 0)
        setTotalPages(d.total_pages || 1)
      }
    } finally {
      setLoading(false)
    }
  }, [companyFilter, branchFilter, paymentTypeFilter, statusFilter, actionFilter, fromDate, toDate, debouncedSearch, page])

  useEffect(() => {
    fetchReceipts()
  }, [fetchReceipts])

  useEffect(() => {
    if (screen !== "entry" || isEditMode) return
    const q = new URLSearchParams({
      company_code: formData.company_code,
      branch_code: formData.branch_code,
      receipt_date: formData.receipt_date,
    })
    fetch(`/api/car/crm280c/next-no?${q.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.next_doc_no === "number") setNextDocNo(d.next_doc_no)
      })
      .catch(() => {})
  }, [screen, isEditMode, formData.company_code, formData.branch_code, formData.receipt_date])

  const handleLookupOrderByNo = useCallback(async (yr: number, ordNo: number) => {
    if (!ordNo || ordNo <= 0) return
    try {
      const q = new URLSearchParams({
        company_code: formData.company_code,
        branch_code: formData.branch_code,
        search: String(ordNo),
        limit: "10",
      })
      const res = await fetch(`/api/car/crm280c/lookups/booking-orders?${q.toString()}`)
      if (!res.ok) return
      const d = await res.json()
      const items = Array.isArray(d?.items) ? d.items : []
      const match = items.find((o: { order_no: number; order_year: number }) => o.order_no === ordNo && (!yr || o.order_year === yr)) || items.find((o: { order_no: number }) => o.order_no === ordNo)
      if (!match) {
        setFormError(`ไม่พบเลขที่ใบคำขอซื้อรถยนต์ ${yr}/${ordNo}`)
        return
      }
      setFormError("")
      setFormData((prev) => ({
        ...prev,
        order_year: match.order_year,
        order_no: match.order_no,
        chassis_no: match.chassis_no || match.frame_no || "",
        model_name: match.model_name || match.model_code || "",
        customer_name: prev.pay_category === "2" ? (match.customer_name || prev.customer_name) : prev.customer_name,
      }))
    } catch {}
  }, [formData.company_code, formData.branch_code])


  const handleOpenNew = useCallback(() => {
    const cmp = companyFilter !== "ALL" ? companyFilter : "99"
    const brn = branchFilter !== "ALL" ? branchFilter : "00"
    const blank = createBlankForm(cmp, brn)
    const bankMatch = banks.find((b) => b.code === blank.bank_code)
    if (bankMatch) blank.bank_name = bankMatch.name
    setFormData(blank)
    setIsEditMode(false)
    setFormError("")
    setFieldErrors({})
    setScreen("entry")
  }, [companyFilter, branchFilter, banks])

  const handleOpenDetail = useCallback(async (item: OtherReceiptItem) => {
    setFormError("")
    setFieldErrors({})
    const res = await fetch(
      `/api/car/crm280c/receipts/${item.doc_no}?year_2d=${item.doc_year}&company_code=${item.company_code}&branch_code=${item.branch_code}`
    )
    if (!res.ok) return
    const d: OtherReceiptDetail = await res.json()
    setFormData({
      doc_no: d.doc_no,
      doc_year: d.doc_year,
      status: d.status,
      company_code: d.company_code,
      branch_code: d.branch_code,
      receipt_date: d.receipt_date,
      pay_category: d.pay_category || "1",
      order_year: parseInt(d.order_year_code || String(d.doc_year || 26), 10),
      order_no: d.booking_order_no || 0,
      customer_type: d.customer_code.startsWith("1") || d.customer_code.startsWith("2") ? "2" : "1",
      customer_code: d.customer_code,
      customer_name: d.customer_name,
      customer_address: d.customer_address1 || "",
      chassis_no: d.chassis_no || "",
      model_name: d.model_name || "",
      payment_type: d.payment_type || "1",
      amount: d.amount,
      clearing_type: d.clearing_type || "L",
      bank_code: d.bank_code || "",
      bank_name: d.bank_name || "",
      cheque_no: d.cheque_no || "",
      cheque_date: d.cheque_date || "",
      narration: d.narration || "",
      is_editable: d.is_editable,
      is_cancellable: d.is_cancellable,
      is_locked_ym1: d.is_locked_ym1,
      gl_entries: d.gl_entries,
    })
    setIsEditMode(true)
    setScreen("entry")
  }, [])

  const handleOpenPrint = useCallback(async (item: OtherReceiptItem | OtherReceiptFormState) => {
    if (!item.doc_no) return
    const q = new URLSearchParams()
    if (item.doc_year) q.append("year_2d", String(item.doc_year))
    if (item.company_code) q.append("company_code", item.company_code)
    if (item.branch_code) q.append("branch_code", item.branch_code)
    const res = await fetch(`/api/car/crm280c/receipts/${item.doc_no}?${q}`)
    if (res.ok) {
      setPrintDetail(await res.json())
      setPrintOpen(true)
    }
  }, [])

  const handleSave = useCallback(async () => {
    const errs: Record<string, boolean> = {}
    if (!formData.receipt_date) errs.receipt_date = true
    if (!formData.customer_code && !formData.customer_name) {
      errs.customer_code = true
      errs.customer_name = true
    }
    if (!formData.amount || formData.amount <= 0) errs.amount = true
    if (!formData.bank_code) errs.bank_code = true
    if (formData.payment_type === "2" || formData.payment_type === "3") {
      if (!formData.cheque_no) errs.cheque_no = true
      if (!formData.cheque_date) errs.cheque_date = true
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs)
      setFormError("กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วนและถูกต้อง")
      return
    }

    setSubmitting(true)
    setFormError("")
    try {
      const url = isEditMode && formData.doc_no
        ? `/api/car/crm280c/receipts/${formData.doc_no}`
        : "/api/car/crm280c/receipts"
      const method = isEditMode && formData.doc_no ? "PUT" : "POST"
      const parsedYear = formData.receipt_date
        ? parseInt(formData.receipt_date.split("/")[2] || "", 10)
        : NaN
      const payload = isEditMode
        ? {
            ...formData,
            doc_year:
              formData.doc_year ||
              (Number.isFinite(parsedYear) ? parsedYear : undefined),
          }
        : formData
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
      setScreen("list")
      fetchReceipts()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setSubmitting(false)
    }
  }, [formData, isEditMode, fetchReceipts])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCancelSubmitting(true)
    try {
      const q = new URLSearchParams({
        year_2d: String(cancelTarget.doc_year),
        company_code: cancelTarget.company_code,
        branch_code: cancelTarget.branch_code,
      })
      const res = await fetch(`/api/car/crm280c/receipts/${cancelTarget.doc_no}/cancel?${q}`, {
        method: "POST",
      })
      const d = await res.json()
      if (!res.ok) {
        setFormError(d.detail || "ไม่สามารถยกเลิกเอกสารได้")
        setCancelOpen(false)
        return
      }
      setCancelOpen(false)
      setCancelTarget(null)
      setScreen("list")
      fetchReceipts()
    } finally {
      setCancelSubmitting(false)
    }
  }, [cancelTarget, fetchReceipts])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && screen === "list") {
        e.preventDefault()
        handleOpenNew()
      } else if (e.key === "F3" && screen === "list") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F8" && screen === "entry" && formData.doc_no) {
        e.preventDefault()
        handleOpenPrint(formData)
      } else if (e.key === "F12") {
        e.preventDefault()
        if (orderLookupOpen) setOrderLookupOpen(false)
        else if (payerLookupOpen) setPayerLookupOpen(false)
        else if (bankLookupOpen) setBankLookupOpen(false)
        else if (cancelOpen) setCancelOpen(false)
        else if (printOpen) setPrintOpen(false)
        else if (screen === "entry") setScreen("list")
        else router.push("/car-sales")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [screen, formData, orderLookupOpen, payerLookupOpen, bankLookupOpen, cancelOpen, printOpen, handleOpenNew, handleOpenPrint, router])


  const isReadOnly = isEditMode && !formData.is_editable

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "OR-LIST",
      reportTitle: "ทะเบียนใบรับเงินอื่นๆ",
      params: {
        ช่วงวันที่: `${fromDate} - ${toDate}`,
        สาขา: branchFilter === "ALL" ? "ทั้งหมด" : branchFilter,
      },
      headers: ["เลขที่เอกสาร", "วันที่", "สาขา", "รหัสผู้จ่าย", "ชื่อผู้จ่าย", "วิธีรับเงิน", "จำนวนเงิน", "หมายเหตุ", "สถานะ"],
      rows: items.map((i) => [
        String(i.doc_no).padStart(6, "0"),
        i.receipt_date,
        i.branch_code,
        i.customer_code,
        i.customer_name,
        i.payment_type_name,
        i.amount,
        i.narration || "-",
        i.status_name,
      ]),
      summary: { จำนวนรายการ: totalCount, ยอดรวมสะสม: totalAmount },
    })
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Top Bar */}
      <div className="shrink-0 flex items-center justify-between px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-emerald-600 text-white flex items-center justify-center">
            <Receipt className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              บันทึก / แก้ไข รับเงินอื่นๆ
            </h1>
            <p className="text-[11px] text-slate-500">
              {screen === "list"
                ? "รายการใบรับเงินอื่นๆ ที่บันทึกในระบบ"
                : isEditMode
                ? `เอกสารเลขที่ ${String(formData.doc_no || 0).padStart(6, "0")}${isReadOnly ? " (ดูข้อมูลอย่างเดียว)" : " (แก้ไขข้อมูล)"}`
                : "สร้างใบรับเงินอื่นๆ ฉบับใหม่"}
            </p>
          </div>
        </div>

        {screen === "list" && (
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={fetchReceipts} className="h-7 text-xs">
              <RefreshCw className={cn("w-3.5 h-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรชข้อมูล
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleExportExcel}
              className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1" />
              ส่งออก Excel
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/car-sales")}
              className="h-7 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" />
              ออก (F12)
            </Button>
          </div>
        )}
      </div>

      {screen === "list" ? (
        <>
          <Crm280FilterBar
            companies={companies}
            branches={branches}
            companyFilter={companyFilter}
            branchFilter={branchFilter}
            paymentTypeFilter={paymentTypeFilter}
            statusFilter={statusFilter}
            actionFilter={actionFilter}
            fromDate={fromDate}
            toDate={toDate}
            searchTerm={searchTerm}
            onCompanyChange={(v) => { setCompanyFilter(v); setPage(1) }}
            onBranchChange={(v) => { setBranchFilter(v); setPage(1) }}
            onPaymentTypeChange={(v) => { setPaymentTypeFilter(v); setPage(1) }}
            onStatusChange={(v) => { setStatusFilter(v); setPage(1) }}
            onActionFilterChange={(v) => { setActionFilter(v); setPage(1) }}
            onFromDateChange={(v) => { setFromDate(v); setPage(1) }}
            onToDateChange={(v) => { setToDate(v); setPage(1) }}
            onSearchChange={setSearchTerm}
          />

          {/* Table */}
          <div className="flex-1 min-h-0 overflow-auto p-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <Table className="w-full text-xs">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                  <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-10 py-2 px-2 text-center font-bold">#</TableHead>
                    <TableHead className="w-20 py-2 px-2 text-center font-bold">สถานะ</TableHead>
                    <TableHead className="w-24 py-2 px-2 font-bold">เลขที่เอกสาร</TableHead>
                    <TableHead className="w-20 py-2 px-2 font-bold">วันที่</TableHead>
                    <TableHead className="w-16 py-2 px-2 text-center font-bold">สาขา</TableHead>
                    <TableHead className="py-2 px-2 font-bold">ผู้จ่าย / คู่ค้า</TableHead>
                    <TableHead className="w-24 py-2 px-2 font-bold">วิธีรับเงิน</TableHead>
                    <TableHead className="py-2 px-2 font-bold">หมายเหตุ</TableHead>
                    <TableHead className="w-28 py-2 px-2 text-right font-bold">จำนวนเงิน</TableHead>
                    <TableHead className="w-40 py-2 px-2 text-center font-bold">การจัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-10 text-slate-500">
                        กำลังโหลดข้อมูล...
                      </TableCell>
                    </TableRow>
                  ) : items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-10 text-slate-500">
                        ไม่พบรายการใบรับเงินอื่นๆ ในช่วงที่เลือก
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((item, idx) => (
                      <TableRow
                        key={`${item.doc_year}-${item.company_code}-${item.branch_code}-${item.doc_no}`}
                        onClick={() => setSelectedDocNo(item.doc_no)}
                        onDoubleClick={() => handleOpenDetail(item)}
                        className={cn(
                          "cursor-pointer divide-x divide-slate-100 dark:divide-slate-800 hover:bg-blue-50/70 dark:hover:bg-slate-800/70",
                          selectedDocNo === item.doc_no && "bg-amber-50 dark:bg-amber-950/30"
                        )}
                      >
                        <TableCell className="py-1.5 px-2 text-center text-slate-500">
                          {(page - 1) * 10 + idx + 1}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center">
                          <Badge
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-semibold",
                              item.status === "C"
                                ? "bg-rose-100 text-rose-700 hover:bg-rose-100"
                                : "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                            )}
                          >
                            {item.status_name}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-1.5 px-2 font-mono font-bold">
                          {String(item.doc_no).padStart(6, "0")}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 font-mono">{item.receipt_date}</TableCell>
                        <TableCell className="py-1.5 px-2 text-center font-mono">{item.branch_code}</TableCell>
                        <TableCell className="py-1.5 px-2">
                          <span className="font-mono text-slate-500 mr-1.5">{item.customer_code}</span>
                          <span className="font-semibold">{item.customer_name}</span>
                        </TableCell>
                        <TableCell className="py-1.5 px-2">{item.payment_type_name}</TableCell>
                        <TableCell className="py-1.5 px-2 max-w-[200px] truncate text-slate-600 dark:text-slate-300">
                          {item.narration || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-right font-mono font-bold">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenDetail(item)}
                              className="h-6 px-2 text-[11px]"
                            >
                              {item.is_editable ? <Edit3 className="w-3 h-3 mr-1" /> : <Eye className="w-3 h-3 mr-1" />}
                              {item.is_editable ? "แก้ไข" : "ดูข้อมูล"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenPrint(item)}
                              className="h-6 px-2 text-[11px]"
                              title="พิมพ์ใบรับเงิน"
                            >
                              <Printer className="w-3 h-3" />
                            </Button>
                            {item.is_cancellable && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => { setCancelTarget(item); setCancelOpen(true) }}
                                className="h-6 px-2 text-[11px] text-rose-600 hover:text-rose-700"
                                title="ยกเลิกเอกสาร"
                              >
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
          </div>

          {/* Screen 1 Footer (2 Tiers) */}
          <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between text-xs">
              <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
                <span>ทั้งหมด <strong className="text-slate-900 dark:text-white">{totalCount}</strong> รายการ (แสดงหน้าละ 10 แถว)</span>
                <span>ยอดรวมสะสม <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="px-2 font-mono">หน้า {page} / {totalPages}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleOpenNew}
                className="h-7 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4 mr-1" />
                เพิ่มใบรับเงินอื่นๆ (F1)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => router.push("/car-sales")}
                className="h-7 px-4 text-xs"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Screen 2 Entry Form */}
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden">
            <Crm280HeaderCard
              formData={formData}
              isReadOnly={isReadOnly}
              isEditMode={isEditMode}
              nextDocNo={nextDocNo}
              companies={companies}
              branches={branches}
              formError={formError}
              fieldErrors={fieldErrors}
              onUpdateField={(patch, clearKeys) => {
                setFormData((prev) => ({ ...prev, ...patch }))
                if (clearKeys && clearKeys.length > 0) {
                  setFieldErrors((prev) => {
                    const next = { ...prev }
                    clearKeys.forEach((k) => delete next[k])
                    return next
                  })
                  setFormError("")
                }
              }}
              onOpenOrderLookup={() => setOrderLookupOpen(true)}
              onLookupOrderByNo={handleLookupOrderByNo}
              onOpenPayerLookup={() => setPayerLookupOpen(true)}
              onOpenBankLookup={() => setBankLookupOpen(true)}
            />
          </div>

          {/* Screen 2 Footer */}
          <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between">
            <div className="text-xs text-slate-500">
              {formData.is_locked_ym1 && (
                <span className="text-rose-600 font-semibold">
                  เอกสารนี้ถูกนำไปตั้งเบิกหรือตัดจ่ายแล้ว (ดูข้อมูลอย่างเดียว)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={handleSave}
                  className="h-7 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5 mr-1" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                </Button>
              )}
              {formData.doc_no && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrint(formData)}
                  className="h-7 px-3 text-xs"
                >
                  <Printer className="w-3.5 h-3.5 mr-1" />
                  พิมพ์ใบรับเงิน (F8)
                </Button>
              )}
              {isEditMode && formData.is_cancellable && formData.doc_no && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCancelTarget({
                      doc_no: formData.doc_no!,
                      doc_year: formData.doc_year || 26,
                      receipt_date: formData.receipt_date,
                      receipt_date_raw: 0,
                      company_code: formData.company_code,
                      branch_code: formData.branch_code,
                      customer_code: formData.customer_code,
                      customer_name: formData.customer_name,
                      amount: formData.amount,
                      payment_type: formData.payment_type,
                      payment_type_name: "",
                      status: formData.status,
                      status_name: "",
                      is_editable: formData.is_editable,
                      is_cancellable: formData.is_cancellable,
                    })
                    setCancelOpen(true)
                  }}
                  className="h-7 px-3 text-xs text-rose-600 hover:text-rose-700"
                >
                  <XCircle className="w-3.5 h-3.5 mr-1" />
                  ยกเลิกเอกสาร
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScreen("list")}
                className="h-7 px-4 text-xs"
              >
                กลับหน้ารายการ (F12)
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Modals */}
      <OrderLookupModal
        open={orderLookupOpen}
        companyCode={formData.company_code}
        branchCode={formData.branch_code}
        onClose={() => setOrderLookupOpen(false)}
        onSelect={(o) => {
          setFormData((prev) => ({
            ...prev,
            order_year: o.order_year,
            order_no: o.order_no,
            customer_code: o.customer_code,
            customer_name: o.customer_name,
            customer_address: o.customer_address,
            chassis_no: o.chassis_no || o.frame_no,
            model_name: o.model_name,
            narration: `${o.chassis_no || o.frame_no} ${o.customer_name}`.trim().slice(0, 60),
          }))
          setFieldErrors((prev) => {
            const next = { ...prev }
            delete next.customer_code
            delete next.customer_name
            return next
          })
          setFormError("")
        }}
      />

      <PayerLookupModal
        open={payerLookupOpen}
        customerType={formData.customer_type}
        companyCode={formData.company_code}
        branchCode={formData.branch_code}
        onClose={() => setPayerLookupOpen(false)}
        onSelect={(p) => {
          setFormData((prev) => ({
            ...prev,
            customer_code: p.code,
            customer_name: p.name,
            customer_address: p.address,
          }))
          setFieldErrors((prev) => {
            const next = { ...prev }
            delete next.customer_code
            delete next.customer_name
            return next
          })
          setFormError("")
        }}
      />

      <BankLookupModal
        open={bankLookupOpen}
        banks={banks}
        onClose={() => setBankLookupOpen(false)}
        onSelect={(b) => {
          setFormData((prev) => ({ ...prev, bank_code: b.code, bank_name: b.name }))
          setFieldErrors((prev) => {
            const next = { ...prev }
            delete next.bank_code
            return next
          })
          setFormError("")
        }}
      />

      <CancelConfirmModal
        open={cancelOpen}
        docNo={cancelTarget?.doc_no || null}
        submitting={cancelSubmitting}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleConfirmCancel}
      />

      <Crm280PrintModal
        open={printOpen}
        detail={printDetail}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
