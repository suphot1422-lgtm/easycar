"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  Clock,
  DollarSign,
  Filter,
  ArrowLeft,
  Check,
  RotateCcw,
  Printer,
  FileText,
  Building2,
  AlertCircle,
  CreditCard,
  X
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 12

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function toDateComparable(dmy: string): number {
  if (!dmy) return 0
  const parts = dmy.trim().split("/")
  if (parts.length === 3) {
    const dd = parts[0].padStart(2, "0")
    const mm = parts[1].padStart(2, "0")
    const yy = parts[2].length === 4 ? parts[2].slice(2) : parts[2].padStart(2, "0")
    return parseInt(`${yy}${mm}${dd}`, 10)
  }
  return 0
}

interface ChequeItem {
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_date: string
  cheque_date_num: number
  cheque_date_formatted: string
  vendor_code: string
  payee_code: string
  vendor_name: string
  payee_name: string
  amount: number
  clear_status: string // "Y" or "N"
  status_label: string
  clear_status_label: string
  clear_date?: string
  ref_voucher_no?: number
  payment_voucher_no?: number
  payment_date?: string
  payment_date_formatted?: string
  payin_type?: string
  status?: string
}

interface VendorOption {
  vendor_code: string
  vendor_name: string
  cheque_count: number
  total_amount: number
}

