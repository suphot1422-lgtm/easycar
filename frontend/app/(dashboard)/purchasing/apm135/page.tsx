"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Car,
  Search,
  Filter,
  RefreshCw,
  Printer,
  Download,
  Plus,
  Eye,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Building2,
  FileSpreadsheet,
  AlertCircle,
  X,
  Check,
  Tag,
  Warehouse,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// Helper for AS/400 natural collation
export function as400SortCompare(a: string, b: string): number {
  const cleanA = (a || "").trim()
  const cleanB = (b || "").trim()
  const aIsDigit = /^[0-9]/.test(cleanA)
  const bIsDigit = /^[0-9]/.test(cleanB)
  if (!aIsDigit && bIsDigit) return -1
  if (aIsDigit && !bIsDigit) return 1
  return cleanA.localeCompare(cleanB, undefined, { numeric: true, sensitivity: "base" })
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function thaiBahtText(num: number): string {
  if (!num || isNaN(num)) return "ศูนย์บาทถ้วน"
  const textNum = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const textUnit = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const split = num.toFixed(2).split(".")
  let baht = split[0]
  let satang = split[1]

  let bahtStr = ""
  const len = baht.length
  for (let i = 0; i < len; i++) {
    const digit = parseInt(baht.charAt(i), 10)
    const unit = len - i - 1
    if (digit !== 0) {
      if (unit === 0 && digit === 1 && len > 1) {
        bahtStr += "เอ็ด"
      } else if (unit === 1 && digit === 2) {
        bahtStr += "ยี่"
      } else if (unit === 1 && digit === 1) {
        bahtStr += ""
      } else {
        bahtStr += textNum[digit]
      }
      bahtStr += textUnit[unit % 6]
    }
    if (unit % 6 === 0 && unit > 0) {
      bahtStr += "ล้าน"
    }
  }

  if (bahtStr === "") bahtStr = "ศูนย์"
  bahtStr += "บาท"

  if (satang === "00" || satang === "") {
    bahtStr += "ถ้วน"
  } else {
    let satangStr = ""
    const sLen = satang.length
    for (let i = 0; i < sLen; i++) {
      const digit = parseInt(satang.charAt(i), 10)
      const unit = sLen - i - 1
      if (digit !== 0) {
        if (unit === 0 && digit === 1 && sLen > 1) {
          satangStr += "เอ็ด"
        } else if (unit === 1 && digit === 2) {
          satangStr += "ยี่"
        } else if (unit === 1 && digit === 1) {
          satangStr += ""
        } else {
          satangStr += textNum[digit]
        }
        satangStr += textUnit[unit]
      }
    }
    bahtStr += satangStr + "สตางค์"
  }

  return bahtStr
}

interface CarOrderItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  department_code: string
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  vendor_code: string
  vendor_name: string
  chassis_no: string
  model_code: string
  model_name: string
  color_code: string
  engine_no: string
  warehouse_code: string
  ordered_qty: number
  received_qty: number
  unit_cost: number
  invoice_ref: string
  receipt_flag: string
  receipt_date?: number
  receipt_date_formatted: string
  receipt_no?: number
  actual_receipt_date?: number
  is_received: boolean
  receipt_status_label: string
}

