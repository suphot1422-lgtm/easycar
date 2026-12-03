"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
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
  Fuel,
  Plus,
  LogOut,
  Printer,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Edit3,
  Save,
  Trash2,
  ArrowLeft,
  AlertCircle,
  X,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Crm200FilterBar } from "./Crm200FilterBar"
import { Crm200HeaderCard } from "./Crm200HeaderCard"
import { Crm200DetailTabs } from "./Crm200DetailTabs"
import {
  OrderSearchModal,
  CancelConfirmModal,
  PrintVoucherModal,
} from "./Crm200Modals"
import type { CouponItem, Crm200Options } from "./types"

const PAGE_SIZE = 10

function getMonthStartDMY(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

function getTodayDMY(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export default function CouponCutPage() {
  const router = useRouter()

  // Screen mode: "list" (Screen 1) | "entry" (Screen 2)
  const [screenMode, setScreenMode] = useState<"list" | "entry">("list")
  const [isNewEntry, setIsNewEntry] = useState(false)

  // Options from BIKCDE
  const [options, setOptions] = useState<Crm200Options>({
    companies: [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [{ company_code: "99", code: "00", full_code: "9900", name: "สำนักงานใหญ่" }],
    departments: [],
  })

  // Screen 1 Filters
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [departmentCode, setDepartmentCode] = useState("ALL")
  const [fromDate, setFromDate] = useState(getMonthStartDMY)
  const [toDate, setToDate] = useState(getTodayDMY)
  const [docStatus, setDocStatus] = useState<"ALL" | "ACTIVE" | "CANCELLED">("ALL")
  const [actionMode, setActionMode] = useState<"ALL" | "PENDING" | "CUT">("ALL")
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [page, setPage] = useState(1)

  // Screen 1 Data
  const [coupons, setCoupons] = useState<CouponItem[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [cutCount, setCutCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)

  const getRowKey = (it: CouponItem) => `${it.order_no}-${it.seq_no}-${it.coupon_code}`
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const selectedRow = useMemo(
    () => coupons.find((c) => getRowKey(c) === selectedKey) || null,
    [coupons, selectedKey]
  )

  // Screen 2 Entry State
  const [entryHeaderItem, setEntryHeaderItem] = useState<CouponItem | null>(null)
  const [entryItems, setEntryItems] = useState<CouponItem[]>([])
  const [activeCouponItem, setActiveCouponItem] = useState<CouponItem | null>(null)
  const [inputCouponNo, setInputCouponNo] = useState("")
  const [inputCutDate, setInputCutDate] = useState(getTodayDMY)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState("")
  const [orderError, setOrderError] = useState(false)
  const [couponNoError, setCouponNoError] = useState(false)
  const [cutDateError, setCutDateError] = useState(false)

  // Modals & Notice
  const [isOrderSearchOpen, setIsOrderSearchOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printTarget, setPrintTarget] = useState<CouponItem | null>(null)
  const [notice, setNotice] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const showNotice = useCallback((text: string, type: "success" | "error" = "success") => {
    setNotice({ text, type })
    setTimeout(() => setNotice(null), 4000)
  }, [])

  // Load options once
  useEffect(() => {
    fetch("/api/car/crm200c/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.companies?.length) setOptions(data)
      })
      .catch(() => {})
  }, [])

  // Debounce live search (180ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm)
      setPage(1)
    }, 180)
    return () => clearTimeout(t)
  }, [searchTerm])

  const fetchCoupons = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.append("company_code", companyCode)
      params.append("branch_code", branchCode)
      params.append("department_code", departmentCode)
      params.append("doc_status", docStatus)
      params.append("action_mode", actionMode)
      if (fromDate) params.append("from_date", fromDate)
      if (toDate) params.append("to_date", toDate)
      if (debouncedSearch) params.append("search", debouncedSearch)
      params.append("page", String(page))
      params.append("limit", String(PAGE_SIZE))

      const res = await fetch(`/api/car/crm200c/list?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการคูปองได้")
      const data = await res.json()
      setCoupons(data.items || [])
      setTotalCount(data.total_count || 0)
      setPendingCount(data.pending_count || 0)
      setCutCount(data.cut_count || 0)
      setTotalAmount(data.total_amount || 0)
    } catch (err: any) {
      showNotice(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล", "error")
    } finally {
      setLoading(false)
    }
  }, [
    companyCode,
    branchCode,
    departmentCode,
    docStatus,
    actionMode,
    fromDate,
    toDate,
    debouncedSearch,
    page,
    showNotice,
  ])

  useEffect(() => {
    fetchCoupons()
  }, [fetchCoupons])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const loadOrderDetailIntoScreen2 = useCallback(async (item: CouponItem, newMode: boolean) => {
    setFormError("")
    setOrderError(false)
    setCouponNoError(false)
    setCutDateError(false)
    setIsNewEntry(newMode)
    setEntryHeaderItem(item)
    setActiveCouponItem(item)
    setInputCouponNo(item.coupon_no || "")
    setInputCutDate(item.cut_date || getTodayDMY())
    setScreenMode("entry")

    try {
      const res = await fetch(
        `/api/car/crm200c/detail/${item.order_no}?company_code=${encodeURIComponent(item.company_code)}&branch_code=${encodeURIComponent(item.branch_code)}`
      )
      if (res.ok) {
        const detail = await res.json()
        const list: CouponItem[] = detail.coupons || [item]
        setEntryItems(list)
        const matched =
          list.find(
            (c) => c.seq_no === item.seq_no && c.coupon_code === item.coupon_code
          ) || list[0]
        if (matched) {
          setActiveCouponItem(matched)
          setInputCouponNo(matched.coupon_no || "")
          setInputCutDate(matched.cut_date || getTodayDMY())
        }
      } else {
        setEntryItems([item])
      }
    } catch {
      setEntryItems([item])
    }
  }, [])

  const handleOpenNewEntry = useCallback(() => {
    setFormError("")
    setOrderError(false)
    setCouponNoError(false)
    setCutDateError(false)
    setIsNewEntry(true)
    setEntryHeaderItem(null)
    setEntryItems([])
    setActiveCouponItem(null)
    setInputCouponNo("")
    setInputCutDate(getTodayDMY())
    setScreenMode("entry")
    setIsOrderSearchOpen(true)
  }, [])

  const handleSelectActiveCoupon = (item: CouponItem) => {
    setActiveCouponItem(item)
    setInputCouponNo(item.coupon_no || "")
    setInputCutDate(item.cut_date || getTodayDMY())
    setFormError("")
    setCouponNoError(false)
    setCutDateError(false)
  }

  const handleSaveCoupon = async () => {
    setFormError("")
    setOrderError(false)
    setCouponNoError(false)
    setCutDateError(false)

    if (!activeCouponItem) {
      setOrderError(true)
      setFormError("กรุณาเลือกใบขอซื้อรถยนต์และรายการคูปองที่ต้องการบันทึก")
      return
    }
    const trimmedNo = inputCouponNo.trim()
    if (!trimmedNo) {
      setCouponNoError(true)
      setFormError("กรุณาระบุเลขที่คูปอง")
      return
    }
    if (trimmedNo.length > 13) {
      setCouponNoError(true)
      setFormError("เลขที่คูปองต้องไม่เกิน 13 ตัวอักษร")
      return
    }
    if (!inputCutDate.trim()) {
      setCutDateError(true)
      setFormError("กรุณาระบุวันที่ตัดคูปอง")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/car/crm200c/cut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_no: activeCouponItem.order_no,
          order_year: activeCouponItem.order_year,
          doc_code: activeCouponItem.doc_code,
          seq_no: activeCouponItem.seq_no,
          company_code: activeCouponItem.company_code,
          branch_code: activeCouponItem.branch_code,
          department_code: activeCouponItem.department_code,
          coupon_code: activeCouponItem.coupon_code,
          coupon_no: trimmedNo,
          cut_date: inputCutDate.trim(),
          mode: activeCouponItem.is_cut ? "edit" : "cut",
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "เกิดข้อผิดพลาดในการบันทึกตัดคูปอง")
        return
      }
      // บังคับย้อนกลับหน้าจอที่ 1 อัตโนมัติหลังบันทึกสำเร็จ
      showNotice(data.message || "บันทึกตัดคูปองเรียบร้อยแล้ว", "success")
      setScreenMode("list")
      fetchCoupons()
    } catch (err: any) {
      setFormError(err.message || "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!activeCouponItem) return
    setCancelling(true)
    try {
      const res = await fetch("/api/car/crm200c/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_no: activeCouponItem.order_no,
          order_year: activeCouponItem.order_year,
          company_code: activeCouponItem.company_code,
          branch_code: activeCouponItem.branch_code,
          doc_code: activeCouponItem.doc_code,
          seq_no: activeCouponItem.seq_no,
          coupon_code: activeCouponItem.coupon_code,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถยกเลิกการตัดคูปองได้")
        setIsCancelModalOpen(false)
        return
      }
      setIsCancelModalOpen(false)
      showNotice(data.message || "ยกเลิกการตัดคูปองเรียบร้อยแล้ว", "success")
      setScreenMode("list")
      fetchCoupons()
    } catch (err: any) {
      setFormError(err.message || "เกิดข้อผิดพลาดในการยกเลิก")
      setIsCancelModalOpen(false)
    } finally {
      setCancelling(false)
    }
  }

  const handlePrintDocument = () => {
    const printContent = document.getElementById("printable-coupon-voucher")
    if (!printContent) return
    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    document.body.appendChild(iframe)
    const doc = iframe.contentWindow?.document
    if (!doc) return
    doc.open()
    doc.write(`<!DOCTYPE html><html><head><title>ใบสำคัญตัดคูปองน้ำมัน</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: 'Sarabun', sans-serif; font-size: 12px; color: #0f172a; margin: 0; padding: 14px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
      </style></head><body>${printContent.innerHTML}</body></html>`)
    doc.close()
    iframe.contentWindow?.focus()
    setTimeout(() => {
      iframe.contentWindow?.print()
      setTimeout(() => document.body.removeChild(iframe), 800)
    }, 400)
  }

  const handleExportExcel = () => {
    if (!coupons.length) return
    exportReportToExcel({
      reportCode: "COUPON_REPORT",
      reportTitle: "รายงานการตัดคูปองน้ำมันจากใบขอซื้อรถยนต์",
      params: {
        "ช่วงวันที่": `${fromDate || "-"} ถึง ${toDate || "-"}`,
        "สถานะ": actionMode === "ALL" ? "ทั้งหมด" : actionMode === "PENDING" ? "รอตัดคูปอง" : "ตัดคูปองแล้ว",
      },
      headers: [
        "เลขที่ใบขอซื้อ", "วันที่ขอซื้อ", "รหัสลูกค้า", "ชื่อลูกค้า",
        "เลขคัสซี", "เลขเครื่อง", "รหัสคูปอง", "รายละเอียดคูปอง",
        "เลขที่คูปอง", "วันที่ตัดคูปอง", "จำนวนเงิน (บาท)", "สถานะ",
      ],
      rows: coupons.map((c) => [
        c.order_no, c.order_date, c.customer_code, c.customer_name,
        c.chassis_no, c.engine_no, c.coupon_code, c.coupon_name,
        c.coupon_no || "-", c.cut_date || "-", c.amount,
        c.is_cut ? "ตัดแล้ว" : "รอตัดคูปอง",
      ]),
      summary: { "จำนวนรายการ": `${totalCount} รายการ`, "ยอดเงินรวม (บาท)": totalAmount },
    })
  }

  // Keyboard shortcuts: F1 (New), F3 (Exit), F8 (Print), F12 (Back to list)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isOrderSearchOpen || isCancelModalOpen || isPrintModalOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setIsOrderSearchOpen(false)
          setIsCancelModalOpen(false)
          setIsPrintModalOpen(false)
        }
        return
      }
      if (screenMode === "list") {
        if (e.key === "F1") {
          e.preventDefault()
          handleOpenNewEntry()
        } else if (e.key === "F3") {
          e.preventDefault()
          router.push("/car-sales")
        } else if (e.key === "F8") {
          e.preventDefault()
          const t = selectedRow || coupons[0] || null
          if (t) {
            setPrintTarget(t)
            setIsPrintModalOpen(true)
          }
        }
      } else {
        if (e.key === "F12") {
          e.preventDefault()
          setScreenMode("list")
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    screenMode, isOrderSearchOpen, isCancelModalOpen, isPrintModalOpen,
    handleOpenNewEntry, router, selectedRow, coupons,
  ])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs text-foreground">
      {/* Inline Notice Banner (ไม่ใช้ alert()) */}
      {notice && (
        <div
          className={cn(
            "mx-3.5 mt-2 rounded border px-3 py-1.5 text-xs font-semibold flex items-center justify-between shrink-0",
            notice.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
          )}
        >
          <div className="flex items-center gap-2">
            {notice.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button onClick={() => setNotice(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Clean Thai Header (ห้ามโชว์รหัสโปรแกรม / AS/400 / ชื่อตาราง) */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded bg-emerald-600 text-white flex items-center justify-center">
            <Fuel className="h-3.5 w-3.5" />
          </div>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-100">
            {screenMode === "list"
              ? "ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์"
              : "บันทึก / แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์"}
          </span>
        </div>
      </div>

      {screenMode === "list" ? (
        <>
          <Crm200FilterBar
            options={options}
            companyCode={companyCode}
            branchCode={branchCode}
            departmentCode={departmentCode}
            fromDate={fromDate}
            toDate={toDate}
            docStatus={docStatus}
            actionMode={actionMode}
            searchTerm={searchTerm}
            totalCount={totalCount}
            pendingCount={pendingCount}
            cutCount={cutCount}
            onCompanyChange={(v) => {
              setCompanyCode(v)
              setBranchCode("ALL")
              setPage(1)
            }}
            onBranchChange={(v) => {
              setBranchCode(v)
              setPage(1)
            }}
            onDepartmentChange={(v) => {
              setDepartmentCode(v)
              setPage(1)
            }}
            onFromDateChange={(v) => {
              setFromDate(v)
              setPage(1)
            }}
            onToDateChange={(v) => {
              setToDate(v)
              setPage(1)
            }}
            onDocStatusChange={(v) => {
              setDocStatus(v)
              setPage(1)
            }}
            onActionModeChange={(v) => {
              setActionMode(v)
              setPage(1)
            }}
            onSearchChange={setSearchTerm}
          />

          {/* ตารางรายการคูปองหลัก (10 แถว/หน้า, Sticky Header) */}
          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs border-collapse">
              <TableHeader className="bg-muted/50 sticky top-0 z-10 border-b border-border">
                <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                  <TableHead className="w-10 text-center py-1.5 px-1 font-bold">#</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold text-center">สถานะเอกสาร</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold text-center">เลขที่ใบขอซื้อ</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold text-center">วันที่ขอซื้อ</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold">ลูกค้า</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold">เลขคัสซี / เครื่อง</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold">รายการคูปอง</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold text-right">จำนวนเงิน</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold">เลขที่คูปอง</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold text-center">วันที่ตัด</TableHead>
                  <TableHead className="py-1.5 px-2 font-bold text-center">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                      กำลังโหลดข้อมูล...
                    </TableCell>
                  </TableRow>
                ) : coupons.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                      ไม่พบข้อมูลคูปองตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  coupons.map((it, idx) => {
                    const rowKey = getRowKey(it)
                    const isSelected = selectedKey === rowKey
                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => setSelectedKey(rowKey)}
                        onDoubleClick={() => loadOrderDetailIntoScreen2(it, false)}
                        className={cn(
                          "cursor-pointer divide-x divide-slate-200/70 dark:divide-slate-700/70 transition-colors",
                          isSelected
                            ? "bg-amber-100/70 dark:bg-amber-950/40"
                            : "hover:bg-blue-50/60 dark:hover:bg-slate-800/60"
                        )}
                      >
                        <TableCell className="text-center py-1.5 px-1 font-mono text-muted-foreground">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center">
                          {it.doc_status === "I" ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-medium">
                              ยกเลิก
                            </span>
                          ) : (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-medium">
                              ปกติ
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center font-mono font-semibold">
                          {it.order_no}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center font-mono">
                          {it.order_date}
                        </TableCell>
                        <TableCell className="py-1.5 px-2">
                          <div className="font-medium truncate max-w-[180px]">{it.customer_name}</div>
                          <div className="text-[11px] text-muted-foreground font-mono">
                            {it.customer_code}
                          </div>
                        </TableCell>
                        <TableCell className="py-1.5 px-2 font-mono text-[11px]">
                          <div>{it.chassis_no || "-"}</div>
                          <div className="text-muted-foreground">{it.engine_no || "-"}</div>
                        </TableCell>
                        <TableCell className="py-1.5 px-2">
                          <div className="font-mono">{it.coupon_code}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                            {it.coupon_name}
                          </div>
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-right font-mono font-semibold">
                          {formatCurrency(it.amount)}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {it.coupon_no || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center font-mono">
                          {it.cut_date || "-"}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-center">
                          <Button
                            size="sm"
                            variant={it.is_cut ? "outline" : "default"}
                            onClick={(e) => {
                              e.stopPropagation()
                              loadOrderDetailIntoScreen2(it, false)
                            }}
                            className={cn(
                              "h-6 px-2 text-[11px] cursor-pointer",
                              !it.is_cut && "bg-emerald-600 hover:bg-emerald-700 text-white"
                            )}
                          >
                            {it.is_cut ? (
                              <>
                                <Edit3 className="h-3 w-3 mr-1" /> แก้ไข / ดูข้อมูล
                              </>
                            ) : (
                              <>
                                <Clock className="h-3 w-3 mr-1" /> ตัดคูปอง
                              </>
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer 2 ชั้นตรึงขอบล่าง (Screen 1) */}
          <div className="border-t border-border bg-muted/20 shrink-0">
            <div className="flex flex-wrap items-center justify-between px-3.5 py-1.5 border-b border-border/50 text-xs">
              <div className="flex items-center gap-4 text-muted-foreground">
                <span>
                  ทั้งหมด <strong className="text-foreground font-mono">{totalCount}</strong> รายการ
                  (แสดงหน้าละ {PAGE_SIZE} แถว)
                </span>
                <span>
                  ยอดรวมสะสม{" "}
                  <strong className="text-emerald-700 dark:text-emerald-400 font-mono">
                    {formatCurrency(totalAmount)}
                  </strong>{" "}
                  บาท
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-6 px-2 text-xs cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="font-mono px-1.5">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-6 px-2 text-xs cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between px-3.5 py-2 gap-2">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportExcel}
                  disabled={!coupons.length}
                  className="h-7 px-3 text-xs cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  ส่งออก Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const t = selectedRow || coupons[0] || null
                    if (t) {
                      setPrintTarget(t)
                      setIsPrintModalOpen(true)
                    }
                  }}
                  disabled={!coupons.length}
                  className="h-7 px-3 text-xs cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" />
                  พิมพ์ (F8)
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleOpenNewEntry}
                  className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  ตัดคูปองใหม่ (F1)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push("/car-sales")}
                  className="h-7 px-3 text-xs cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5 mr-1" />
                  ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <Crm200HeaderCard
            selectedItem={entryHeaderItem}
            isNewMode={isNewEntry}
            formError={formError}
            orderError={orderError}
            onOpenOrderSearch={() => setIsOrderSearchOpen(true)}
            onClearOrder={() => {
              setEntryHeaderItem(null)
              setEntryItems([])
              setActiveCouponItem(null)
              setInputCouponNo("")
              setFormError("")
            }}
          />

          <Crm200DetailTabs
            items={entryItems}
            activeItem={activeCouponItem}
            couponNo={inputCouponNo}
            cutDate={inputCutDate}
            couponNoError={couponNoError}
            cutDateError={cutDateError}
            onSelectActiveItem={handleSelectActiveCoupon}
            onCouponNoChange={(val) => {
              setInputCouponNo(val)
              setCouponNoError(false)
              setFormError("")
            }}
            onCutDateChange={(val) => {
              setInputCutDate(val)
              setCutDateError(false)
              setFormError("")
            }}
          />

          {/* Footer Screen 2 ตรึงขอบล่าง */}
          <div className="flex flex-wrap items-center justify-between px-3.5 py-2 border-t border-border bg-muted/20 shrink-0 gap-2">
            <div className="flex items-center gap-2">
              {activeCouponItem?.is_cut && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  ยกเลิกการตัดคูปอง
                </Button>
              )}
              {activeCouponItem && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPrintTarget(activeCouponItem)
                    setIsPrintModalOpen(true)
                  }}
                  className="h-7 px-3 text-xs cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" />
                  พิมพ์เอกสาร
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                disabled={submitting}
                onClick={handleSaveCoupon}
                className="h-7 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <Save className="h-3.5 w-3.5 mr-1" />
                {submitting ? "กำลังบันทึก..." : "บันทึกตัดคูปอง"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setScreenMode("list")}
                className="h-7 px-3 text-xs cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                กลับหน้ารายการ (F12)
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Modals */}
      <OrderSearchModal
        open={isOrderSearchOpen}
        companyCode={companyCode}
        branchCode={branchCode}
        onClose={() => setIsOrderSearchOpen(false)}
        onSelect={(item) => {
          setIsOrderSearchOpen(false)
          loadOrderDetailIntoScreen2(item, isNewEntry)
        }}
      />

      <CancelConfirmModal
        open={isCancelModalOpen}
        target={activeCouponItem}
        cancelling={cancelling}
        onClose={() => setIsCancelModalOpen(false)}
        onConfirm={handleConfirmCancel}
      />

      <PrintVoucherModal
        open={isPrintModalOpen}
        target={printTarget}
        onClose={() => setIsPrintModalOpen(false)}
        onPrint={handlePrintDocument}
      />
    </div>
  )
}
