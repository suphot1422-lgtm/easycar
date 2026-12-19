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
  ShieldCheck,
  Printer,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { CarOrderItem, CarOrderDetail, LookupItem } from "./types"
import { Crm230FilterBar } from "./Crm230FilterBar"
import { Crm230HeaderCard } from "./Crm230HeaderCard"
import { Crm230DetailTabs } from "./Crm230DetailTabs"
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
  }
}

export default function CRM230CPage() {
  const router = useRouter()
  const defaults = getDefaultDates()

  // Screen 1 vs Screen 2
  const [screen, setScreen] = useState<"list" | "detail">("list")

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

  // List state
  const [orders, setOrders] = useState<CarOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [totalNet, setTotalNet] = useState(0)
  const orderKey = (o: { order_year: number; company_code: string; branch_code: string; order_no: number }) =>
    `${o.order_year}-${o.company_code}-${o.branch_code}-${o.order_no}`

  const buildOrderQs = (o?: { order_year?: number; company_code?: string; branch_code?: string }) => {
    const q = new URLSearchParams()
    if (o?.order_year) q.set("order_year", String(o.order_year))
    if (o?.company_code) q.set("company_code", o.company_code)
    if (o?.branch_code) q.set("branch_code", o.branch_code)
    const s = q.toString()
    return s ? `?${s}` : ""
  }

  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null)
  const [listBanner, setListBanner] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Screen 2 Detail & Form state
  const [detail, setDetail] = useState<CarOrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [appFlag, setAppFlag] = useState<"Y" | "N">("Y")
  const [rejCode, setRejCode] = useState("")
  const [rejName, setRejName] = useState("")
  const [approvalDate, setApprovalDate] = useState(defaults.today)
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

  // Debounce live search (180ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 180)
    return () => clearTimeout(t)
  }, [searchQuery])

  // Load lookups once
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


  const openOrderDetail = useCallback(async (
    orderNo: number,
    openPrintAfter = false,
    ref?: { order_year?: number; company_code?: string; branch_code?: string }
  ) => {
    setSelectedOrderNo(orderNo)
    if (ref?.order_year !== undefined && ref?.company_code && ref?.branch_code) {
      setSelectedRowKey(`${ref.order_year}-${ref.company_code}-${ref.branch_code}-${orderNo}`)
    }
    setDetailLoading(true)
    setFormError(null)
    setErrorField(null)
    setScreen("detail")
    try {
      const res = await fetch(`/api/car/crm230c/orders/${orderNo}${buildOrderQs(ref)}`)
      if (!res.ok) throw new Error("ไม่พบข้อมูลใบสั่งจอง")
      const d: CarOrderDetail = await res.json()
      setDetail(d)
      setAppFlag(d.reject_code && !d.is_approved ? "N" : "Y")
      setRejCode(d.reject_code || "")
      setRejName("")
      setApprovalDate(d.approved_date_formatted && d.approved_date_formatted !== "-" ? d.approved_date_formatted : defaults.today)
      setNote1(d.note1 || "")
      setNote2(d.note2 || "")
      setNote3(d.note3 || "")
      if (openPrintAfter) setPrintModalOpen(true)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setDetailLoading(false)
    }
  }, [defaults.today])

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
      setErrorField("approval_date")
      return
    }

    setSubmitting(true)
    try {
      // Pre-validate first when not yet overriding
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
      setScreen("list")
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
        setFormError(data.detail || "ปล่อยอนุมัติไม่สำเร็จ")
        setReleaseModalOpen(false)
        return
      }
      setReleaseModalOpen(false)
      setListBanner({ type: "success", text: data.message })
      setScreen("list")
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

  // Global keyboard shortcuts (F3 Exit, F4 Release, F5 Print, F12 Back)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (screen === "list") router.push("/car-sales")
      } else if (e.key === "F12") {
        e.preventDefault()
        if (screen === "detail") setScreen("list")
        else router.push("/car-sales")
      } else if (e.key === "F4" && screen === "detail" && detail?.is_approved) {
        e.preventDefault()
        setReleaseModalOpen(true)
      } else if (e.key === "F5" && screen === "detail" && detail) {
        e.preventDefault()
        setPrintModalOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [screen, detail, router])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))


  if (screen === "detail") {
    return (
      <div className="flex flex-col h-full overflow-hidden p-3 gap-2.5 bg-slate-50 dark:bg-slate-950">
        {/* หัวเรื่องหน้า 2 */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              บันทึกการอนุมัติขายรถยนต์
            </h1>
          </div>
        </div>

        {detailLoading || !detail ? (
          <div className="flex-1 flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            กำลังโหลดรายละเอียดใบสั่งจอง...
          </div>
        ) : (
          <>
            <Crm230HeaderCard detail={detail} formError={formError} />
            <Crm230DetailTabs
              detail={detail}
              appFlag={appFlag}
              setAppFlag={setAppFlag}
              rejCode={rejCode}
              setRejCode={setRejCode}
              rejName={rejName}
              approvalDate={approvalDate}
              setApprovalDate={setApprovalDate}
              note1={note1}
              setNote1={setNote1}
              note2={note2}
              setNote2={setNote2}
              note3={note3}
              setNote3={setNote3}
              errorField={errorField}
              clearError={() => {
                setFormError(null)
                setErrorField(null)
              }}
              onOpenRejectLookup={() => setRejectModalOpen(true)}
              rejectReasons={rejectReasons}
            />
          </>
        )}

        {/* แถบปุ่ม Action ตรึงขอบล่าง */}
        <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 flex items-center justify-between shadow-xs">
          <div className="text-xs text-slate-500">
            {detail ? `ใบสั่งจองเลขที่ ${detail.order_no} · ลูกค้า ${detail.customer_name}` : ""}
          </div>
          <div className="flex items-center gap-2">
            {detail && !detail.is_approved && detail.status !== "C" && detail.status !== "I" && (
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => submitApproval(false)}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{submitting ? "กำลังบันทึก..." : "บันทึกผลการอนุมัติ"}</span>
              </Button>
            )}
            {detail && detail.is_approved && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setReleaseModalOpen(true)}
                className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ปล่อยการอนุมัติ (F4)</span>
              </Button>
            )}
            {detail && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPrintModalOpen(true)}
                className="h-7 px-3 text-xs flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์เอกสาร (F5)</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setScreen("list")}
              className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>กลับหน้ารายการ (F12)</span>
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

  // Screen 1: Landing List
  return (
    <div className="flex flex-col h-full overflow-hidden p-3 gap-2.5 bg-slate-50 dark:bg-slate-950">
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            บันทึกการอนุมัติขายรถยนต์
          </h1>
        </div>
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
          <button type="button" onClick={() => setListBanner(null)} className="text-xs underline">
            ปิด
          </button>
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

      {/* ตารางรายการใบสั่งจอง */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-auto shadow-xs">
        <Table className="w-full text-xs border-collapse">
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
            <TableRow>
              <TableHead className="py-1.5 px-2 w-10 text-center">#</TableHead>
              <TableHead className="py-1.5 px-2 w-20 text-center">สถานะ</TableHead>
              <TableHead className="py-1.5 px-2 w-24">เลขที่ใบจอง</TableHead>
              <TableHead className="py-1.5 px-2 w-20">วันที่จอง</TableHead>
              <TableHead className="py-1.5 px-2">ลูกค้า</TableHead>
              <TableHead className="py-1.5 px-2">แบบรถ / เลขตัวถัง</TableHead>
              <TableHead className="py-1.5 px-2 text-right w-28">ยอดสุทธิ</TableHead>
              <TableHead className="py-1.5 px-2 w-28 text-center">สถานะอนุมัติ</TableHead>
              <TableHead className="py-1.5 px-2 w-24">เลขที่อนุมัติ</TableHead>
              <TableHead className="py-1.5 px-2 w-40 text-center">การจัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
            ) : orders.length === 0 ? (
              <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">ไม่พบรายการใบสั่งจองรถยนต์ตามเงื่อนไขที่ระบุ</TableCell></TableRow>
            ) : orders.map((row, idx) => {
              const rowNum = (page - 1) * PAGE_SIZE + idx + 1
              const isCancelled = row.status === "C" || row.status === "I"
              const rKey = orderKey(row)
              const isSelected = selectedRowKey ? selectedRowKey === rKey : selectedOrderNo === row.order_no
              return (
                <TableRow
                  key={rKey}
                  onClick={() => { setSelectedOrderNo(row.order_no); setSelectedRowKey(rKey) }}
                  onDoubleClick={() => openOrderDetail(row.order_no, false, row)}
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
                  <TableCell className="py-1.5 px-2 truncate max-w-[200px]">{row.customer_code} - {row.customer_name}</TableCell>
                  <TableCell className="py-1.5 px-2 truncate max-w-[220px]">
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
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openOrderDetail(row.order_no, false, row)}
                        className={cn(
                          "h-6 px-2 text-[11px] text-white",
                          row.is_approved ? "bg-blue-600 hover:bg-blue-700" : "bg-emerald-600 hover:bg-emerald-700"
                        )}
                      >
                        {row.is_approved ? "ดูข้อมูล / ปล่อย" : "อนุมัติ"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openOrderDetail(row.order_no, true, row)}
                        className="h-6 px-2 text-[11px]"
                      >
                        พิมพ์
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* Footer 2 ชั้นตรึงขอบล่าง */}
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
        <div className="flex items-center justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => router.push("/car-sales")} className="h-7 px-3 text-xs font-semibold flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