export default function APM135Page() {
  const router = useRouter()

  // ─── VIEW MODE: list (Subfile SFL03) vs detail/receive (SCRN02/03) ───
  const [viewMode, setViewMode] = useState<"list" | "receive" | "detail">("list")
  const [selectedCar, setSelectedCar] = useState<CarOrderItem | null>(null)

  // ─── LIST FILTERS (Screen 1) ────────────────────────────────────────
  const [filterWarehouse, setFilterWarehouse] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterVendor, setFilterVendor] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // ─── DATA STATE ─────────────────────────────────────────────────────
  const [cars, setCars] = useState<CarOrderItem[]>([])
  const [totalCars, setTotalCars] = useState<number>(0)
  const [totalValue, setTotalValue] = useState<number>(0)
  const [pendingCars, setPendingCars] = useState<number>(0)
  const [receivedCars, setReceivedCars] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)

  // ─── PAGINATION (Rule 12 Standard: 10 rows/page) ────────────────────
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // ─── RECEIVE FORM STATE (Screen 2: SCRN02 / SCRN03) ─────────────────
  const [formReceiptDate, setFormReceiptDate] = useState<string>("")
  const [formDeliveryNo, setFormDeliveryNo] = useState<string>("")
  const [formDeliveryDate, setFormDeliveryDate] = useState<string>("")
  const [formWarehouse, setFormWarehouse] = useState<string>("GD1")
  const [formDeptCode, setFormDeptCode] = useState<string>("01")
  const [formNotes, setFormNotes] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)

  // ─── MODALS ─────────────────────────────────────────────────────────
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Set default receipt date to current local date in DD/MM/YY
  useEffect(() => {
    const today = new Date()
    const dd = String(today.getDate()).padStart(2, "0")
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const yy = String(today.getFullYear()).slice(-2)
    setFormReceiptDate(`${dd}/${mm}/${yy}`)
    setFormDeliveryDate(`${dd}/${mm}/${yy}`)
  }, [])

  // ─── DATA FETCHING (BIKOT3 + BIKVM1 + BIKOM4) ───────────────────────
  const fetchCarOrders = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterWarehouse !== "ALL") params.append("warehouse", filterWarehouse)
      if (filterStatus !== "ALL") params.append("receipt_status", filterStatus)
      if (filterVendor !== "ALL") params.append("vendor_code", filterVendor)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/car-orders?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลจาก AS/400 iszdta.BIKOT3 ได้")
      const json = await res.json()
      if (json.success) {
        setCars(json.items || [])
        setTotalCars(json.total_cars || 0)
        setTotalValue(json.total_value || 0)
        setPendingCars(json.pending_cars || 0)
        setReceivedCars(json.received_cars || 0)
      }
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCarOrders()
  }, [filterWarehouse, filterStatus, filterVendor, filterDateFrom, filterDateTo])

  // Reset page to 1 when filters or search change
  useEffect(() => {
    setPage(1)
  }, [filterSearch, filterWarehouse, filterStatus, filterVendor])

  // Filtered Items & Client-side Pagination (Rule 12 Standard)
  const filteredCars = useMemo(() => {
    return cars.filter(c => {
      if (!filterSearch) return true
      const q = filterSearch.toLowerCase().trim()
      return (
        String(c.po_no).includes(q) ||
        (c.chassis_no && c.chassis_no.toLowerCase().includes(q)) ||
        (c.engine_no && c.engine_no.toLowerCase().includes(q)) ||
        (c.model_code && c.model_code.toLowerCase().includes(q)) ||
        (c.model_name && c.model_name.toLowerCase().includes(q)) ||
        (c.vendor_code && c.vendor_code.toLowerCase().includes(q)) ||
        (c.vendor_name && c.vendor_name.toLowerCase().includes(q)) ||
        (c.invoice_ref && c.invoice_ref.toLowerCase().includes(q)) ||
        (c.receipt_no && String(c.receipt_no).includes(q))
      )
    })
  }, [cars, filterSearch])

  const totalPages = Math.ceil(filteredCars.length / pageSize) || 1
  const paginatedCars = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredCars.slice(start, start + pageSize)
  }, [filteredCars, page, pageSize])

  // ─── KEYBOARD SHORTCUTS ─────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (selectedCar && !selectedCar.is_received) {
          handleOpenReceive(selectedCar)
        } else if (paginatedCars.length > 0) {
          const firstPending = paginatedCars.find(c => !c.is_received) || paginatedCars[0]
          handleOpenReceive(firstPending)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode !== "list") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchCarOrders()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode !== "list") {
          setViewMode("list")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedCar, paginatedCars])

  // ─── ACTIONS ────────────────────────────────────────────────────────
  const handleOpenReceive = (car: CarOrderItem) => {
    setSelectedCar(car)
    setFormDeliveryNo(car.invoice_ref || `INV-${car.po_no}`)
    setFormWarehouse(car.warehouse_code || "GD1")
    setFormDeptCode(car.department_code || "01")
    setFormNotes("")
    setViewMode("receive")
  }

  const handleOpenDetail = (car: CarOrderItem) => {
    setSelectedCar(car)
    setViewMode("detail")
  }

  // Submit Receive Car into Warehouse GD1
  const handleSaveReceive = async () => {
    if (!selectedCar) return
    if (!formReceiptDate) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุวันที่รับของเข้าโกดัง GD1" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)
    try {
      const payload = {
        po_no: selectedCar.po_no,
        seq_no: selectedCar.seq_no,
        receipt_date: formReceiptDate,
        delivery_no: formDeliveryNo,
        delivery_date: formDeliveryDate,
        warehouse_code: formWarehouse,
        department_code: formDeptCode,
        notes: formNotes,
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm135/receive-car`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || json.message || "เกิดข้อผิดพลาดในการบันทึกรับรถยนต์")
      }

      setFeedbackMsg({
        type: "success",
        text: json.message || `บันทึกรับรถยนต์เลขตัวถัง ${selectedCar.chassis_no} เข้าโกดัง GD1 เรียบร้อยแล้ว`,
      })

      await fetchCarOrders()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "ไม่สามารถบันทึกรับรถยนต์ได้" })
    } finally {
      setSubmitting(false)
    }
  }

  // Export CSV Report
  const handleExportCsv = () => {
    const headers = [
      "สถานะการรับ",
      "เลขที่ใบสั่งซื้อ",
      "วันที่สั่งซื้อ",
      "รหัสผู้ขาย",
      "ชื่อผู้จำหน่าย/เจ้าหนี้",
      "รหัสรุ่น",
      "ชื่อรุ่น/รายละเอียด",
      "เลขตัวถัง (Chassis No.)",
      "เลขเครื่องยนต์ (Engine No.)",
      "สี",
      "คลังรับ",
      "จำนวนสั่ง",
      "รับแล้ว",
      "ราคาต่อคัน (บาท)",
      "เลขที่ใบรับของ R.V.",
      "วันที่รับของ",
    ]

    const rows = cars.map(c => [
      c.receipt_status_label,
      c.po_no,
      c.po_date_formatted,
      c.vendor_code,
      `"${c.vendor_name.replace(/"/g, '""')}"`,
      c.model_code,
      `"${c.model_name.replace(/"/g, '""')}"`,
      c.chassis_no,
      c.engine_no,
      c.color_code,
      c.warehouse_code,
      c.ordered_qty,
      c.received_qty,
      c.unit_cost.toFixed(2),
      c.receipt_no || "-",
      c.receipt_date_formatted || "-",
    ])

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.setAttribute("download", `APM135_CAR_RECEIPTS_GD1_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col pb-16">
      {/* ─────────────────────────────────────────────────────────────
          TOP APP BAR & BREADCRUMB
      ───────────────────────────────────────────────────────────── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 flex items-center justify-between shadow-sm sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 font-medium">ระบบจัดซื้อและรับสินค้า</span>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <div className="flex items-center gap-2">
            <Car className="h-4 w-4 text-purple-600" />
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              APM135 เลือกใบสั่งซื้อ เพื่อรับรถยนต์เข้าโกดัง GD1
            </h1>
          </div>
          <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 font-mono text-[10px] py-0">
            iszdta.BIKOT3
          </Badge>
          <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-300 font-mono text-[10px] py-0">
            DSPF: APM135S
          </Badge>
        </div>

        {/* Global Search Bar */}
        <div className="relative w-80">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
          <Input
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
            placeholder="ค้นหาเลขที่ PO, เลขตัวถัง, เลขเครื่อง, รุ่นรถ..."
            className="pl-9 h-8 text-xs bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          />
          {filterSearch && (
            <button
              onClick={() => setFilterSearch("")}
              className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* FEEDBACK BANNER */}
      {feedbackMsg && (
        <div
          className={`mx-6 mt-3 p-3 rounded-md flex items-center justify-between text-xs ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MAIN CONTENT AREA (2-Screen Architecture)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" ? (
        <div className="p-6 space-y-4 flex-1 flex flex-col">
          {/* Filters Bar (Screen 1) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-sm flex flex-wrap items-center gap-3 text-xs">
            {/* Warehouse Filter */}
            <div className="flex items-center gap-1.5">
              <Warehouse className="h-3.5 w-3.5 text-purple-600" />
              <span className="text-slate-500 font-medium">คลังรับสินค้า:</span>
              <select
                value={filterWarehouse}
                onChange={(e) => { setFilterWarehouse(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
              >
                <option value="ALL">ทั้งหมด (รวมรอรับเข้า GD1)</option>
                <option value="GD1">GD1 — คลังรถยนต์หลัก</option>
              </select>
            </div>

            {/* Receipt Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สถานะการรับ:</span>
              <select
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด (All Orders)</option>
                <option value="PENDING">ค้างรับเข้า GD1 (Pending)</option>
                <option value="RECEIVED">รับเข้า GD1 แล้ว (Received)</option>
              </select>
            </div>

            {/* Vendor Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">ผู้ขาย/เจ้าหนี้:</span>
              <select
                value={filterVendor}
                onChange={(e) => { setFilterVendor(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="30001">30001 — ตรีเพชรอีซูซุเซลส์ จำกัด</option>
                <option value="70003">70003 — ผู้จัดจำหน่ายรถยนต์</option>
              </select>
            </div>

            {/* Date Range with AS400DatePicker */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">วันที่สั่งซื้อ:</span>
              <div className="w-32">
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                  placeholder="จาก วันที่"
                />
              </div>
              <span className="text-slate-400">-</span>
              <div className="w-32">
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                  placeholder="ถึง วันที่"
                />
              </div>
            </div>

            {/* Reset Filters */}
            {(filterWarehouse !== "GD1" || filterStatus !== "ALL" || filterVendor !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterWarehouse("GD1")
                  setFilterStatus("ALL")
                  setFilterVendor("ALL")
                  setFilterDateFrom("")
                  setFilterDateTo("")
                  setFilterSearch("")
                  setPage(1)
                }}
                className="h-8 text-xs text-rose-600 hover:text-rose-700"
              >
                ล้างตัวกรอง
              </Button>
            )}
          </div>

          {/* Table Header Info / Summary Bar */}
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 px-1">
            <div className="flex items-center gap-3 font-medium">
              <span className="text-purple-600 font-bold">■</span>
              <span>ตาราง AS/400: <strong className="text-slate-800 dark:text-slate-200">iszdta.BIKOT3</strong></span>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px] py-0">
                Active & Schema-Ready ({cars.length} รายการ)
              </Badge>
              <span className="text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200 text-[11px]">
                ค้างรับ: <strong>{pendingCars}</strong> คัน
              </span>
              <span className="text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 text-[11px]">
                รับแล้ว: <strong>{receivedCars}</strong> คัน
              </span>
            </div>
            <div>
              มูลค่ารถยนต์สั่งซื้อรวมทั้งสิ้น: <strong className="text-slate-900 dark:text-white font-bold text-sm">{formatCurrency(totalValue)}</strong> บาท
            </div>
          </div>

          {/* Main Data Table (Rule 12 Standard: Viewport Bounding & Inner Scrollbar) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
              <Table className="text-xs w-full border-collapse">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-sm border-b border-slate-200 dark:border-slate-700">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10 text-center font-bold">#</TableHead>
                    <TableHead className="w-28 text-center font-bold">สถานะการรับ</TableHead>
                    <TableHead className="w-24 font-bold">เลขที่ใบสั่งซื้อ</TableHead>
                    <TableHead className="w-20 text-center font-bold">วันที่สั่งซื้อ</TableHead>
                    <TableHead className="w-20 font-bold">รหัสผู้ขาย</TableHead>
                    <TableHead className="min-w-[160px] font-bold">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                    <TableHead className="w-20 font-bold">รหัสรุ่น</TableHead>
                    <TableHead className="min-w-[150px] font-bold">ชื่อรุ่นรถยนต์</TableHead>
                    <TableHead className="w-44 font-bold">เลขตัวถัง (Chassis No.)</TableHead>
                    <TableHead className="w-24 font-bold">เลขเครื่องยนต์</TableHead>
                    <TableHead className="w-14 text-center font-bold">สี</TableHead>
                    <TableHead className="w-16 text-center font-bold">คลังรับ</TableHead>
                    <TableHead className="w-14 text-center font-bold">สั่ง</TableHead>
                    <TableHead className="w-14 text-center font-bold">รับแล้ว</TableHead>
                    <TableHead className="w-28 text-right font-bold">ราคา/คัน (บาท)</TableHead>
                    <TableHead className="w-24 text-center font-bold">ใบรับ R.V.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={16} className="text-center py-16 text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="h-6 w-6 animate-spin text-purple-600" />
                          <span>กำลังดึงข้อมูลใบสั่งซื้อรถยนต์จาก AS/400 (iszdta.BIKOT3)...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedCars.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={16} className="text-center py-12 text-slate-400">
                        ไม่พบข้อมูลตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedCars.map((item, idx) => {
                      const isSelected = selectedCar?.po_no === item.po_no && selectedCar?.seq_no === item.seq_no
                      const rowNum = (page - 1) * pageSize + idx + 1

                      return (
                        <TableRow
                          key={`${item.po_no}-${item.seq_no}`}
                          onClick={() => setSelectedCar(item)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-purple-50 dark:bg-purple-950/40 border-l-4 border-l-purple-600 font-medium"
                              : "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                          }`}
                        >
                          <TableCell className="text-center text-slate-400">{rowNum}</TableCell>

                          {/* Status Badge */}
                          <TableCell className="text-center">
                            {item.is_received ? (
                              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-100 text-[10px] py-0">
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                รับเข้า GD1 แล้ว
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 text-[10px] py-0">
                                <Clock className="h-3 w-3 mr-1" />
                                ค้างรับเข้า GD1
                              </Badge>
                            )}
                          </TableCell>

                          {/* PO Number */}
                          <TableCell className="font-mono font-bold text-purple-700 dark:text-purple-400">
                            {item.po_no}
                          </TableCell>

                          {/* PO Date */}
                          <TableCell className="text-center font-mono text-slate-600 dark:text-slate-300">
                            {item.po_date_formatted || "-"}
                          </TableCell>

                          {/* Vendor Code & Name */}
                          <TableCell className="font-mono text-slate-600 dark:text-slate-400">{item.vendor_code}</TableCell>
                          <TableCell className="text-slate-800 dark:text-slate-200 truncate max-w-[180px]" title={item.vendor_name}>
                            {item.vendor_name || "-"}
                          </TableCell>

                          {/* Model Code & Name */}
                          <TableCell className="font-mono font-semibold text-slate-700 dark:text-slate-300">{item.model_code}</TableCell>
                          <TableCell className="text-slate-700 dark:text-slate-300 truncate max-w-[160px]" title={item.model_name}>
                            {item.model_name || "-"}
                          </TableCell>

                          {/* Chassis No (SEROT3) */}
                          <TableCell className="font-mono font-bold text-slate-900 dark:text-white tracking-wide">
                            {item.chassis_no || "-"}
                          </TableCell>

                          {/* Engine No (STYOT3) */}
                          <TableCell className="font-mono text-slate-600 dark:text-slate-300">
                            {item.engine_no || "-"}
                          </TableCell>

                          {/* Color Code */}
                          <TableCell className="text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {item.color_code || "-"}
                          </TableCell>

                          {/* Target Warehouse (GD1) */}
                          <TableCell className="text-center font-mono font-bold text-purple-600">
                            {item.warehouse_code || "GD1"}
                          </TableCell>

                          {/* Ordered & Received Qty */}
                          <TableCell className="text-center font-mono">{item.ordered_qty}</TableCell>
                          <TableCell className="text-center font-mono font-bold text-emerald-600">
                            {item.received_qty}
                          </TableCell>

                          {/* Unit Cost */}
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatCurrency(item.unit_cost)}
                          </TableCell>

                          {/* Receipt Voucher No (if already received) */}
                          <TableCell className="text-center font-mono">
                            {item.receipt_no ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200">
                                #{item.receipt_no}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls (Rule 12 Standard: Clearly Visible Above Bottom Sticky Bar) */}
            <div className="bg-slate-50 dark:bg-slate-800/80 px-4 py-2.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <div>
                แสดง <strong>{filteredCars.length === 0 ? 0 : (page - 1) * pageSize + 1}</strong> ถึง{" "}
                <strong>{Math.min(page * pageSize, filteredCars.length)}</strong> จากทั้งหมด{" "}
                <strong>{filteredCars.length}</strong> รายการ (หน้าละ {pageSize} แถว)
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  ก่อนหน้า
                </Button>

                <div className="px-2 font-medium">
                  หน้า {page} / {totalPages}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  ถัดไป
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ─────────────────────────────────────────────────────────────
            SCREEN 2: RECEIVE FORM (SCRN02 / SCRN03 Blueprint)
        ───────────────────────────────────────────────────────────── */
        <div className="p-6 space-y-5 max-w-5xl mx-auto flex-1 w-full">
          {/* Header & Back Button */}
          <div className="flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                ย้อนกลับหน้ารายการ (F12)
              </Button>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Car className="h-5 w-5 text-purple-600" />
                {viewMode === "receive"
                  ? "บันทึกรับรถยนต์เข้าโกดัง GD1 (Issue R.V. Car into Warehouse GD1)"
                  : "รายละเอียดรถยนต์ตามใบสั่งซื้อ (Car Order Details)"}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-300 font-mono text-xs">
                DSPF: APM135S / DB: BIKOT3
              </Badge>
            </div>
          </div>

          {/* Selected Car Info Card */}
          {selectedCar && (
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-xs">
                  <Tag className="h-4 w-4 text-purple-600" />
                  ข้อมูลรถยนต์ตามใบสั่งซื้อ (P/O Car Item)
                </div>
                <div>
                  {selectedCar.is_received ? (
                    <Badge className="bg-emerald-100 text-emerald-800 text-xs">
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      รับเข้าโกดัง GD1 แล้ว (ใบรับ #{selectedCar.receipt_no})
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-xs">
                      <Clock className="h-3.5 w-3.5 mr-1" />
                      สถานะ: รอรับเข้าโกดัง GD1
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block mb-0.5">เลขที่ใบสั่งซื้อ:</span>
                  <span className="font-mono font-bold text-sm text-purple-700 dark:text-purple-400">
                    PO #{selectedCar.po_no} (ลำดับ {selectedCar.seq_no})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">วันที่สั่งซื้อ:</span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {selectedCar.po_date_formatted}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">ผู้จำหน่าย/ผู้ผลิต:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedCar.vendor_code} — {selectedCar.vendor_name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">คลังรับเป้าหมาย:</span>
                  <span className="font-mono font-bold text-purple-600 text-sm">
                    {selectedCar.warehouse_code || "GD1"} (คลังรถยนต์หลัก)
                  </span>
                </div>

                <div>
                  <span className="text-slate-400 block mb-0.5">เลขตัวถัง (Chassis No.):</span>
                  <span className="font-mono font-bold text-base text-slate-900 dark:text-white tracking-wider">
                    {selectedCar.chassis_no}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">เลขเครื่องยนต์:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {selectedCar.engine_no || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">รหัสรุ่นรถยนต์:</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {selectedCar.model_code} ({selectedCar.model_name})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">รหัสสี:</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {selectedCar.color_code || "-"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Form Box (SCRN02 / SCRN03 Blueprint) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-5 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-purple-600" />
              รายละเอียดการรับรถยนต์เข้าโกดัง (Goods Receipt Details — SCRN02/03)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Document Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสเอกสารรับรถยนต์:</label>
                <Input
                  disabled
                  value="611 — รับรถยนต์เข้าโกดัง GD1"
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Receipt Date with AS400DatePicker */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่รับของเข้าโกดัง:</label>
                <AS400DatePicker
                  disabled={viewMode === "detail"}
                  value={formReceiptDate}
                  onChange={setFormReceiptDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Receipt Voucher No (Auto-assigned) */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบรับของ (R.V. No.):</label>
                <Input
                  disabled
                  value={selectedCar?.receipt_no ? `#${selectedCar.receipt_no}` : "(ระบบออกให้อัตโนมัติ)"}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Delivery / Invoice Note No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบส่งของ/ใบกำกับภาษี:</label>
                <Input
                  disabled={viewMode === "detail"}
                  maxLength={15}
                  value={formDeliveryNo}
                  onChange={(e) => setFormDeliveryNo(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Delivery Date */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่ใบส่งของ:</label>
                <AS400DatePicker
                  disabled={viewMode === "detail"}
                  value={formDeliveryDate}
                  onChange={setFormDeliveryDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Target Warehouse */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">คลังรับสินค้า:</label>
                <select
                  disabled={viewMode === "detail"}
                  value={formWarehouse}
                  onChange={(e) => setFormWarehouse(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
                >
                  <option value="GD1">GD1 — คลังรถยนต์หลัก</option>
                  <option value="W01">W01 — คลังสินค้าหลัก</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Department */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">แผนก:</label>
                <select
                  disabled={viewMode === "detail"}
                  value={formDeptCode}
                  onChange={(e) => setFormDeptCode(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="01">01 — แผนกทั่วไป</option>
                  <option value="10">10 — แผนกขายรถยนต์</option>
                  <option value="20">20 — แผนกบริการ</option>
                </select>
              </div>

              {/* Notes / Temp Plate No */}
              <div className="md:col-span-2">
                <label className="text-slate-500 font-medium block mb-1">หมายเหตุ / เลขทะเบียนชั่วคราว:</label>
                <Input
                  disabled={viewMode === "detail"}
                  maxLength={50}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Price Box */}
            <div className="p-4 bg-slate-50/90 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="space-y-1">
                <span className="text-slate-500">จำนวนเงินตัวอักษร:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 text-xs">
                  ( {thaiBahtText(selectedCar?.unit_cost || 0)} )
                </p>
              </div>

              <div className="space-y-1 text-right min-w-[280px]">
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>ราคารถยนต์ต่อคัน:</span>
                  <span className="font-mono font-bold text-sm">
                    {formatCurrency(selectedCar?.unit_cost || 0)} บาท
                  </span>
                </div>
                <div className="flex justify-between text-slate-900 dark:text-white font-bold text-base border-t pt-2">
                  <span>ยอดสุทธิทั้งสิ้น:</span>
                  <span className="font-mono text-purple-600 dark:text-purple-400">
                    {formatCurrency(selectedCar?.unit_cost || 0)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STICKY FOOTER BAR (Rule 10 & Rule 12 Standard)
      ───────────────────────────────────────────────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
        {/* Left: Summary Info */}
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          {viewMode === "list" ? (
            <span>
              แสดง <strong>{cars.length}</strong> รายการรถยนต์ จาก AS/400 (iszdta.BIKOT3)
            </span>
          ) : (
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {viewMode === "receive"
                ? `โหมดบันทึกรับรถยนต์เลขตัวถัง ${selectedCar?.chassis_no}`
                : `โหมดดูรายละเอียดรถยนต์ PO #${selectedCar?.po_no}`}
            </span>
          )}
        </div>

        {/* Center: Action Buttons */}
        <div className="flex items-center gap-2">
          {viewMode === "list" ? (
            <>
              {/* + รับรถยนต์เข้าโกดัง GD1 (F1) */}
              <Button
                size="sm"
                onClick={() => {
                  if (selectedCar && !selectedCar.is_received) {
                    handleOpenReceive(selectedCar)
                  } else if (paginatedCars.length > 0) {
                    const firstPending = paginatedCars.find(c => !c.is_received) || paginatedCars[0]
                    handleOpenReceive(firstPending)
                  }
                }}
                className="h-8 bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                + รับรถยนต์เข้าโกดัง GD1 (F1)
              </Button>

              {/* ดูรายละเอียด (F5) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedCar}
                onClick={() => selectedCar && handleOpenDetail(selectedCar)}
                className="h-8 text-xs gap-1.5"
              >
                <Eye className="h-3.5 w-3.5 text-slate-600" />
                ดูรายละเอียด (F5)
              </Button>

              {/* พิมพ์เอกสาร R.V. (PDF) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedCar}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์เอกสาร R.V. (PDF)
              </Button>

              {/* ส่งออก Excel (.csv) */}
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="h-8 text-xs gap-1.5 text-emerald-600 border-emerald-200 hover:bg-emerald-50"
              >
                <Download className="h-3.5 w-3.5" />
                ส่งออก Excel (.csv)
              </Button>

              {/* รีเฟรช (F5) */}
              <Button
                variant="outline"
                size="sm"
                onClick={fetchCarOrders}
                className="h-8 text-xs gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                รีเฟรช (F5)
              </Button>
            </>
          ) : (
            <>
              {viewMode === "receive" && (
                <Button
                  size="sm"
                  disabled={submitting}
                  onClick={handleSaveReceive}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกรับรถยนต์ (F10 / Enter)"}
                </Button>
              )}

              {selectedCar?.is_received && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์เอกสาร R.V. (F2)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                ย้อนกลับ (F12)
              </Button>
            </>
          )}
        </div>

        {/* Far Right: ออก (F3) - Rule 10 Standard */}
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (viewMode !== "list") {
                setViewMode("list")
              } else {
                router.push("/purchasing")
              }
            }}
            className="h-8 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────────
          PRINT PREVIEW MODAL (APM135P Layout)
      ───────────────────────────────────────────────────────────── */}
      {isPrintModalOpen && selectedCar && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-lg shadow-2xl max-w-2xl w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-purple-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  ใบรับรถยนต์เข้าโกดัง GD1 (Car Receipt Voucher — APM135P)
                </h3>
              </div>
              <button
                onClick={() => setIsPrintModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Printable Area */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 font-mono space-y-3">
              <div className="text-center font-bold text-sm border-b pb-2">
                บริษัท โตโยต้า บัสส์ จำกัด (สำนักงานใหญ่)
                <div className="text-xs font-normal text-slate-500">
                  ใบรับสินค้าเข้าคลัง GD1 (Vehicle Delivery Note - GD1)
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <strong>เลขที่ใบรับ R.V.:</strong> {selectedCar.receipt_no ? `#${selectedCar.receipt_no}` : "(ยังไม่ได้รับ)"}
                </div>
                <div>
                  <strong>วันที่รับของ:</strong> {selectedCar.receipt_date_formatted || formReceiptDate}
                </div>
                <div>
                  <strong>เลขที่ใบสั่งซื้อ:</strong> PO #{selectedCar.po_no} (ลำดับ {selectedCar.seq_no})
                </div>
                <div>
                  <strong>วันที่สั่งซื้อ:</strong> {selectedCar.po_date_formatted}
                </div>
                <div>
                  <strong>ผู้จำหน่าย:</strong> {selectedCar.vendor_code} — {selectedCar.vendor_name}
                </div>
                <div>
                  <strong>คลังรับสินค้า:</strong> {selectedCar.warehouse_code || "GD1"} (โกดังหลัก)
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-300 dark:border-slate-700 text-[11px] mt-3">
                <thead className="bg-slate-200 dark:bg-slate-800 font-bold">
                  <tr>
                    <th className="border p-1.5 text-left">เลขตัวถัง (Chassis No.)</th>
                    <th className="border p-1.5 text-left">เลขเครื่องยนต์</th>
                    <th className="border p-1.5 text-left">รุ่น/สี</th>
                    <th className="border p-1.5 text-center">จำนวน</th>
                    <th className="border p-1.5 text-right">ราคา/คัน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border p-1.5 font-bold">{selectedCar.chassis_no}</td>
                    <td className="border p-1.5">{selectedCar.engine_no || "-"}</td>
                    <td className="border p-1.5">{selectedCar.model_code} / {selectedCar.color_code}</td>
                    <td className="border p-1.5 text-center">1</td>
                    <td className="border p-1.5 text-right font-bold">{formatCurrency(selectedCar.unit_cost)}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 dark:bg-slate-800/60 font-bold">
                    <td colSpan={4} className="border p-1.5 text-right">ยอดเงินรวมสุทธิ:</td>
                    <td className="border p-1.5 text-right text-purple-600">{formatCurrency(selectedCar.unit_cost)} บาท</td>
                  </tr>
                </tfoot>
              </table>

              <div className="text-[11px] text-slate-500 pt-1">
                จำนวนเงินตัวอักษร: ( {thaiBahtText(selectedCar.unit_cost)} )
              </div>

              <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[10px]">
                <div>
                  <div className="border-b border-dotted pb-6"></div>
                  <div className="mt-1 font-semibold">ผู้รับรถยนต์ (Warehouse GD1)</div>
                </div>
                <div>
                  <div className="border-b border-dotted pb-6"></div>
                  <div className="mt-1 font-semibold">ผู้ส่งมอบรถยนต์</div>
                </div>
                <div>
                  <div className="border-b border-dotted pb-6"></div>
                  <div className="mt-1 font-semibold">ผู้ตรวจสอบ / อนุมัติ</div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintModalOpen(false)}
                className="h-8 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
