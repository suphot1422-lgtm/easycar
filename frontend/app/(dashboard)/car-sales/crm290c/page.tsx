"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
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
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Unlock,
  Eye,
  ArrowRight,
  ArrowLeft,
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { CarOrderDetail, Crm230ActionFlow } from "../crm230c/types"
import { Crm230Screen3View } from "../crm230c/Crm230Screen3View"
import { Crm230Screen4ApprovalView } from "../crm230c/Crm230Screen4ApprovalView"
import { Crm230Screen7SummaryView } from "../crm230c/Crm230Screen7SummaryView"
import { RejectLookupModal, ReleaseApprovalModal } from "../crm230c/Crm230Modals"
import {
  CarOrder,
  MasterOption,
  MasterOptionsResponse,
  OrderDetail,
  getDefaultMonthRange,
} from "./types"
import { Crm290FilterBar } from "./Crm290FilterBar"
import { Crm290PrintModal } from "./Crm290PrintModal"

const PAGE_SIZE = 10

function todayDDMMYY(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function toScreenDetail(d: OrderDetail): CarOrderDetail {
  return {
    status: d.status,
    order_year: d.order_year,
    order_no: d.order_no,
    order_date: d.order_date,
    order_date_formatted: d.order_date_formatted,
    company_code: d.company_code,
    branch_code: d.branch_code,
    department_code: d.department_code,
    customer_code: d.customer_code,
    customer_name: d.customer_name,
    customer_address1: d.customer_address1,
    customer_address2: d.customer_address2,
    customer_phone: d.customer_phone,
    customer_tax_id: "",
    model_code: d.model_code,
    model_name: d.model_name,
    color_code: d.color_code,
    color_name: d.color_name,
    chassis_no: d.chassis_no,
    engine_no: d.engine_no,
    warehouse: d.warehouse,
    warehouse_name: d.warehouse_name,
    sale_price: d.sale_price ?? d.unit_price,
    unit_price: d.unit_price,
    discount_pct: d.discount_pct,
    discount_amount: d.discount_amount,
    net_amount: d.net_amount,
    tax_amount: d.tax_amount,
    down_payment: d.down_payment,
    finance_amount: d.finance_amount,
    sale_type: d.sale_type,
    finance_code: d.finance_code,
    finance_name: d.finance_name,
    terms_months: d.terms_months,
    interest_rate: d.interest_rate,
    monthly_payment: d.monthly_payment,
    credit_days: 0,
    commission1: d.commission1 || 0,
    commission2: d.commission2 || 0,
    next_approval_no: d.next_approval_no || 0,
    default_note1: d.default_note1 || "",
    default_note2: d.default_note2 || "",
    other_expenses: 0,
    red_plate_deposit: 0,
    reg_fee: 0,
    booking_deposit: 0,
    insurance_fee: 0,
    salesman_code: d.salesman_code,
    salesman_name: d.salesman_name,
    delivery_date: d.delivery_date,
    delivery_date_formatted: d.delivery_date_formatted,
    app_flag: d.is_approved ? "Y" : "N",
    is_approved: d.is_approved,
    approved_date: d.approved_date,
    approved_date_formatted: d.approved_date_formatted,
    approved_by: d.approved_by,
    approval_no: d.approval_no,
    reject_code: d.reject_code,
    print_status: "N",
    is_printed: false,
    note1: d.note1,
    note2: d.note2,
    note3: d.note3,
    accessories: (d.accessories || []).map((a) => ({
      seq_no: a.seq_no,
      item_code: a.item_code,
      item_name: a.item_name,
      qty1: a.qty1 ?? a.quantity,
      qty2: a.qty2 ?? 0,
      unit_price1: a.unit_price1 ?? a.unit_price,
      unit_price2: a.unit_price2 ?? 0,
      total_amount: a.total_amount,
      is_free: a.is_free,
      warehouse: a.warehouse,
      status: a.status,
    })),
    bikexp_items: d.bikexp_items || [],
    deposits: [],
    gl_entries: [],
    chk04: {
      valid: true,
      errors: [],
      warnings: [],
      checks: {
        stock_ok: true,
        stock_qty: 0,
        price_ok: true,
        std_price: 0,
        order_price: d.unit_price,
        down_payment_ok: true,
        down_payment_pct: 100,
        ar_balance_ok: true,
        ar_balance: 0,
        date_ok: true,
      },
    },
  }
}

export default function CarReleaseApprovalPage() {
  const router = useRouter()
  const defaultRange = useMemo(() => getDefaultMonthRange(), [])
  const today = useMemo(() => todayDDMMYY(), [])

  // Active flow matching AS/400 CRM290 (SCRN02 -> SCRN03 -> SCRN04 / SCRN07)
  const [flow, setFlow] = useState<"list" | Crm230ActionFlow>("list")

  const [companies, setCompanies] = useState<MasterOption[]>([])
  const [branches, setBranches] = useState<MasterOption[]>([])
  const [rejectReasons, setRejectReasons] = useState<MasterOption[]>([])
  const [lockDateFormatted, setLockDateFormatted] = useState("")

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(defaultRange.dateFrom)
  const [dateTo, setDateTo] = useState(defaultRange.dateTo)
  const [docStatus, setDocStatus] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")

  // SCRN02 command bar inputs
  const [cmdYear, setCmdYear] = useState(today.slice(6, 8))
  const [cmdOrderNo, setCmdOrderNo] = useState("")
  const [approvalDate, setApprovalDate] = useState(today)

  const [orders, setOrders] = useState<CarOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null)

  const [bannerError, setBannerError] = useState<string | null>(null)
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null)

  const [detail, setDetail] = useState<OrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [appFlag, setAppFlag] = useState<"Y" | "N">("Y")
  const [rejCode, setRejCode] = useState("")
  const [rejName, setRejName] = useState("")
  const [note1, setNote1] = useState("")
  const [note2, setNote2] = useState("")
  const [note3, setNote3] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [releaseModalOpen, setReleaseModalOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)

  const orderKey = (o: { order_year: number; company_code: string; branch_code: string; order_no: number }) =>
    `${o.order_year}-${o.company_code}-${o.branch_code}-${o.order_no}`

  const periodText = approvalDate && approvalDate.length >= 8
    ? `${approvalDate.slice(3, 5)}/${approvalDate.slice(6, 8)}`
    : "-"

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery)
      setPage(1)
    }, 180)
    return () => clearTimeout(t)
  }, [searchQuery])

  useEffect(() => {
    fetch("/api/car/crm290c/master-options")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: MasterOptionsResponse | null) => {
        if (!data) return
        setCompanies(data.companies || [])
        setBranches(data.branches || [])
        setRejectReasons(data.reject_reasons || [])
        setLockDateFormatted(data.lock_date_formatted || "")
      })
      .catch(() => {})
  }, [])

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams()
      p.set("limit", "500")
      p.set("company_code", companyCode)
      p.set("branch_code", branchCode)
      p.set("doc_status", docStatus)
      p.set("action_mode", actionMode)
      if (dateFrom) p.set("date_from", dateFrom)
      if (dateTo) p.set("date_to", dateTo)
      if (debouncedSearch.trim()) p.set("search", debouncedSearch.trim())

      const res = await fetch(`/api/car/crm290c/orders?${p.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายการใบคำขอซื้อรถยนต์ได้")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, docStatus, actionMode, dateFrom, dateTo, debouncedSearch])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  const totalPages = Math.ceil(orders.length / PAGE_SIZE) || 1
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  const summaryStats = useMemo(() => ({
    totalCount: orders.length,
    totalAmount: orders.reduce((s, o) => s + (Number(o.net_amount) || 0), 0),
  }), [orders])

  const openFlowForOrder = useCallback(async (
    targetFlow: "approve_step1" | "reprint" | "cancel" | "inquiry",
    ref: { order_no: number; order_year?: number; company_code?: string; branch_code?: string }
  ) => {
    setBannerError(null)
    setBannerSuccess(null)
    if (!ref.order_no || ref.order_no <= 0) {
      setBannerError("กรุณาระบุหรือคลิกเลือกเลขที่ใบคำขอซื้อรถก่อนดำเนินการ")
      return
    }
    setDetailLoading(true)
    setFormError(null)
    setErrorField(null)
    try {
      const q = new URLSearchParams()
      if (ref.order_year ?? Number(cmdYear)) q.set("order_year", String(ref.order_year ?? Number(cmdYear)))
      if (ref.company_code || (companyCode !== "ALL" ? companyCode : "")) q.set("company_code", ref.company_code || companyCode)
      if (ref.branch_code || (branchCode !== "ALL" ? branchCode : "")) q.set("branch_code", ref.branch_code || branchCode)
      if (approvalDate) q.set("approval_date", approvalDate)

      const res = await fetch(`/api/car/crm290c/orders/${ref.order_no}?${q.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `ไม่พบข้อมูลใบคำขอซื้อรถเลขที่ ${ref.order_no}`)
      }
      const d: OrderDetail = await res.json()

      if (targetFlow === "approve_step1") {
        if (d.status === "C" || d.status === "I") {
          setBannerError(`ใบคำขอซื้อรถเลขที่ ${d.order_no} ถูกยกเลิกแล้ว ไม่สามารถอนุมัติได้`)
          return
        }
        if (d.is_approved) {
          setBannerError(`ใบคำขอซื้อรถเลขที่ ${d.order_no} อนุมัติไปแล้ว (เลขที่ ${d.approval_no})`)
          return
        }
      }
      if (targetFlow === "cancel" && !d.is_approved) {
        setBannerError(`ใบคำขอซื้อรถเลขที่ ${d.order_no} ยังไม่ได้อนุมัติ ไม่สามารถยกเลิกการอนุมัติได้`)
        return
      }

      setDetail(d)
      setCmdYear(String(d.order_year).padStart(2, "0"))
      setCmdOrderNo(String(d.order_no))
      setSelectedRowKey(orderKey(d))
      setAppFlag(d.reject_code ? "N" : "Y")
      setRejCode(d.reject_code || "")
      setRejName(d.reject_reason || "")
      setNote1(d.note1 || d.default_note1 || "")
      setNote2(d.note2 || d.default_note2 || "")
      setNote3(d.note3 || "")
      setFlow(targetFlow)
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    } finally {
      setDetailLoading(false)
    }
  }, [approvalDate, branchCode, cmdYear, companyCode])

  const triggerCommandFlow = useCallback((targetFlow: "approve_step1" | "reprint" | "cancel" | "inquiry") => {
    const selected = orders.find((o) => orderKey(o) === selectedRowKey)
    const typedNo = Number(cmdOrderNo.trim())
    if (selected && (!typedNo || typedNo === selected.order_no)) {
      openFlowForOrder(targetFlow, selected)
      return
    }
    openFlowForOrder(targetFlow, {
      order_no: typedNo,
      order_year: Number(cmdYear) || undefined,
      company_code: companyCode !== "ALL" ? companyCode : undefined,
      branch_code: branchCode !== "ALL" ? branchCode : undefined,
    })
  }, [branchCode, cmdOrderNo, cmdYear, companyCode, openFlowForOrder, orders, selectedRowKey])

  const handleSubmitApprove = async () => {
    if (!detail) return
    setFormError(null)
    setErrorField(null)
    if (appFlag === "N" && !rejCode.trim()) {
      setFormError("กรณีไม่อนุมัติ กรุณาเลือกรหัสเหตุผล")
      setErrorField("rej_code")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch(`/api/car/crm290c/orders/${detail.order_no}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_year: detail.order_year,
          company_code: detail.company_code,
          branch_code: detail.branch_code,
          approved: appFlag,
          reject_code: rejCode.trim(),
          approve_date: approvalDate,
          note1,
          note2,
          note3,
          approved_by: "Admin",
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถบันทึกการอนุมัติพิเศษได้")
      setBannerSuccess(data.message || "บันทึกการอนุมัติพิเศษเรียบร้อยแล้ว")
      setFlow("list")
      fetchOrders()
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกการอนุมัติ")
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmRelease = async (n1: string, n2: string, n3: string) => {
    if (!detail) return
    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch(`/api/car/crm290c/orders/${detail.order_no}/release`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_year: detail.order_year,
          company_code: detail.company_code,
          branch_code: detail.branch_code,
          release_date: approvalDate,
          note1: n1,
          note2: n2,
          note3: n3,
          released_by: "Admin",
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถยกเลิกการอนุมัติได้")
      setReleaseModalOpen(false)
      setBannerSuccess(data.message || "ยกเลิกการอนุมัติเรียบร้อยแล้ว")
      setFlow("list")
      fetchOrders()
    } catch (err: unknown) {
      setReleaseModalOpen(false)
      setFormError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการยกเลิกการอนุมัติ")
    } finally {
      setSubmitting(false)
    }
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM290C",
      reportTitle: "บันทึกการปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข",
      params: { สาขา: branchCode === "ALL" ? "ทั้งหมด" : branchCode },
      headers: ["ลำดับ", "สถานะ", "เลขที่ใบจอง", "วันที่จอง", "ลูกค้า", "รุ่นรถ", "เลขคัสซี", "ราคาสุทธิ", "สถานะอนุมัติ", "เลขที่อนุมัติ"],
      rows: orders.map((o, i) => [
        i + 1,
        o.status === "C" || o.status === "I" ? "ยกเลิก" : "ปกติ",
        o.order_no,
        o.order_date_formatted,
        `${o.customer_code} - ${o.customer_name}`,
        o.model_code,
        o.chassis_no,
        o.net_amount,
        o.is_approved ? "อนุมัติแล้ว" : o.reject_code ? "ไม่อนุมัติ" : "รออนุมัติ",
        o.approval_no || "-",
      ]),
    })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (rejectModalOpen || releaseModalOpen || printOpen) return
      if (flow === "list") {
        if (e.key === "F1") { e.preventDefault(); triggerCommandFlow("approve_step1") }
        else if (e.key === "F2") { e.preventDefault(); triggerCommandFlow("reprint") }
        else if (e.key === "F3") { e.preventDefault(); router.push("/car-sales") }
        else if (e.key === "F4") { e.preventDefault(); triggerCommandFlow("cancel") }
        else if (e.key === "F5") { e.preventDefault(); triggerCommandFlow("inquiry") }
      } else {
        if (e.key === "F12") {
          e.preventDefault()
          if (flow === "approve_step2") setFlow("approve_step1")
          else setFlow("list")
        } else if (e.key === "Enter" && flow === "approve_step1") {
          const tag = (e.target as HTMLElement | null)?.tagName
          if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
            e.preventDefault()
            setFlow("approve_step2")
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [flow, printOpen, rejectModalOpen, releaseModalOpen, router, triggerCommandFlow])

  const screenDetail = useMemo(() => (detail ? toScreenDetail(detail) : null), [detail])

  // Screen 2: Action Flow Views (SCRN03 / SCRN04 / SCRN07)
  if (flow !== "list") {
    return (
      <div className="flex flex-col h-full overflow-hidden p-3 gap-2 bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-6 h-6 rounded-md bg-rose-600 text-white flex items-center justify-center shrink-0">
            <Unlock className="w-3.5 h-3.5" />
          </div>
          <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            บันทึกการปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข
          </h1>
        </div>

        {detailLoading || !screenDetail ? (
          <div className="flex-1 flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            กำลังโหลดรายละเอียดใบคำขอซื้อรถ...
          </div>
        ) : flow === "approve_step1" ? (
          <Crm230Screen3View detail={screenDetail} approvalDate={approvalDate} formError={formError} />
        ) : flow === "approve_step2" ? (
          <Crm230Screen4ApprovalView
            detail={screenDetail}
            approvalDate={approvalDate}
            appFlag={appFlag}
            setAppFlag={setAppFlag}
            rejCode={rejCode}
            setRejCode={setRejCode}
            rejName={rejName}
            note1={note1}
            setNote1={setNote1}
            note2={note2}
            setNote2={setNote2}
            note3={note3}
            setNote3={setNote3}
            rejectReasons={rejectReasons}
            onOpenRejectLookup={() => setRejectModalOpen(true)}
            formError={formError}
            errorField={errorField}
            clearError={() => { setFormError(null); setErrorField(null) }}
          />
        ) : (
          <Crm230Screen7SummaryView
            mode={flow}
            detail={screenDetail}
            approvalDate={approvalDate}
            formError={formError}
          />
        )}

        {/* Pinned Action Bar */}
        <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 flex items-center justify-between shadow-xs text-xs">
          <div className="text-slate-500">
            {detail ? `ใบคำขอซื้อรถเลขที่ ${detail.order_no} · ${detail.customer_name}` : ""}
          </div>
          <div className="flex items-center gap-2">
            {flow === "approve_step1" && detail && (
              <Button type="button" size="sm" onClick={() => setFlow("approve_step2")} className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5">
                <span>ดำเนินการต่อ (Enter)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
            {flow === "approve_step2" && detail && (
              <>
                <Button type="button" size="sm" disabled={submitting} onClick={handleSubmitApprove} className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{submitting ? "กำลังบันทึก..." : "ยืนยันอนุมัติพิเศษ (Enter)"}</span>
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setFlow("approve_step1")} className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ย้อนกลับข้อมูลรถ (F12)</span>
                </Button>
              </>
            )}
            {flow === "reprint" && detail && (
              <Button type="button" size="sm" onClick={() => setPrintOpen(true)} className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์เอกสารใหม่ (Enter)</span>
              </Button>
            )}
            {flow === "cancel" && detail && (
              <Button type="button" size="sm" disabled={submitting} onClick={() => setReleaseModalOpen(true)} className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5">
                <Unlock className="w-3.5 h-3.5" />
                <span>ยืนยันยกเลิกการอนุมัติ (Enter)</span>
              </Button>
            )}
            <Button type="button" size="sm" variant="outline" onClick={() => setFlow("list")} className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5">
              <LogOut className="w-3.5 h-3.5" />
              <span>{flow === "approve_step2" ? "กลับหน้ารายการ" : "กลับหน้ารายการ (F12)"}</span>
            </Button>
          </div>
        </div>

        <RejectLookupModal
          open={rejectModalOpen}
          onClose={() => setRejectModalOpen(false)}
          reasons={rejectReasons}
          onSelect={(item) => {
            setRejCode(item.code)
            setRejName(item.name)
            setFormError(null)
            setErrorField(null)
          }}
        />
        <ReleaseApprovalModal
          open={releaseModalOpen}
          onClose={() => setReleaseModalOpen(false)}
          orderNo={detail?.order_no || 0}
          approvalNo={detail?.approval_no || 0}
          submitting={submitting}
          onConfirm={handleConfirmRelease}
        />
        <Crm290PrintModal open={printOpen} detail={detail} onClose={() => setPrintOpen(false)} />
      </div>
    )
  }

  // Screen 1: SCRN02 Command Bar + Order List
  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Crm290FilterBar
        companies={companies}
        branches={branches}
        companyCode={companyCode}
        branchCode={branchCode}
        dateFrom={dateFrom}
        dateTo={dateTo}
        docStatus={docStatus}
        actionMode={actionMode}
        searchQuery={searchQuery}
        lockDateFormatted={lockDateFormatted}
        bannerError={bannerError}
        bannerSuccess={bannerSuccess}
        onCompanyChange={(v) => { setCompanyCode(v); setBranchCode("ALL"); setPage(1) }}
        onBranchChange={(v) => { setBranchCode(v); setPage(1) }}
        onDateFromChange={(v) => { setDateFrom(v); setPage(1) }}
        onDateToChange={(v) => { setDateTo(v); setPage(1) }}
        onClearDates={() => { setDateFrom(""); setDateTo(""); setPage(1) }}
        onDocStatusChange={(v) => { setDocStatus(v); setPage(1) }}
        onActionModeChange={(v) => { setActionMode(v); setPage(1) }}
        onSearchChange={setSearchQuery}
        onDismissBanner={() => { setBannerError(null); setBannerSuccess(null) }}
      />

      {/* SCRN02 Command Bar */}
      <div className="shrink-0 mx-3 mt-2 bg-blue-50/70 dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-lg px-3.5 py-1.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <label className="font-bold text-blue-900 dark:text-blue-300 whitespace-nowrap">เลขที่ใบคำขอซื้อรถ</label>
          <Input
            value={cmdYear}
            onChange={(e) => setCmdYear(e.target.value.replace(/\D/g, "").slice(0, 2))}
            className="h-7 w-12 text-center font-mono text-xs bg-white dark:bg-slate-950"
            placeholder="26"
          />
          <span className="font-bold text-slate-500">/</span>
          <Input
            value={cmdOrderNo}
            onChange={(e) => setCmdOrderNo(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-7 w-28 font-mono font-bold text-xs bg-white dark:bg-slate-950"
            placeholder="เช่น 120117"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="font-bold text-blue-900 dark:text-blue-300 whitespace-nowrap">วันที่อนุมัติ</label>
          <div className="w-28">
            <AS400DatePicker value={approvalDate} onChange={setApprovalDate} className="h-7 text-xs bg-white dark:bg-slate-950" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-blue-900 dark:text-blue-300 whitespace-nowrap">งวดบัญชี</span>
          <span className="h-7 px-2.5 inline-flex items-center rounded border border-blue-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold text-slate-800 dark:text-slate-100">
            {periodText}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 m-3 mb-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-auto shadow-xs">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
            <TableRow>
              <TableHead className="py-1.5 px-2 w-10 text-center">#</TableHead>
              <TableHead className="py-1.5 px-2 w-16 text-center">สถานะ</TableHead>
              <TableHead className="py-1.5 px-2 w-24">เลขที่คำขอซื้อ</TableHead>
              <TableHead className="py-1.5 px-2 w-20">วันที่จอง</TableHead>
              <TableHead className="py-1.5 px-2">ลูกค้า</TableHead>
              <TableHead className="py-1.5 px-2">รุ่นรถ / เลขตัวถัง</TableHead>
              <TableHead className="py-1.5 px-2 text-right w-28">ราคาสุทธิ</TableHead>
              <TableHead className="py-1.5 px-2 w-24 text-center">สถานะอนุมัติ</TableHead>
              <TableHead className="py-1.5 px-2 w-24">เลขที่อนุมัติ</TableHead>
              <TableHead className="py-1.5 px-2 w-52 text-center">การจัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
            ) : paginatedOrders.length === 0 ? (
              <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">ไม่พบรายการใบคำขอซื้อรถยนต์ตามเงื่อนไขที่ระบุ</TableCell></TableRow>
            ) : paginatedOrders.map((row, idx) => {
              const rowNum = (page - 1) * PAGE_SIZE + idx + 1
              const isCancelled = row.status === "C" || row.status === "I"
              const rKey = orderKey(row)
              const isSelected = selectedRowKey === rKey
              return (
                <TableRow
                  key={rKey}
                  onClick={() => {
                    setSelectedRowKey(rKey)
                    setCmdYear(String(row.order_year).padStart(2, "0"))
                    setCmdOrderNo(String(row.order_no))
                  }}
                  onDoubleClick={() => openFlowForOrder(row.is_approved ? "inquiry" : "approve_step1", row)}
                  className={cn(
                    "cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/70",
                    isSelected && "!bg-amber-100/80 dark:!bg-amber-950/30"
                  )}
                >
                  <TableCell className="py-1.5 px-2 text-center font-mono text-slate-500">{rowNum}</TableCell>
                  <TableCell className="py-1.5 px-2 text-center">
                    <span className={cn("px-1.5 py-0.5 rounded font-semibold", isCancelled ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700")}>
                      {isCancelled ? "ยกเลิก" : "ปกติ"}
                    </span>
                  </TableCell>
                  <TableCell className="py-1.5 px-2 font-mono font-bold text-blue-700 dark:text-blue-400">{row.order_no}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono">{row.order_date_formatted}</TableCell>
                  <TableCell className="py-1.5 px-2 truncate max-w-[190px]">{row.customer_code} - {row.customer_name}</TableCell>
                  <TableCell className="py-1.5 px-2 truncate max-w-[210px]">
                    <span className="font-medium">{row.model_code}</span>
                    {row.chassis_no ? <span className="text-slate-500 font-mono ml-1.5">({row.chassis_no})</span> : null}
                  </TableCell>
                  <TableCell className="py-1.5 px-2 text-right font-mono font-semibold">{formatCurrency(row.net_amount)}</TableCell>
                  <TableCell className="py-1.5 px-2 text-center">
                    {row.is_approved ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> อนุมัติแล้ว
                      </span>
                    ) : row.reject_code ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                        <XCircle className="w-3 h-3" /> ไม่อนุมัติ
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                        รออนุมัติ
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="py-1.5 px-2 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {row.approval_no > 0 ? row.approval_no : "-"}
                  </TableCell>
                  <TableCell className="py-1.5 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      {!row.is_approved && !isCancelled && (
                        <Button type="button" size="sm" onClick={() => openFlowForOrder("approve_step1", row)} className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
                          อนุมัติ
                        </Button>
                      )}
                      {row.is_approved && (
                        <Button type="button" size="sm" variant="outline" onClick={() => openFlowForOrder("cancel", row)} className="h-6 px-2 text-[11px] border-rose-300 text-rose-700 hover:bg-rose-50">
                          ยกเลิก
                        </Button>
                      )}
                      <Button type="button" size="sm" variant="outline" onClick={() => openFlowForOrder("reprint", row)} className="h-6 px-2 text-[11px]">
                        พิมพ์
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => openFlowForOrder("inquiry", row)} className="h-6 px-2 text-[11px]">
                        ดูข้อมูล
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* 2-Tier Pinned Footer */}
      <div className="shrink-0 m-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-1.5 shadow-xs text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
          <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
            <span>ทั้งหมด <strong className="font-mono">{summaryStats.totalCount}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
            <span>ยอดรวมสะสม <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(summaryStats.totalAmount)}</strong> บาท</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-6 px-2 text-xs">
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-2">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="h-6 px-2 text-xs">
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="sm" onClick={() => triggerCommandFlow("approve_step1")} className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>F1 อนุมัติคำขอซื้อรถยนต์</span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => triggerCommandFlow("reprint")} className="h-7 px-2.5 text-xs border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold flex items-center gap-1">
              <Printer className="w-3.5 h-3.5" />
              <span>F2 พิมพ์ใหม่</span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => triggerCommandFlow("cancel")} className="h-7 px-2.5 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold flex items-center gap-1">
              <Unlock className="w-3.5 h-3.5" />
              <span>F4 ยกเลิกคำขอซื้อรถยนต์</span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => triggerCommandFlow("inquiry")} className="h-7 px-2.5 text-xs font-semibold flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              <span>F5 สอบถามข้อมูล</span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={fetchOrders} className="h-7 px-2 text-xs flex items-center gap-1">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleExportExcel} className="h-7 px-2 text-xs flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5" />
            </Button>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => router.push("/car-sales")} className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" />
            <span>F3 ออก</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