export default function APP210CPage() {
  const router = useRouter()

  // ── Header Criteria (SCRN01 matching AS/400 APP210 & APM136) ──
  const [companyCode] = useState<string>("99")
  const [branchCode] = useState<string>("00")
  const [clearDate, setClearDate] = useState<string>(getTodayAS400Date())
  const [selectedVendorCode, setSelectedVendorCode] = useState<string>("30001")
  const [selectedVendorName, setSelectedVendorName] = useState<string>("ตรีเพชรอีซูซุเซลส์ บจก.")
  const [bankCode, setBankCode] = useState<string>("ALL")
  const [payinType, setPayinType] = useState<string>("L") // L-Local, U-Upcountry
  const [noteType, setNoteType] = useState<string>("3") // 3-Cheque/Draft, 4-Other
  const [statusFilter, setStatusFilter] = useState<string>("ALL") // ALL, UNCLEARED, CLEARED

  // ── Data & Selection ──
  const [cheques, setCheques] = useState<ChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [tableSearch, setTableSearch] = useState("")
  const [selectedChequeNos, setSelectedChequeNos] = useState<Record<string, boolean>>({})
  const [page, setPage] = useState(1)

  // ── Vendors & Banks Lookups ──
  const [vendorsList, setVendorsList] = useState<VendorOption[]>([])
  const [banksList, setBanksList] = useState<LookupItem[]>([
    { code: "ALL", name: "ทุกธนาคาร / บัญชี" },
    { code: "CUT", name: "CU-ยูโอบี 050-1-00834-6" },
    { code: "SCB", name: "CU-ไทยพาณิชย์ 523-3-03824-6" },
    { code: "CSR", name: "CU-ไทยพาณิชย์ 523-3-03824-6" },
    { code: "CBR", name: "CU-กรุงเทพ 227-3-05411-5" },
    { code: "CBL", name: "CU-กรุงเทพ 129-3-15406-6" },
    { code: "CNR", name: "CU-ธนชาติ 631-300-0795" }
  ])

  // Lookup Dialog
  const [lookupOpen, setLookupOpen] = useState(false)

  // Print Dialog
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  // ── Fetch Vendors with Cheques ──
  const fetchVendors = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/vendors`)
      if (res.ok) {
        const json = await res.json()
        const items = json.items || []
        setVendorsList(items)
        if (items.length > 0 && !selectedVendorCode) {
          setSelectedVendorCode(items[0].vendor_code)
          setSelectedVendorName(items[0].vendor_name)
        }
      }
    } catch (err) {
      console.error("Error fetching vendors:", err)
    }
  }, [selectedVendorCode])

  // ── Fetch Cheques ──
  const fetchCheques = useCallback(async () => {
    setLoading(true)
    try {
      const qParams = new URLSearchParams()
      qParams.append("page", "1")
      qParams.append("page_size", "500")
      if (selectedVendorCode && selectedVendorCode !== "ALL") {
        qParams.append("vendor_code", selectedVendorCode)
      }
      if (bankCode && bankCode !== "ALL") {
        qParams.append("bank_code", bankCode)
      }
      if (statusFilter !== "ALL") {
        qParams.append("clear_status", statusFilter)
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/cheques?${qParams.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setCheques(items)
      } else {
        console.error("Failed to load cheques")
      }
    } catch (err) {
      console.error("Error fetching cheques:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedVendorCode, bankCode, statusFilter])

  useEffect(() => {
    fetchVendors()
  }, [fetchVendors])

  useEffect(() => {
    fetchCheques()
  }, [fetchCheques])

  // ── Vendor Select Handler ──
  const handleSelectVendor = (vCode: string, vName?: string) => {
    setSelectedVendorCode(vCode)
    if (vName) {
      setSelectedVendorName(vName)
    } else {
      const found = vendorsList.find(v => v.vendor_code === vCode)
      setSelectedVendorName(found ? found.vendor_name : vCode)
    }
    setSelectedChequeNos({})
    setPage(1)
  }

  // ── Filtered Cheques ──
  const filteredCheques = useMemo(() => {
    let result = [...cheques]

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase().trim()
      result = result.filter(
        c =>
          c.cheque_no.toLowerCase().includes(q) ||
          String(c.payment_voucher_no || "").includes(q) ||
          c.vendor_code.toLowerCase().includes(q) ||
          (c.vendor_name && c.vendor_name.toLowerCase().includes(q)) ||
          (c.bank_name && c.bank_name.toLowerCase().includes(q))
      )
    }

    return result
  }, [cheques, tableSearch])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredCheques.length / PAGE_SIZE))
  const paginatedCheques = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredCheques.slice(start, start + PAGE_SIZE)
  }, [filteredCheques, page])

  // ── Selection Handlers (matching APM136) ──
  const handleToggleSelect = (cNo: string) => {
    setSelectedChequeNos(prev => ({
      ...prev,
      [cNo]: !prev[cNo]
    }))
  }

  const handleSelectAll = () => {
    const next: Record<string, boolean> = {}
    filteredCheques.forEach(c => {
      next[c.cheque_no] = true
    })
    setSelectedChequeNos(next)
  }

  const handleDeselectAll = () => {
    setSelectedChequeNos({})
  }

  // ── Selected Totals ──
  const selectedChequesList = useMemo(() => {
    return cheques.filter(c => selectedChequeNos[c.cheque_no])
  }, [cheques, selectedChequeNos])

  const selectedCount = selectedChequesList.length
  const selectedTotalAmount = useMemo(() => {
    return selectedChequesList.reduce((sum, c) => sum + (c.amount || 0), 0)
  }, [selectedChequesList])

  // ── Clear Cheques Action (F1 Clear - Enter) ──
  const handleProcessClear = async (clearFlag: "Y" | "N" = "Y") => {
    if (selectedCount === 0) {
      alert("กรุณาติ๊กเลือกเช็คอย่างน้อย 1 ฉบับ เพื่อตัดขึ้นเงิน")
      return
    }

    const actionText = clearFlag === "Y" ? "ตัดเช็คขึ้นเงิน" : "ยกเลิกสถานะขึ้นเงิน"
    if (!confirm(`ยืนยันการ${actionText}สำหรับเช็คจำนวน ${selectedCount} ฉบับ ยอดรวม ${formatCurrency(selectedTotalAmount)} บาท ใช่หรือไม่?`)) {
      return
    }

    setProcessing(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_nos: Object.keys(selectedChequeNos).filter(k => selectedChequeNos[k]),
          clear_date: clearDate,
          clear_status: clearFlag
        })
      })

      if (res.ok) {
        const json = await res.json()
        alert(json.message || `บันทึก${actionText}สำเร็จ`)
        setSelectedChequeNos({})
        fetchCheques()
      } else {
        const errJson = await res.json()
        alert(`เกิดข้อผิดพลาด: ${errJson.detail || "ไม่สามารถดำเนินการได้"}`)
      }
    } catch (err) {
      console.error("Error clearing cheques:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setProcessing(false)
    }
  }

  // ── Keyboard Shortcuts (F1, F3, F5, F8, F12, Enter) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (selectedCount > 0 && !processing) {
          handleProcessClear("Y")
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      } else if (e.key === "F5") {
        e.preventDefault()
        handleDeselectAll()
      } else if (e.key === "F8") {
        if (selectedCount > 0) {
          e.preventDefault()
          setIsPrintModalOpen(true)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchCheques()
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        if (selectedCount > 0 && !processing) {
          e.preventDefault()
          handleProcessClear("Y")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchCheques, selectedCount, processing, selectedTotalAmount, clearDate])

  return (
    <div className="min-h-screen pb-24 bg-slate-50 dark:bg-slate-950 font-sans flex flex-col">
      <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-4">

        {/* ── Top Bar with Return Action (Rule 10 Zero-Action Header) ── */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/disbursement")}
              className="h-8 text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับหน้าหลัก (F3)
            </Button>
            <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                ตัดเช็คที่ถึงกำหนดขึ้นเงิน (Online Process Clear Cheque - APP210)
              </span>
              <Badge variant="outline" className="text-[11px] font-mono text-emerald-700 bg-emerald-500/10 border-emerald-500/30">
                APP210C
              </Badge>
              <Badge variant="secondary" className="text-[11px] font-normal text-slate-600 bg-slate-100 dark:bg-slate-800">
                บริษัท 99 | สาขา 00
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchCheques}
              disabled={loading}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              รีเฟรช (F12)
            </Button>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════════
            CARD 1: เงื่อนไขการตัดเช็คขึ้นเงิน (SCRN01 matching AS/400 APP210 ภาพที่ 2)
        ════════════════════════════════════════════════════════════ */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3 text-xs">
          <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-emerald-600" />
              <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการตัดเช็ค (SCRN01 - APP210)</span>
            </div>
            <span className="text-slate-500 font-normal text-[11px]">
              * เลือกรหัสเจ้าหนี้ / ผู้รับเงิน รายการเช็คที่ออกไว้จะปรากฏในตารางด้านล่าง จากนั้นสามารถคลิกติ๊กเลือกเช็คเพื่อตัดขึ้นเงินได้ทันที
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* บริษัท */}
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                บริษัท (Company)
              </label>
              <Input
                value="99 — บ.ระยองอีซูซุเซลส์ จก."
                disabled
                className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            {/* สาขา */}
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                สาขา (Branch)
              </label>
              <Input
                value="00 — สำนักงานใหญ่"
                disabled
                className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            {/* วันที่ตัดเช็คขึ้นเงิน */}
            <div>
              <label className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 mb-1 block">
                วันที่ตัดเช็คขึ้นเงิน (Clear Date)
              </label>
              <AS400DatePicker
                value={clearDate}
                onChange={setClearDate}
              />
            </div>

            {/* ประเภท Payin */}
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                ประเภท Pay-in (Pay-In Type)
              </label>
              <select
                value={payinType}
                onChange={(e) => setPayinType(e.target.value)}
                className="h-8 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-1 font-medium"
              >
                <option value="L">L — ในเขต (L-Local)</option>
                <option value="U">U — ข้ามเขต (U-Upcountry)</option>
              </select>
            </div>
          </div>

          {/* Row 2: Vendor Selection & Bank */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/50">
            {/* Vendor Code with F4 Lookup */}
            <div className="md:col-span-2">
              <label className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300 mb-1 flex items-center justify-between">
                <span>รหัสเจ้าหนี้ / ผู้รับเงิน (Vendor Code - Pay From)</span>
                <span className="text-[10px] text-emerald-700 font-semibold">* เลือกเจ้าหนี้ เช็คจะขึ้นมา</span>
              </label>
              <div className="flex gap-1.5">
                <Input
                  value={selectedVendorCode}
                  onChange={(e) => handleSelectVendor(e.target.value)}
                  placeholder="พิมพ์รหัสเจ้าหนี้ เช่น 30001"
                  className="h-8 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 w-32 shrink-0"
                />
                <Input
                  value={selectedVendorName}
                  disabled
                  className="h-8 text-xs font-medium text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 flex-1 truncate"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLookupOpen(true)}
                  className="h-8 px-2.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 shrink-0 gap-1"
                >
                  <Search className="h-3.5 w-3.5" />
                  F4 ค้นหา
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleSelectVendor("ALL", "ทุกเจ้าหนี้ (All Vendors)")}
                  className={cn(
                    "h-8 px-2.5 text-xs shrink-0",
                    selectedVendorCode === "ALL" ? "bg-emerald-600 text-white border-emerald-600" : "text-slate-600"
                  )}
                >
                  ทั้งหมด
                </Button>
              </div>
            </div>

            {/* Bank Code */}
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                ธนาคาร (Bank Code)
              </label>
              <select
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                className="h-8 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-1 font-medium"
              >
                {banksList.map(b => (
                  <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>

            {/* Note Type */}
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                ประเภทเช็ค (Note Type)
              </label>
              <select
                value={noteType}
                onChange={(e) => setNoteType(e.target.value)}
                className="h-8 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-1 font-medium"
              >
                <option value="3">3 — เช็ค/ดร๊าฟ (3-Cheque/Draft)</option>
                <option value="4">4 — อื่นๆ (4-Other)</option>
              </select>
            </div>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════════
            CARD 2: รายการเช็คเพื่อตัดขึ้นเงิน (Cheques Subfile Table matching APM136)
        ════════════════════════════════════════════════════════════ */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden text-xs">
          
          {/* Subfile Action Header Bar */}
          <div className="bg-slate-100 dark:bg-slate-800/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <Badge className="bg-emerald-600 text-white border-none text-[11px] font-mono">
                SUBFILE / APQ110
              </Badge>
              <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                2. รายการเช็คจ่ายตามเจ้าหนี้ (Cheques for Clearance)
              </span>
              <span className="text-slate-500 font-normal text-[11px] ml-2">
                (พบ {filteredCheques.length} ฉบับ)
              </span>
            </div>

            {/* Middle Quick Actions */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSelectAll}
                className="h-7 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950"
              >
                <CheckSquare className="h-3 w-3" /> เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDeselectAll}
                className="h-7 text-xs gap-1 text-slate-600"
              >
                <Square className="h-3 w-3" /> ล้างการเลือก
              </Button>

              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

              {/* Status Filter Toggle Pills */}
              <div className="flex items-center gap-1 bg-slate-200 dark:bg-slate-700 p-0.5 rounded-md">
                <button
                  type="button"
                  onClick={() => setStatusFilter("ALL")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                    statusFilter === "ALL" ? "bg-white dark:bg-slate-900 text-emerald-700 font-bold shadow-xs" : "text-slate-600 dark:text-slate-300"
                  )}
                >
                  ทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("UNCLEARED")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                    statusFilter === "UNCLEARED" ? "bg-white dark:bg-slate-900 text-amber-700 font-bold shadow-xs" : "text-slate-600 dark:text-slate-300"
                  )}
                >
                  ยังไม่ขึ้นเงิน
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("CLEARED")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                    statusFilter === "CLEARED" ? "bg-white dark:bg-slate-900 text-emerald-700 font-bold shadow-xs" : "text-slate-600 dark:text-slate-300"
                  )}
                >
                  ขึ้นเงินแล้ว
                </button>
              </div>

              {/* Quick Search inside subfile */}
              <div className="relative w-44">
                <Search className="absolute left-2 top-2 h-3 w-3 text-slate-400" />
                <Input
                  placeholder="ค้นหาเลขที่เช็ค..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  className="pl-7 h-7 text-xs bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Cheques Subfile Table */}
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/90 text-[11px] font-mono">
                <TableRow className="border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredCheques.length > 0 && selectedCount === filteredCheques.length}
                      onChange={(e) => {
                        if (e.target.checked) handleSelectAll()
                        else handleDeselectAll()
                      }}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5 cursor-pointer"
                    />
                  </TableHead>
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-24 text-center">สถานะ (Col 2)</TableHead>
                  <TableHead className="w-32 font-bold">เลขที่เช็ค (Cheque No)</TableHead>
                  <TableHead className="w-24 text-center">วันที่เช็ค</TableHead>
                  <TableHead className="w-32">ธนาคาร (Bank)</TableHead>
                  <TableHead className="w-14 text-center">P/I</TableHead>
                  <TableHead className="w-28 text-center font-bold text-purple-700 dark:text-purple-300">ใบสำคัญจ่าย</TableHead>
                  <TableHead className="w-24 text-center">วันที่ใบจ่าย</TableHead>
                  <TableHead className="w-20 font-mono">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="min-w-[200px]">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                  <TableHead className="w-36 text-right font-bold text-slate-900 dark:text-slate-100">ยอดเงินตามเช็ค (Amount)</TableHead>
                  <TableHead className="w-24 text-center">วันที่ขึ้นเงิน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-40 text-center text-slate-500">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-emerald-500" />
                      กำลังโหลดข้อมูลเช็ค...
                    </TableCell>
                  </TableRow>
                ) : paginatedCheques.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-36 text-center text-slate-400">
                      ไม่พบรายการเช็คที่ตรงตามเงื่อนไข (ลองเปลี่ยนรหัสเจ้าหนี้ หรือเลือก &quot;ทุกเจ้าหนี้&quot;)
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedCheques.map((c, idx) => {
                    const isSelected = !!selectedChequeNos[c.cheque_no]
                    const isCleared = c.clear_status === "Y"

                    return (
                      <TableRow
                        key={c.cheque_no}
                        onClick={() => handleToggleSelect(c.cheque_no)}
                        className={cn(
                          "cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors font-mono",
                          isSelected && "bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-l-emerald-600"
                        )}
                      >
                        {/* 1. Checkbox */}
                        <TableCell className="text-center py-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(c.cheque_no)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5 cursor-pointer"
                          />
                        </TableCell>

                        {/* 2. Seq */}
                        <TableCell className="text-center text-slate-400 py-2">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>

                        {/* 3. Status Badge in Col 2 per Rule 39 */}
                        <TableCell className="text-center py-2 font-sans">
                          {isCleared ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ขึ้นเงินแล้ว
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยังไม่ขึ้นเงิน
                            </Badge>
                          )}
                        </TableCell>

                        {/* 4. Cheque No */}
                        <TableCell className="font-mono font-bold text-blue-600 dark:text-blue-400 py-2">
                          {c.cheque_no}
                        </TableCell>

                        {/* 5. Cheque Date */}
                        <TableCell className="text-center text-slate-600 dark:text-slate-300 py-2">
                          {c.cheque_date_formatted || c.cheque_date}
                        </TableCell>

                        {/* 6. Bank Name */}
                        <TableCell className="py-2 text-slate-700 dark:text-slate-300 font-sans truncate max-w-[140px]">
                          {c.bank_name || c.bank_code}
                        </TableCell>

                        {/* 7. Payin Type */}
                        <TableCell className="text-center py-2 font-bold text-slate-600">
                          {c.payin_type || "L"}
                        </TableCell>

                        {/* 8. Payment Voucher No */}
                        <TableCell className="text-center font-mono font-bold text-purple-700 dark:text-purple-300 py-2">
                          {c.payment_voucher_no || "-"}
                        </TableCell>

                        {/* 9. Payment Date */}
                        <TableCell className="text-center text-slate-600 dark:text-slate-300 py-2">
                          {c.payment_date_formatted || c.payment_date || "-"}
                        </TableCell>

                        {/* 10. Vendor Code */}
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300 py-2">
                          {c.vendor_code}
                        </TableCell>

                        {/* 11. Vendor Name */}
                        <TableCell className="font-sans font-medium text-slate-800 dark:text-slate-200 py-2 truncate max-w-[200px]">
                          {c.vendor_name || c.payee_name}
                        </TableCell>

                        {/* 12. Cheque Amount */}
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-2">
                          {formatCurrency(c.amount)}
                        </TableCell>

                        {/* 13. Clear Date */}
                        <TableCell className="text-center text-slate-500 py-2">
                          {c.clear_date || "-"}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Subfile Pagination */}
          <div className="border-t border-slate-200 dark:border-slate-800 p-2.5 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between text-xs text-slate-500">
            <div>
              แสดง {(page - 1) * PAGE_SIZE + 1} ถึง {Math.min(page * PAGE_SIZE, filteredCheques.length)} จากทั้งหมด {filteredCheques.length} ฉบับ
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="h-7 text-xs gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> ก่อนหน้า
              </Button>
              <span className="font-mono">
                หน้า {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="h-7 text-xs gap-1"
              >
                ถัดไป <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* ════════════════════════════════════════════════════════════
              TOTALS SUMMARY FOOTER (matching APM136 pattern)
          ════════════════════════════════════════════════════════════ */}
          <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 p-4">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              {/* Thai Baht text on Left */}
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm">
                  ( {thaiBahtText(selectedTotalAmount)} )
                </span>
              </div>

              {/* 3 Summary Boxes on Right */}
              <div className="grid grid-cols-3 gap-2.5 w-full md:w-auto text-xs">
                {/* 1. Selected Count */}
                <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right min-w-[130px]">
                  <span className="text-[10px] text-slate-500 font-medium">จำนวนเช็คที่เลือก</span>
                  <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                    {selectedCount} / {filteredCheques.length} ฉบับ
                  </span>
                </div>

                {/* 2. Total Amount */}
                <div className="flex flex-col gap-0.5 p-2 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-right min-w-[150px]">
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">ยอดเงินเช็ครวมที่เลือก</span>
                  <span className="font-mono font-black text-sm text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(selectedTotalAmount)}
                  </span>
                </div>

                {/* 3. Status */}
                <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right min-w-[130px]">
                  <span className="text-[10px] text-slate-500 font-medium">สถานะ</span>
                  <span className="font-semibold text-xs text-emerald-600 dark:text-emerald-400">
                    {selectedCount > 0 ? "พร้อมบันทึกตัดเช็ค" : "ยังไม่ได้เลือกเช็ค"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          STICKY FOOTER BAR (ภาพที่ 2 / APM136 Footer)
      ───────────────────────────────────────────────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-4 text-xs">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="h-8 text-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าเดิม
          </Button>
          <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
            Entry User : Admin : {clearDate} | Clear Cheque Reconcile : APP210
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={handleDeselectAll}
            className="h-8 text-xs gap-1.5 text-slate-700 border-slate-300 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            F5 คืนค่าการเลือก
          </Button>

          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={selectedCount === 0}
            onClick={() => setIsPrintModalOpen(true)}
            className="h-8 text-xs gap-1.5 text-indigo-700 border-indigo-300 hover:bg-indigo-50 shrink-0"
          >
            <Printer className="h-3.5 w-3.5 text-indigo-600" />
            พิมพ์รายงานเช็คตัดจ่าย (F8)
          </Button>

          <Button
            size="sm"
            disabled={processing || selectedCount === 0}
            onClick={() => handleProcessClear("Y")}
            className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-sm"
          >
            <Check className="h-3.5 w-3.5" />
            {processing ? "กำลังบันทึก..." : "F1 บันทึกตัดเช็คขึ้นเงิน (Enter)"}
          </Button>

          {statusFilter === "CLEARED" && (
            <Button
              variant="outline"
              size="sm"
              disabled={processing || selectedCount === 0}
              onClick={() => handleProcessClear("N")}
              className="h-8 text-xs text-rose-600 border-rose-300 hover:bg-rose-50"
            >
              ยกเลิกสถานะขึ้นเงิน
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────────
          SEARCH LOOKUP MODAL (F4)
      ───────────────────────────────────────────────────────────── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title="ค้นหารหัสเจ้าหนี้ / ผู้รับเงิน (Vendors with Cheques)"
        items={vendorsList.map(v => ({
          code: v.vendor_code,
          name: `${v.vendor_name} | ${v.cheque_count} ฉบับ | ยอดรวม ${formatCurrency(v.total_amount)} บาท`
        }))}
        onSelect={(item) => {
          handleSelectVendor(item.code, item.name.split(" | ")[0])
        }}
      />

      {/* ─────────────────────────────────────────────────────────────
          PRINT REPORT DIALOG (F8)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Printer className="h-5 w-5 text-indigo-600" />
              รายงานรายการเช็คที่ตัดขึ้นเงิน (Cheque Clearance Report - APP210)
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 space-y-4 bg-white text-slate-900 border rounded-lg text-xs print:p-0 print:border-none">
            {/* Header */}
            <div className="border-b-2 border-slate-800 pb-2 flex justify-between items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                <p className="text-xs text-slate-600">RAYONG ISUZU SALES CO., LTD. (สำนักงานใหญ่ / สาขา 00)</p>
                <p className="text-[11px] text-slate-500">เลขประจำตัวผู้เสียภาษี: 0105517012921</p>
              </div>
              <div className="text-right">
                <div className="font-bold text-sm text-slate-900">รายงานการตัดเช็คขึ้นเงิน</div>
                <div className="text-xs text-slate-600">วันที่ตัดขึ้นเงิน: <strong className="text-slate-900">{clearDate}</strong></div>
                <div className="text-xs text-slate-600">จำนวน: <strong>{selectedCount} ฉบับ</strong></div>
              </div>
            </div>

            {/* Table */}
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-slate-100 font-bold border-b border-slate-300">
                  <th className="py-1 px-2 border-r border-slate-300 w-10 text-center">#</th>
                  <th className="py-1 px-2 border-r border-slate-300 w-28 text-left">เลขที่เช็ค</th>
                  <th className="py-1 px-2 border-r border-slate-300 w-20 text-center">วันที่เช็ค</th>
                  <th className="py-1 px-2 border-r border-slate-300 w-24 text-center">ใบสำคัญจ่าย</th>
                  <th className="py-1 px-2 border-r border-slate-300 text-left">เจ้าหนี้ / ผู้รับเงิน</th>
                  <th className="py-1 px-2 border-r border-slate-300 w-28 text-left">ธนาคาร</th>
                  <th className="py-1 px-2 w-32 text-right">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>
                {selectedChequesList.map((c, idx) => (
                  <tr key={c.cheque_no} className="border-b border-slate-200">
                    <td className="py-1 px-2 border-r border-slate-200 text-center">{idx + 1}</td>
                    <td className="py-1 px-2 border-r border-slate-200 font-mono font-bold text-blue-700">{c.cheque_no}</td>
                    <td className="py-1 px-2 border-r border-slate-200 text-center font-mono">{c.cheque_date_formatted || c.cheque_date}</td>
                    <td className="py-1 px-2 border-r border-slate-200 text-center font-mono">{c.payment_voucher_no || "-"}</td>
                    <td className="py-1 px-2 border-r border-slate-200">{c.vendor_code} - {c.vendor_name || c.payee_name}</td>
                    <td className="py-1 px-2 border-r border-slate-200">{c.bank_name || c.bank_code}</td>
                    <td className="py-1 px-2 text-right font-mono font-bold">{formatCurrency(c.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
                  <td colSpan={6} className="py-1.5 px-2 border-r border-slate-300 text-right">
                    รวมทั้งสิ้น ({selectedCount} ฉบับ)
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono text-emerald-700 text-sm">
                    {formatCurrency(selectedTotalAmount)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Thai Baht text */}
            <div className="p-2 bg-slate-50 rounded border border-slate-200 text-xs">
              <span className="font-semibold text-slate-600 mr-2">จำนวนเงินตัวอักษร:</span>
              <strong className="text-emerald-700">{thaiBahtText(selectedTotalAmount)}</strong>
            </div>

            {/* Signature Block */}
            <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-200">
              <div className="text-center space-y-8">
                <p className="text-xs text-slate-600 font-medium">ผู้ตัดเช็คขึ้นเงิน (Reconciled By)</p>
                <div className="border-b border-dashed border-slate-400 w-48 mx-auto" />
                <p className="text-xs text-slate-500">วันที่: {clearDate}</p>
              </div>
              <div className="text-center space-y-8">
                <p className="text-xs text-slate-600 font-medium">ผู้ตรวจสอบ / ผู้อนุมัติ (Approved By)</p>
                <div className="border-b border-dashed border-slate-400 w-48 mx-auto" />
                <p className="text-xs text-slate-500">วันที่: ____/____/____</p>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" /> พิมพ์ (Print)
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsPrintModalOpen(false)}
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
