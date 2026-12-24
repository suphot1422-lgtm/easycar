"use client"

import { useState, useEffect, useCallback } from "react"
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
  ShieldCheck,
  Printer,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  Eye,
  ArrowRight,
  ArrowLeft,
} from "lucide-react"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, cn } from "@/lib/utils"
import { CarOrderItem, CarOrderDetail, LookupItem, Crm230ActionFlow } from "./types"
import { Crm230FilterBar } from "./Crm230FilterBar"
import { Crm230Screen3View } from "./Crm230Screen3View"
import { Crm230Screen4ApprovalView } from "./Crm230Screen4ApprovalView"
import { Crm230Screen7SummaryView } from "./Crm230Screen7SummaryView"
import { RejectLookupModal, ReleaseApprovalModal, OverrideConfirmModal } from "./Crm230Modals"
import { Crm230PrintModal } from "./Crm230PrintModal"

const PAGE_SIZE = 10

function getDefaultDates() {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return {
    from: `01/${mm}/${yy}`,
    to: `${dd}/${mm}/${yy}`,
    today: `${dd}/${mm}/${yy}`,
    yy,
  }
}

export default function CRM230CPage() {
  const router = useRouter()
  const defaults = getDefaultDates()

  // Active screen/flow matching AS/400 CRM230 (SCRN02 -> SCRN03 -> SCRN04 / SCRN07)
  const [flow, setFlow] = useState<"list" | Crm230ActionFlow>("list")

  // Filters & Lookups
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [docStatus, setDocStatus] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(defaults.from)
  const [dateTo, setDateTo] = useState(defaults.to)
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [page, setPage] = useState(1)

  const [companies, setCompanies] = useState<LookupItem[]>([])
  const [branches, setBranches] = useState<LookupItem[]>([])
  const [rejectReasons, setRejectReasons] = useState<LookupItem[]>([])

  // SCRN02 Command Bar inputs
  const [cmdYear, setCmdYear] = useState(defaults.yy)
  const [cmdOrderNo, setCmdOrderNo] = useState("")
  const [approvalDate, setApprovalDate] = useState(defaults.today)

  // List state
  const [orders, setOrders] = useState<CarOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [totalNet, setTotalNet] = useState(0)
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null)
  const [listBanner, setListBanner] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Detail & SCRN04 Approval state
  const [detail, setDetail] = useState<CarOrderDetail | null>(null)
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

  // Modals
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [releaseModalOpen, setReleaseModalOpen] = useState(false)
  const [overrideModalOpen, setOverrideModalOpen] = useState(false)
  const [overrideWarnings, setOverrideWarnings] = useState<string[]>([])
  const [printModalOpen, setPrintModalOpen] = useState(false)

  const orderKey = (o: { order_year: number; company_code: string; branch_code: string; order_no: number }) =>
    `${o.order_year}-${o.company_code}-${o.branch_code}-${o.order_no}`

  const buildOrderQs = (o?: { order_year?: number; company_code?: string; branch_code?: string; approval_date?: string }) => {
    const q = new URLSearchParams()
    if (o?.order_year) q.set("order_year", String(o.order_year))
    if (o?.company_code) q.set("company_code", o.company_code)
    if (o?.branch_code) q.set("branch_code", o.branch_code)
    if (o?.approval_date) q.set("approval_date", o.approval_date)
    const s = q.toString()
    return s ? `?${s}` : ""
  }

  const periodText = approvalDate && approvalDate.length >= 8
    ? `${approvalDate.slice(3, 5)}/${approvalDate.slice(6, 8)}`
    : "-"

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 180)
    return () => clearTimeout(t)
  }, [searchQuery])

  useEffect(() => {
    fetch("/api/car/crm230c/lookups")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setCompanies(d.companies || [])
          setBranches(d.branches || [])
        }
      })
      .catch(() => {})
    fetch("/api/car/crm230c/reject-reasons")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setRejectReasons(d.items || [])
      })
      .catch(() => {})
  }, [])

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/car/crm230c/orders", window.location.origin)
      url.searchParams.set("company_code", companyCode)
      url.searchParams.set("branch_code", branchCode)
      url.searchParams.set("doc_status", docStatus)
      url.searchParams.set("action_mode", actionMode)
      url.searchParams.set("page", String(page))
      url.searchParams.set("limit", String(PAGE_SIZE))
      if (dateFrom.trim()) url.searchParams.set("date_from", dateFrom.trim())
      if (dateTo.trim()) url.searchParams.set("date_to", dateTo.trim())
      if (debouncedSearch.trim()) url.searchParams.set("search", debouncedSearch.trim())

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("โหลดข้อมูลไม่สำเร็จ")
      const data = await res.json()
      setOrders(data.items || [])
      setTotal(data.total || 0)
      setTotalNet(data.total_net_amount || 0)
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, docStatus, actionMode, dateFrom, dateTo, debouncedSearch, page])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
  }, [companyCode, branchCode, docStatus, actionMode, dateFrom, dateTo, debouncedSearch])

  const openFlowForOrder = useCallback(async (
    targetFlow: "approve_step1" | "reprint" | "cancel" | "inquiry",
    ref: { order_no: number; order_year?: number; company_code?: string; branch_code?: string }
  ) => {
    setListBanner(null)
    if (!ref.order_no || ref.order_no <= 0) {
      setListBanner({ type: "error", text: "กรุณาระบุหรือคลิกเลือกเลขที่ใบคำขอซื้อรถก่อนดำเนินการ" })
      return
    }
    setDetailLoading(true)
    setFormError(null)
    setErrorField(null)
    try {
      const qs = buildOrderQs({
        order_year: ref.order_year ?? (Number(cmdYear) || undefined),
        company_code: ref.company_code || (companyCode !== "ALL" ? companyCode : undefined),
        branch_code: ref.branch_code || (branchCode !== "ALL" ? branchCode : undefined),
        approval_date: approvalDate,
      })
      const res = await fetch(`/api/car/crm230c/orders/${ref.order_no}${qs}`)
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        throw new Error(err?.detail || `ไม่พบข้อมูลใบคำขอซื้อรถเลขที่ ${ref.order_no}`)
      }
      const d: CarOrderDetail = await res.json()

      if (targetFlow === "approve_step1") {
        if (d.status === "C" || d.status === "I") {
          setListBanner({ type: "error", text: `ใบคำขอซื้อรถเลขที่ ${d.order_no} ถูกยกเลิกแล้ว ไม่สามารถอนุมัติได้` })
          return
        }
        if (d.is_approved) {
          setListBanner({ type: "error", text: `ใบคำขอซื้อรถเลขที่ ${d.order_no} อนุมัติไปแล้ว (เลขที่ ${d.approval_no})` })
          return
        }
      }
      if (targetFlow === "cancel" && !d.is_approved) {
        setListBanner({ type: "error", text: `ใบคำขอซื้อรถเลขที่ ${d.order_no} ยังไม่ได้อนุมัติ ไม่สามารถยกเลิกการอนุมัติได้` })
        return
      }

      setDetail(d)
      setCmdYear(String(d.order_year).padStart(2, "0"))
      setCmdOrderNo(String(d.order_no))
      setSelectedRowKey(orderKey(d))
      setAppFlag(d.reject_code ? "N" : "Y")
      setRejCode(d.reject_code || "")
      setRejName("")
      setNote1(d.note1 || d.default_note1 || "")
      setNote2(d.note2 || d.default_note2 || "")
      setNote3(d.note3 || "")
      setFlow(targetFlow)
    } catch (e: unknown) {
      setListBanner({
        type: "error",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล",
      })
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

  const submitApproval = async (allowOverride = false) => {
    if (!detail) return
    setFormError(null)
    setErrorField(null)

    if (appFlag === "N" && !rejCode.trim()) {
      setFormError("กรุณาระบุรหัสเหตุผลที่ไม่อนุมัติ")
      setErrorField("rej_code")
      return
    }
    if (!approvalDate.trim()) {
      setFormError("กรุณาระบุวันที่อนุมัติ")
      return
    }

    setSubmitting(true)
    try {
      if (!allowOverride && appFlag === "Y") {
        const valRes = await fetch(`/api/car/crm230c/orders/${detail.order_no}/validate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_year: detail.order_year,
            company_code: detail.company_code,
            branch_code: detail.branch_code,
            app_flag: appFlag,
            rej_code: rejCode.trim(),
            approval_date: approvalDate,
          }),
        })
        const valData = await valRes.json()
        if (!valData.valid) {
          setFormError((valData.errors || []).join(" / "))
          setSubmitting(false)
          return
        }
        if (valData.warnings && valData.warnings.length > 0) {
          setOverrideWarnings(valData.warnings)
          setOverrideModalOpen(true)
          setSubmitting(false)
          return
        }
      }

      const res = await fetch(`/api/car/crm230c/orders/${detail.order_no}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_year: detail.order_year,
          company_code: detail.company_code,
          branch_code: detail.branch_code,
          app_flag: appFlag,
          rej_code: rejCode.trim(),
          approval_date: approvalDate,
          approved_by: "Admin",
          note1,
          note2,
          note3,
          allow_override: allowOverride,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "บันทึกไม่สำเร็จ")
        return
      }
      setOverrideModalOpen(false)
      setListBanner({ type: "success", text: data.message })
      setFlow("list")
      fetchOrders()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmRelease = async (n1: string, n2: string, n3: string) => {
    if (!detail) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/car/crm230c/orders/${detail.order_no}/cancel-approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_year: detail.order_year,
          company_code: detail.company_code,
          branch_code: detail.branch_code,
          cancelled_by: "Admin",
          note1: n1,
          note2: n2,
          note3: n3,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ยกเลิกการอนุมัติไม่สำเร็จ")
        setReleaseModalOpen(false)
        return
      }
      setReleaseModalOpen(false)
      setListBanner({ type: "success", text: data.message })
      setFlow("list")
      fetchOrders()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setReleaseModalOpen(false)
    } finally {
      setSubmitting(false)
    }
  }

  const handleMarkPrinted = async (orderNo: number) => {
    try {
      const ref = detail && detail.order_no === orderNo
        ? { order_year: detail.order_year, company_code: detail.company_code, branch_code: detail.branch_code }
        : undefined
      await fetch(`/api/car/crm230c/orders/${orderNo}/mark-printed${buildOrderQs(ref)}`, { method: "POST" })
      fetchOrders()
    } catch {}
  }

  // AS/400 CRM230 Function Keys: F1 Approve, F2 Reprint, F3 Exit, F4 Cancel, F5 Inquiry, F12 Back
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (rejectModalOpen || releaseModalOpen || overrideModalOpen || printModalOpen) return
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
  }, [flow, overrideModalOpen, printModalOpen, rejectModalOpen, releaseModalOpen, router, triggerCommandFlow])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // Screen 2: Action Flow Views (SCRN03 / SCRN04 / SCRN07)
  if (flow !== "list") {
    return (
      <div className="flex flex-col h-full overflow-hidden p-3 gap-2 bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2 shrink-0">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            อนุมัติ/พิมพ์ใหม่/ยกเลิก คำขอซื้อรถยนต์
          </h1>
        </div>

        {detailLoading || !detail ? (
          <div className="flex-1 flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            กำลังโหลดรายละเอียดใบคำขอซื้อรถ...
          </div>
        ) : flow === "approve_step1" ? (
          <Crm230Screen3View detail={detail} approvalDate={approvalDate} formError={formError} />
        ) : flow === "approve_step2" ? (
          <Crm230Screen4ApprovalView
            detail={detail}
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
            detail={detail}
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
              <Button
                type="button"
                size="sm"
                onClick={() => setFlow("approve_step2")}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
              >
                <span>ดำเนินการต่อ (Enter)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
            {flow === "approve_step2" && detail && (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={() => submitApproval(false)}
                  className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{submitting ? "กำลังบันทึก..." : "ยืนยันบันทึกการอนุมัติ (Enter)"}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setFlow("approve_step1")}
                  className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ย้อนกลับข้อมูลรถ (F12)</span>
                </Button>
              </>
            )}
            {flow === "reprint" && detail && (
              <Button
                type="button"
                size="sm"
                onClick={() => setPrintModalOpen(true)}
                className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์เอกสารใหม่ (Enter)</span>
              </Button>
            )}
            {flow === "cancel" && detail && (
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => setReleaseModalOpen(true)}
                className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ยืนยันยกเลิกการอนุมัติ (Enter)</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setFlow("list")}
              className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5"
            >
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
        <OverrideConfirmModal
          open={overrideModalOpen}
          onClose={() => setOverrideModalOpen(false)}
          warnings={overrideWarnings}
          submitting={submitting}
          onConfirm={() => submitApproval(true)}
        />
        <Crm230PrintModal
          open={printModalOpen}
          onClose={() => setPrintModalOpen(false)}
          detail={detail}
          onMarkPrinted={handleMarkPrinted}
        />
      </div>
    )
  }

  // Screen 1: SCRN02 Command Bar + Searchable Order List
  return (
    <div className="flex flex-col h-full overflow-hidden p-3 gap-2 bg-slate-50 dark:bg-slate-950">
      <div className="flex items-center gap-2 shrink-0">
        <ShieldCheck className="w-5 h-5 text-emerald-600" />
        <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
          อนุมัติ/พิมพ์ใหม่/ยกเลิก คำขอซื้อรถยนต์
        </h1>
      </div>

      {listBanner && (
        <div
          className={cn(
            "shrink-0 rounded border px-3 py-1.5 text-xs font-semibold flex items-center justify-between",
            listBanner.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-rose-300 bg-rose-50 text-rose-700"
          )}
        >
          <div className="flex items-center gap-2">
            {listBanner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{listBanner.text}</span>
          </div>
          <button type="button" onClick={() => setListBanner(null)} className="text-xs underline">ปิด</button>
        </div>
      )}

      <Crm230FilterBar
        companyCode={companyCode}
        setCompanyCode={setCompanyCode}
        branchCode={branchCode}
        setBranchCode={setBranchCode}
        docStatus={docStatus}
        setDocStatus={setDocStatus}
        actionMode={actionMode}
        setActionMode={setActionMode}
        dateFrom={dateFrom}
        setDateFrom={setDateFrom}
        dateTo={dateTo}
        setDateTo={setDateTo}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        companies={companies}
        branches={branches}
        onRefresh={fetchOrders}
        loading={loading}
      />

      {/* SCRN02 Command Bar (Image 2) */}
      <div className="shrink-0 bg-blue-50/70 dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-lg px-3.5 py-1.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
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

      {/* ตารางรายการคำขอซื้อรถยนต์ */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-auto shadow-xs">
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
            ) : orders.length === 0 ? (
              <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">ไม่พบรายการใบคำขอซื้อรถยนต์ตามเงื่อนไขที่ระบุ</TableCell></TableRow>
            ) : orders.map((row, idx) => {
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

      {/* Footer 2 ชั้นตรึงขอบล่าง + AS/400 SCRN02 Function Keys */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-1.5 shadow-xs text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
          <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
            <span>ทั้งหมด <strong className="font-mono">{total}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
            <span>ยอดรวมสะสม <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalNet)}</strong> บาท</span>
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
              <RotateCcw className="w-3.5 h-3.5" />
              <span>F4 ยกเลิกคำขอซื้อรถยนต์</span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => triggerCommandFlow("inquiry")} className="h-7 px-2.5 text-xs font-semibold flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              <span>F5 สอบถามข้อมูล</span>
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
