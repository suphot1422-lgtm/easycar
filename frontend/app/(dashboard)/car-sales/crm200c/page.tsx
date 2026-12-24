"use client"

import { useCallback, useEffect, useState } from "react"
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
import { AlertCircle, CheckCircle2, Fuel, LogOut, CalendarClock, ArrowLeft } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import {
  Crm200Mode,
  Crm200Options,
  MonthlyCouponRow,
  PendingCutRow,
  formatMMYYLabel,
  getCurrentMMYY,
} from "./types"
import { Crm200SelectorBar } from "./Crm200SelectorBar"
import { Crm200EntryModal } from "./Crm200EntryModal"

export default function CRM200CPage() {
  const router = useRouter()
  const [options, setOptions] = useState<Crm200Options | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [departmentCode, setDepartmentCode] = useState("")
  const [mode, setMode] = useState<Crm200Mode>("pending")
  const [monthMmyy, setMonthMmyy] = useState(getCurrentMMYY())
  const [availableMonths, setAvailableMonths] = useState<string[]>([])
  const [search, setSearch] = useState("")
  const [includeAllCp, setIncludeAllCp] = useState(false)

  const [pendingRows, setPendingRows] = useState<PendingCutRow[]>([])
  const [monthlyRows, setMonthlyRows] = useState<MonthlyCouponRow[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  const [modalOpen, setModalOpen] = useState(false)
  const [selectedPending, setSelectedPending] = useState<PendingCutRow | null>(null)
  const [selectedMonthly, setSelectedMonthly] = useState<MonthlyCouponRow | null>(null)
  const [hasAutoPickedMonth, setHasAutoPickedMonth] = useState(false)

  useEffect(() => {
    fetch("/api/car/crm200c/options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOptions(d))
      .catch(() => {})
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const qs = new URLSearchParams({ company_code: companyCode })
      if (branchCode) qs.set("branch_code", branchCode)
      if (departmentCode) qs.set("department_code", departmentCode)
      if (search.trim()) qs.set("search", search.trim())

      if (mode === "pending") {
        if (includeAllCp) qs.set("include_all_cp", "true")
        const res = await fetch(`/api/car/crm200c/pending-cut?${qs}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setErrorMsg(data?.detail || "ไม่สามารถโหลดรายการคูปองรอตัดได้")
          setPendingRows([])
          setTotalAmount(0)
          return
        }
        setPendingRows(data.items || [])
        setTotalAmount(data.total_amount || 0)
      } else {
        if (monthMmyy.length === 4 && hasAutoPickedMonth) {
          qs.set("month_mmyy", monthMmyy)
        } else if (monthMmyy.length === 4 && !availableMonths.length) {
          // ปล่อยว่างครั้งแรกเพื่อให้ Backend คืนเดือนล่าสุดที่มีข้อมูลจริง
        } else if (monthMmyy.length === 4) {
          qs.set("month_mmyy", monthMmyy)
        }
        const res = await fetch(`/api/car/crm200c/monthly?${qs}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setErrorMsg(data?.detail || "ไม่สามารถโหลดรายการคูปองรายเดือนได้")
          setMonthlyRows([])
          setTotalAmount(0)
          return
        }
        setAvailableMonths(data.available_months || [])
        if (data.month_mmyy && data.month_mmyy !== monthMmyy && !hasAutoPickedMonth) {
          setMonthMmyy(data.month_mmyy)
          setHasAutoPickedMonth(true)
        }
        setMonthlyRows(data.items || [])
        setTotalAmount(data.total_amount || 0)
      }
    } catch {
      setErrorMsg("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, departmentCode, mode, monthMmyy, search, includeAllCp, hasAutoPickedMonth, availableMonths.length])

  useEffect(() => {
    const t = setTimeout(() => { fetchData() }, 150)
    return () => clearTimeout(t)
  }, [fetchData])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalOpen) {
        if (e.key === "F12" || e.key === "Escape") { e.preventDefault(); setModalOpen(false) }
        return
      }
      if (e.key === "F5") { e.preventDefault(); setMode("monthly") }
      else if (e.key === "F12") { e.preventDefault(); setMode("pending") }
      else if (e.key === "F3") { e.preventDefault(); router.push("/car-sales") }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [modalOpen, router])

  const openPendingModal = (row: PendingCutRow) => {
    setSuccessMsg("")
    setSelectedPending(row)
    setSelectedMonthly(null)
    setModalOpen(true)
  }

  const openMonthlyModal = (row: MonthlyCouponRow) => {
    setSuccessMsg("")
    setSelectedMonthly(row)
    setSelectedPending(null)
    setModalOpen(true)
  }

  const handleSaved = (res: { coupon_no: string; pay_date: string; deleted?: boolean }) => {
    setModalOpen(false)
    if (mode === "pending" && selectedPending) {
      setSuccessMsg(`ตัดคูปองเลขที่ ${res.coupon_no} สำหรับใบคำขอ ${selectedPending.order_no} เรียบร้อยแล้ว`)
      fetchData()
    } else if (mode === "monthly" && selectedMonthly) {
      if (res.deleted) {
        setSuccessMsg(`ลบคูปองของใบคำขอ ${selectedMonthly.order_no} เรียบร้อยแล้ว`)
        setMonthlyRows((prev) => prev.filter((r) => !(r.order_no === selectedMonthly.order_no && r.order_year === selectedMonthly.order_year && r.branch_code === selectedMonthly.branch_code)))
      } else {
        setSuccessMsg(`แก้ไขคูปองใบคำขอ ${selectedMonthly.order_no} เป็น ${res.coupon_no} (${res.pay_date}) เรียบร้อยแล้ว`)
        setMonthlyRows((prev) =>
          prev.map((r) =>
            r.order_no === selectedMonthly.order_no && r.order_year === selectedMonthly.order_year && r.branch_code === selectedMonthly.branch_code
              ? { ...r, edited_coupon_no: res.coupon_no, edited_pay_date: res.pay_date }
              : r
          )
        )
      }
    }
  }

  const rowCount = mode === "pending" ? pendingRows.length : monthlyRows.length

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] gap-2 overflow-hidden">
      {/* Header Title Bar */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 shadow-xs shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-emerald-600 flex items-center justify-center text-white shrink-0">
            <Fuel className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">
              ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์
            </h1>
            <p className="text-[11px] text-slate-500 leading-tight">
              {mode === "pending"
                ? "รายการคูปองรอตัดจากใบคำขอซื้อ — กดเลือกแถวเพื่อบันทึกเลขที่คูปองและวันที่ตัด"
                : `แก้ไขคูปองน้ำมันประจำเดือน ${formatMMYYLabel(monthMmyy)} — กดเลือกแถวเพื่อแก้ไขเลขที่คูปอง/วันที่`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200">
            {mode === "pending" ? "โหมด: ตัดคูปองรอตัด" : `โหมด: แก้ไขเดือน ${formatMMYYLabel(monthMmyy)}`}
          </span>
        </div>
      </div>

      {/* Selector Bar (SCRN01) */}
      <Crm200SelectorBar
        options={options}
        companyCode={companyCode}
        branchCode={branchCode}
        departmentCode={departmentCode}
        mode={mode}
        monthMmyy={monthMmyy}
        availableMonths={availableMonths}
        search={search}
        includeAllCp={includeAllCp}
        loading={loading}
        onCompanyChange={(v) => { setCompanyCode(v); setBranchCode(""); setHasAutoPickedMonth(false) }}
        onBranchChange={setBranchCode}
        onDepartmentChange={setDepartmentCode}
        onModeChange={(m) => { setMode(m); setSuccessMsg(""); setErrorMsg("") }}
        onMonthChange={(m) => { setMonthMmyy(m); setHasAutoPickedMonth(true) }}
        onSearchChange={setSearch}
        onIncludeAllCpChange={setIncludeAllCp}
        onRefresh={fetchData}
      />

      {errorMsg && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2 shrink-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Main Subfile Table (SFL03 / SFL04) */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-auto">
        {mode === "pending" ? (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="border-b border-slate-300 dark:border-slate-700 text-[11px]">
                <TableHead rowSpan={2} className="w-16 text-center font-bold border-r border-slate-200 dark:border-slate-700">เลือก</TableHead>
                <TableHead colSpan={2} className="text-center font-bold text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-slate-700 py-1">ใบคำขอซื้อ</TableHead>
                <TableHead rowSpan={2} className="font-bold border-r border-slate-200 dark:border-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead rowSpan={2} className="font-bold w-24 text-center border-r border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                <TableHead rowSpan={2} className="font-bold w-28 text-right border-r border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                <TableHead colSpan={2} className="text-center font-bold text-emerald-700 dark:text-emerald-400 py-1">คูปองน้ำมัน</TableHead>
              </TableRow>
              <TableRow className="border-b border-slate-300 dark:border-slate-700 text-[11px]">
                <TableHead className="w-24 text-center font-semibold border-r border-slate-200 dark:border-slate-700 py-1">เลขที่</TableHead>
                <TableHead className="w-24 text-center font-semibold border-r border-slate-200 dark:border-slate-700 py-1">วันที่</TableHead>
                <TableHead className="w-36 text-center font-semibold border-r border-slate-200 dark:border-slate-700 py-1">เลขที่คูปอง</TableHead>
                <TableHead className="w-24 text-center font-semibold py-1">วันที่ตัด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} className="h-32 text-center text-xs text-slate-500">กำลังโหลดข้อมูลคูปองรอตัด...</TableCell></TableRow>
              ) : pendingRows.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="h-32 text-center text-xs text-slate-500">ไม่พบรายการคูปองน้ำมันรอตัดตามเงื่อนไขที่เลือก</TableCell></TableRow>
              ) : (
                pendingRows.map((row) => (
                  <TableRow
                    key={`${row.order_year}-${row.branch_code}-${row.order_no}-${row.seq_no}`}
                    onDoubleClick={() => openPendingModal(row)}
                    className="cursor-pointer hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 text-xs"
                  >
                    <TableCell className="text-center py-1.5">
                      <Button type="button" size="sm" onClick={() => openPendingModal(row)} className="h-6 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
                        ตัด
                      </Button>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{row.order_no}</TableCell>
                    <TableCell className="text-center font-mono py-1.5">{row.order_date || "-"}</TableCell>
                    <TableCell className="font-medium py-1.5">{row.customer_name}</TableCell>
                    <TableCell className="text-center font-mono py-1.5">{row.engine_no || "-"}</TableCell>
                    <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(row.amount)}</TableCell>
                    <TableCell className="text-center font-mono text-emerald-700 dark:text-emerald-400 py-1.5">{row.coupon_no || "-"}</TableCell>
                    <TableCell className="text-center font-mono py-1.5">{row.pay_date || "-"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="border-b border-slate-300 dark:border-slate-700 text-[11px]">
                <TableHead rowSpan={2} className="w-16 text-center font-bold border-r border-slate-200 dark:border-slate-700">เลือก</TableHead>
                <TableHead colSpan={2} className="text-center font-bold text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-slate-700 py-1">คูปอง</TableHead>
                <TableHead rowSpan={2} className="font-bold border-r border-slate-200 dark:border-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead rowSpan={2} className="font-bold w-24 text-center border-r border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                <TableHead rowSpan={2} className="font-bold w-28 text-right border-r border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                <TableHead colSpan={2} className="text-center font-bold text-blue-700 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40 py-1">หลังแก้ไข</TableHead>
              </TableRow>
              <TableRow className="border-b border-slate-300 dark:border-slate-700 text-[11px]">
                <TableHead className="w-36 text-center font-semibold border-r border-slate-200 dark:border-slate-700 py-1">เลขที่คูปอง</TableHead>
                <TableHead className="w-24 text-center font-semibold border-r border-slate-200 dark:border-slate-700 py-1">วันที่</TableHead>
                <TableHead className="w-36 text-center font-semibold bg-blue-50/70 dark:bg-blue-950/40 border-r border-slate-200 dark:border-slate-700 py-1">เลขที่คูปอง</TableHead>
                <TableHead className="w-24 text-center font-semibold bg-blue-50/70 dark:bg-blue-950/40 py-1">วันที่</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} className="h-32 text-center text-xs text-slate-500">กำลังโหลดข้อมูลคูปองประจำเดือน...</TableCell></TableRow>
              ) : monthlyRows.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="h-32 text-center text-xs text-slate-500">ไม่พบรายการคูปองน้ำมันในเดือน {formatMMYYLabel(monthMmyy)}</TableCell></TableRow>
              ) : (
                monthlyRows.map((row) => (
                  <TableRow
                    key={`${row.order_year}-${row.branch_code}-${row.order_no}-${row.coupon_no}`}
                    onDoubleClick={() => openMonthlyModal(row)}
                    className="cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/30 text-xs"
                  >
                    <TableCell className="text-center py-1.5">
                      <Button type="button" size="sm" variant="outline" onClick={() => openMonthlyModal(row)} className="h-6 px-2 text-[11px] border-blue-300 text-blue-700 hover:bg-blue-50">
                        แก้ไข
                      </Button>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold py-1.5">{row.coupon_no}</TableCell>
                    <TableCell className="text-center font-mono py-1.5">{row.pay_date}</TableCell>
                    <TableCell className="font-medium py-1.5">{row.customer_name}</TableCell>
                    <TableCell className="text-center font-mono py-1.5">{row.engine_no || "-"}</TableCell>
                    <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(row.amount)}</TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/20 py-1.5">
                      {row.edited_coupon_no || ""}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/20 py-1.5">
                      {row.edited_pay_date || ""}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Pinned Footer Bar */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 shadow-xs shrink-0 text-xs">
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
          <span>ทั้งหมด <strong className="text-slate-900 dark:text-white">{rowCount}</strong> รายการ</span>
          <span>ยอดรวมสะสม <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท</span>
        </div>
        <div className="flex items-center gap-2">
          {mode === "pending" ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setMode("monthly")} className="h-7 px-3 text-xs border-blue-300 text-blue-700 hover:bg-blue-50">
              <CalendarClock className="w-3.5 h-3.5 mr-1" /> แก้ไขคูปองเดือน (F5)
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => setMode("pending")} className="h-7 px-3 text-xs">
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> กลับรายการรอตัด (F12)
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => router.push("/car-sales")} className="h-7 px-3 text-xs">
            <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
          </Button>
        </div>
      </div>

      <Crm200EntryModal
        open={modalOpen}
        mode={mode}
        pendingRow={selectedPending}
        monthlyRow={selectedMonthly}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  )
}
