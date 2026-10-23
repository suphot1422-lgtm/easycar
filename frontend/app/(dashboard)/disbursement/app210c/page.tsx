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
  Check,
  RotateCcw,
  Printer,
  FileText,
  Building2,
  AlertCircle,
  CreditCard,
  X,
  FileSpreadsheet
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
  TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 15

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export interface ChequeItem {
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

export interface VendorOption {
  vendor_code: string
  vendor_name: string
  cheque_count: number
  total_amount: number
}

export default function APP210CPage() {
  const router = useRouter()

  // ── Header Criteria (SCRN01 matching AS/400 APP210) ──
  const [companyCode] = useState<string>("99")
  const [branchCode] = useState<string>("00")
  const [clearDate, setClearDate] = useState<string>(getTodayAS400Date())
  const [selectedVendorCode, setSelectedVendorCode] = useState<string>("ALL")
  const [selectedVendorName, setSelectedVendorName] = useState<string>("ทุกเจ้าหนี้ (ทั้งหมด)")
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

  // Lookup Dialog (Vendor F4)
  const [lookupOpen, setLookupOpen] = useState(false)

  // Print Dialog
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // ── Fetch Vendors with Cheques ──
  const fetchVendors = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/vendors`)
      if (res.ok) {
        const json = await res.json()
        const items = json.items || []
        setVendorsList(items)
      }
    } catch (err) {
      console.error("Error fetching vendors:", err)
    }
  }, [])

  // ── Fetch Cheques ──
  const fetchCheques = useCallback(async () => {
    setLoading(true)
    try {
      const qParams = new URLSearchParams()
      qParams.append("page", "1")
      qParams.append("page_size", "1000")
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
      const found = vendorsList.find((v) => v.vendor_code === vCode)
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
        (c) =>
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

  // ── Selectable (Uncleared) Cheques ──
  const selectableCheques = useMemo(() => {
    return filteredCheques.filter((c) => c.clear_status !== "Y")
  }, [filteredCheques])

  // ── Selection Handlers ──
  const handleToggleSelect = (cNo: string) => {
    const target = cheques.find((c) => c.cheque_no === cNo)
    if (target && target.clear_status === "Y") return // ห้ามเลือกเช็คที่ขึ้นเงินแล้ว
    setSelectedChequeNos((prev) => ({
      ...prev,
      [cNo]: !prev[cNo]
    }))
  }

  const handleSelectAll = () => {
    const next: Record<string, boolean> = {}
    filteredCheques.forEach((c) => {
      if (c.clear_status !== "Y") {
        next[c.cheque_no] = true
      }
    })
    setSelectedChequeNos(next)
  }

  const handleDeselectAll = () => {
    setSelectedChequeNos({})
  }

  // ── Calculated Selection Stats ──
  const selectedChequesList = useMemo(() => {
    return filteredCheques.filter((c) => !!selectedChequeNos[c.cheque_no] && c.clear_status !== "Y")
  }, [filteredCheques, selectedChequeNos])

  const selectedCount = selectedChequesList.length
  const selectedTotalAmount = useMemo(() => {
    return selectedChequesList.reduce((sum, c) => sum + (Number(c.amount) || 0), 0)
  }, [selectedChequesList])

  const grandTotalAmount = useMemo(() => {
    return filteredCheques.reduce((sum, c) => sum + (Number(c.amount) || 0), 0)
  }, [filteredCheques])

  // ── Process Clear Cheques ──
  const handleProcessClear = async (newClearStatus: "Y" | "N") => {
    if (selectedCount === 0) {
      alert("กรุณาเลือกเช็คอย่างน้อย 1 ฉบับเพื่อทำรายการ")
      return
    }

    const cNos = selectedChequesList.map((c) => c.cheque_no)
    const actionLabel = newClearStatus === "Y" ? "ตัดเช็คขึ้นเงิน" : "ยกเลิกสถานะขึ้นเงิน"
    const confirmMsg = `ยืนยันการ${actionLabel}จำนวน ${selectedCount} ฉบับ ยอดเงินรวม ${formatCurrency(selectedTotalAmount)} บาท ณ วันที่ ${clearDate} หรือไม่?`

    if (!confirm(confirmMsg)) return

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_nos: cNos,
          clear_date: clearDate,
          clear_status: newClearStatus
        })
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "เกิดข้อผิดพลาดในการบันทึกตัดเช็ค")
      }

      const resData = await res.json()
      alert(`บันทึกเรียบร้อย: ${resData.message || `ดำเนินการ ${selectedCount} ฉบับสำเร็จ`}`)

      setSelectedChequeNos({})
      await fetchCheques()
      await fetchVendors()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Print Report Handler ──
  const handleOpenPrintReport = () => {
    const listToPrint = selectedCount > 0 ? selectedChequesList : filteredCheques
    const tot = listToPrint.reduce((s, c) => s + (Number(c.amount) || 0), 0)

    const printObj: VoucherPrintData = {
      voucher_title: "รายงานการตัดเช็คที่ถึงกำหนดขึ้นเงิน (APP210C Bank Reconcile)",
      doc_no: 210,
      doc_date: clearDate,
      ref_doc_no: `ตัดเช็คขึ้นเงิน ณ วันที่ ${clearDate}`,
      payment_method: "เช็คขึ้นเงินกับธนาคาร (Bank Reconcile)",
      payee_name: selectedVendorCode === "ALL" ? "ทุกเจ้าหนี้ (All Payees)" : selectedVendorName,
      gl_entries: listToPrint.map((c, idx) => ({
        seq_no: idx + 1,
        account_code: c.cheque_no,
        account_name: `${c.vendor_name || c.payee_name} (${c.bank_name || c.bank_code})`,
        debit_credit: c.clear_status === "Y" ? "CLR" : "PND",
        amount: c.amount,
        narrative: `ใบสำคัญ #${c.payment_voucher_no || "-"} วันที่เช็ค: ${c.cheque_date_formatted || c.cheque_date}`,
      })),
      total_gross: tot,
      net_amount: tot,
      narrative: `สรุปรายการเช็คตัดจ่าย จำนวน ${listToPrint.length} ฉบับ รวมยอดเงิน ${formatCurrency(tot)} บาท`,
    }

    setPrintData(printObj)
    setPrintOpen(true)
  }

  // ── Export Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APP210C",
      reportTitle: "รายงานเช็คตัดจ่ายที่ถึงกำหนดขึ้นเงิน (Bank Reconcile)",
      params: {
        "วันที่ตัดเช็ค": clearDate,
        "เจ้าหนี้": `${selectedVendorCode} — ${selectedVendorName}`,
        "ธนาคาร": bankCode,
        "ผู้ใช้งาน": "OPERATOR"
      },
      headers: [
        "#", "สถานะ", "เลขที่เช็ค", "วันที่เช็ค", "ธนาคาร", "P/I",
        "ใบสำคัญจ่าย", "วันที่ใบจ่าย", "รหัสเจ้าหนี้", "ชื่อผู้รับเงิน / เจ้าหนี้",
        "ยอดเงินตามเช็ค (บาท)", "วันที่ขึ้นเงิน"
      ],
      rows: filteredCheques.map((c, idx) => [
        idx + 1,
        c.clear_status === "Y" ? "ขึ้นเงินแล้ว" : "ยังไม่ขึ้นเงิน",
        c.cheque_no,
        c.cheque_date_formatted || c.cheque_date,
        c.bank_name || c.bank_code,
        c.payin_type || "L",
        c.payment_voucher_no || "-",
        c.payment_date_formatted || c.payment_date || "-",
        c.vendor_code,
        c.vendor_name || c.payee_name,
        c.amount,
        c.clear_date || "-"
      ])
    })
  }

  // ── Keyboard Shortcuts (AS/400 Standards) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lookupOpen || printOpen) return

      if (e.key === "F1" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault()
        if (selectedCount > 0) {
          handleProcessClear("Y")
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      } else if (e.key === "F5") {
        e.preventDefault()
        handleDeselectAll()
      } else if (e.key === "F8") {
        e.preventDefault()
        handleOpenPrintReport()
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchCheques()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [lookupOpen, printOpen, selectedCount, clearDate, fetchCheques, router])

  // Lookup items for SearchLookupDialog
  const lookupVendorItems: LookupItem[] = useMemo(() => {
    return [
      { code: "ALL", name: "ทุกเจ้าหนี้ (ทั้งหมด)", extra: `${cheques.length} ฉบับ` },
      ...vendorsList.map((v) => ({
        code: v.vendor_code,
        name: v.vendor_name,
        extra: `${v.cheque_count} ฉบับ (${formatCurrency(v.total_amount)} บ.)`,
      }))
    ]
  }, [vendorsList, cheques.length])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* ── Top Header Bar (shrink-0) ── */}
      <div className="shrink-0 border-b bg-card px-3 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded text-xs">
            APP210C
          </span>
          <h1 className="text-sm font-bold text-foreground">
            ตัดเช็คที่ถึงกำหนดขึ้นเงิน (Online Process Clear Cheque — Bank Reconcile)
          </h1>
          <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground bg-muted/30 ml-2">
            บริษัท 99 | สาขา 00
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportExcel}
            className="h-7 px-2 text-xs"
            title="ส่งออก Excel"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 mr-1" />
            <span>Excel</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchCheques}
            disabled={loading}
            className="h-7 px-2 text-xs"
            title="รีเฟรชข้อมูล (F12)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            <span>รีเฟรช (F12)</span>
          </Button>
        </div>
      </div>

      {/* ── Fixed Criteria Header Card (shrink-0) ── */}
      <div className="shrink-0 bg-card border-b border-border p-3 space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
          {/* บริษัท */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground mb-0.5 block">
              บริษัท (Company)
            </label>
            <Input
              value="99 — บ.ระยองอีซูซุเซลส์ จก."
              disabled
              className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-muted/30 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          {/* สาขา */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground mb-0.5 block">
              สาขา (Branch)
            </label>
            <Input
              value="00 — สำนักงานใหญ่"
              disabled
              className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-muted/30 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            />
          </div>

          {/* วันที่ตัดเช็คขึ้นเงิน */}
          <div>
            <label className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-0.5 block">
              วันที่ตัดเช็คขึ้นเงิน (Clear Date)
            </label>
            <AS400DatePicker
              value={clearDate}
              onChange={setClearDate}
            />
          </div>

          {/* ประเภท Payin */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground mb-0.5 block">
              ประเภท Pay-in (Pay-In Type)
            </label>
            <select
              value={payinType}
              onChange={(e) => setPayinType(e.target.value)}
              className="h-7 w-full text-xs border border-border rounded-md bg-background px-2 font-medium"
            >
              <option value="L">L — ในเขต (L-Local)</option>
              <option value="U">U — ข้ามเขต (U-Upcountry)</option>
            </select>
          </div>

          {/* Vendor Code with F4 Lookup */}
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-foreground mb-0.5 flex items-center justify-between">
              <span>รหัสเจ้าหนี้ / ผู้รับเงิน (Vendor Code - Pay From)</span>
              <span className="text-[10px] text-emerald-600 font-semibold">* เลือกเจ้าหนี้ เช็คจะขึ้นมา</span>
            </label>
            <div className="flex gap-1">
              <Input
                value={selectedVendorCode}
                onChange={(e) => handleSelectVendor(e.target.value)}
                className="h-7 text-xs font-mono font-bold w-28 shrink-0 bg-background"
              />
              <Input
                value={selectedVendorName}
                disabled
                className="h-7 text-xs font-medium bg-muted/30 flex-1 truncate"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLookupOpen(true)}
                className="h-7 px-2 text-xs bg-muted/20 shrink-0 gap-1"
                title="ค้นหาเจ้าหนี้ (F4)"
              >
                <Search className="h-3 w-3" />
                F4 ค้นหา
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectVendor("ALL", "ทุกเจ้าหนี้ (ทั้งหมด)")}
                className={cn(
                  "h-7 px-2 text-xs shrink-0",
                  selectedVendorCode === "ALL" ? "bg-emerald-600 text-white border-emerald-600 font-bold" : ""
                )}
              >
                ทั้งหมด
              </Button>
            </div>
          </div>

          {/* Bank Code */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground mb-0.5 block">
              ธนาคาร (Bank Code)
            </label>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="h-7 w-full text-xs border border-border rounded-md bg-background px-2 font-medium"
            >
              {banksList.map((b) => (
                <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>

          {/* Note Type */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground mb-0.5 block">
              ประเภทเช็ค (Note Type)
            </label>
            <select
              value={noteType}
              onChange={(e) => setNoteType(e.target.value)}
              className="h-7 w-full text-xs border border-border rounded-md bg-background px-2 font-medium"
            >
              <option value="3">3 — เช็ค/ดร๊าฟ (3-Cheque/Draft)</option>
              <option value="4">4 — อื่นๆ (4-Other)</option>
            </select>
          </div>
        </div>

        {/* Filter and Selection Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/40">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectableCheques.length === 0}
              onClick={handleSelectAll}
              className={cn(
                "h-6 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40",
                selectableCheques.length === 0 && "opacity-40 cursor-not-allowed"
              )}
              title={selectableCheques.length === 0 ? "ไม่มีเช็คที่ยังไม่ขึ้นเงินให้เลือก" : "เลือกเช็คที่ยังไม่ขึ้นเงินทั้งหมด"}
            >
              <CheckSquare className="h-3 w-3" /> เลือกทั้งหมด
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDeselectAll}
              className="h-6 text-xs gap-1 text-muted-foreground"
            >
              <Square className="h-3 w-3" /> ล้างการเลือก
            </Button>

            <div className="h-3.5 w-px bg-border mx-1" />

            {/* Status Filter Toggle Pills */}
            <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                  statusFilter === "ALL" ? "bg-background text-emerald-700 dark:text-emerald-400 font-bold shadow-xs" : "text-muted-foreground"
                )}
              >
                ทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("UNCLEARED")}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                  statusFilter === "UNCLEARED" ? "bg-background text-amber-700 dark:text-amber-400 font-bold shadow-xs" : "text-muted-foreground"
                )}
              >
                ยังไม่ขึ้นเงิน
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("CLEARED")}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-medium transition-colors",
                  statusFilter === "CLEARED" ? "bg-background text-emerald-700 dark:text-emerald-400 font-bold shadow-xs" : "text-muted-foreground"
                )}
              >
                ขึ้นเงินแล้ว
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-44">
              <Search className="absolute left-2 top-1.5 h-3 w-3 text-muted-foreground" />
              <Input
                placeholder="ค้นหาเลขที่เช็ค..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="pl-7 h-6 text-xs bg-background"
              />
            </div>
            <span className="text-[11px] text-muted-foreground">
              (พบ <strong className="text-foreground font-mono">{filteredCheques.length}</strong> ฉบับ)
            </span>
          </div>
        </div>
      </div>

      {/* ── Cheques Table Container (flex-1 min-h-0 overflow-auto) ── */}
      <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border text-[11px] font-mono">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center py-1 px-2">
                <input
                  type="checkbox"
                  checked={selectableCheques.length > 0 && selectedCount === selectableCheques.length}
                  disabled={selectableCheques.length === 0}
                  onChange={(e) => {
                    if (e.target.checked) handleSelectAll()
                    else handleDeselectAll()
                  }}
                  className={cn(
                    "rounded border-border text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5",
                    selectableCheques.length === 0 ? "opacity-25 cursor-not-allowed" : "cursor-pointer"
                  )}
                  title={selectableCheques.length === 0 ? "ไม่มีเช็คที่สามารถเลือกได้" : "เลือกเช็คที่ยังไม่ขึ้นเงินทั้งหมด"}
                />
              </TableHead>
              <TableHead className="w-10 text-center py-1">#</TableHead>
              <TableHead className="w-24 text-center font-sans font-semibold">สถานะ</TableHead>
              <TableHead className="w-28 font-bold">เลขที่เช็ค</TableHead>
              <TableHead className="w-24 text-center">วันที่เช็ค</TableHead>
              <TableHead className="w-32 font-sans font-semibold">ธนาคาร</TableHead>
              <TableHead className="w-12 text-center">P/I</TableHead>
              <TableHead className="w-24 text-center font-bold text-purple-700 dark:text-purple-300">ใบสำคัญจ่าย</TableHead>
              <TableHead className="w-24 text-center">วันที่ใบจ่าย</TableHead>
              <TableHead className="w-20 font-mono">รหัสเจ้าหนี้</TableHead>
              <TableHead className="min-w-[180px] font-sans font-semibold">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
              <TableHead className="w-32 text-right font-bold text-foreground">ยอดเงินตามเช็ค</TableHead>
              <TableHead className="w-24 text-center">วันที่ขึ้นเงิน</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs">
            {loading ? (
              <TableRow>
                <TableCell colSpan={13} className="h-64 text-center text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดข้อมูลเช็ค...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedCheques.length === 0 ? (
              <TableRow>
                <TableCell colSpan={13} className="h-64 text-center text-muted-foreground">
                  ไม่พบรายการเช็คที่ตรงตามเงื่อนไข (ลองเปลี่ยนรหัสเจ้าหนี้ หรือเลือก &quot;ทุกเจ้าหนี้&quot;)
                </TableCell>
              </TableRow>
            ) : (
              paginatedCheques.map((c, idx) => {
                const isCleared = c.clear_status === "Y"
                const isSelected = !!selectedChequeNos[c.cheque_no] && !isCleared
                const rowIdx = (page - 1) * PAGE_SIZE + idx + 1

                return (
                  <TableRow
                    key={`cheque-${c.cheque_no}-${idx}`}
                    onClick={() => {
                      if (!isCleared) handleToggleSelect(c.cheque_no)
                    }}
                    className={cn(
                      "h-8 py-1 px-2.5 text-xs transition-colors border-b border-border/50",
                      isCleared
                        ? "opacity-60 bg-slate-50/50 dark:bg-slate-900/20 cursor-default"
                        : "cursor-pointer hover:bg-muted/40",
                      isSelected
                        ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium border-l-4 border-l-emerald-600"
                        : "",
                      idx % 2 === 1 && !isSelected && !isCleared && "bg-muted/15"
                    )}
                  >
                    {/* 1. Checkbox */}
                    <TableCell className="text-center py-1 px-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isCleared}
                        onChange={() => {
                          if (!isCleared) handleToggleSelect(c.cheque_no)
                        }}
                        className={cn(
                          "rounded border-border text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5",
                          isCleared
                            ? "opacity-20 cursor-not-allowed bg-slate-200 dark:bg-slate-700"
                            : "cursor-pointer"
                        )}
                        title={isCleared ? "เช็คนี้ขึ้นเงินแล้ว ไม่สามารถเลือกได้" : "เลือกเช็คเพื่อตัดขึ้นเงิน"}
                      />
                    </TableCell>

                    {/* 2. Seq */}
                    <TableCell className="text-center font-mono text-muted-foreground text-[10px] py-1">
                      {rowIdx}
                    </TableCell>

                    {/* 3. Status Badge in Col 2 (Rule 39) */}
                    <TableCell className="text-center py-1 font-sans">
                      {isCleared ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ขึ้นเงินแล้ว
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ยังไม่ขึ้นเงิน
                        </Badge>
                      )}
                    </TableCell>

                    {/* 4. Cheque No */}
                    <TableCell className="font-mono font-bold text-blue-600 dark:text-blue-400 py-1">
                      {c.cheque_no}
                    </TableCell>

                    {/* 5. Cheque Date */}
                    <TableCell className="text-center font-mono py-1">
                      {c.cheque_date_formatted || c.cheque_date}
                    </TableCell>

                    {/* 6. Bank Name */}
                    <TableCell className="py-1 font-sans truncate max-w-[130px]">
                      {c.bank_name || c.bank_code}
                    </TableCell>

                    {/* 7. Payin Type */}
                    <TableCell className="text-center py-1 font-mono font-bold text-muted-foreground">
                      {c.payin_type || "L"}
                    </TableCell>

                    {/* 8. Payment Voucher No */}
                    <TableCell className="text-center font-mono font-bold text-purple-700 dark:text-purple-300 py-1">
                      {c.payment_voucher_no || "-"}
                    </TableCell>

                    {/* 9. Payment Date */}
                    <TableCell className="text-center font-mono py-1">
                      {c.payment_date_formatted || c.payment_date || "-"}
                    </TableCell>

                    {/* 10. Vendor Code */}
                    <TableCell className="font-mono py-1">
                      {c.vendor_code}
                    </TableCell>

                    {/* 11. Vendor Name */}
                    <TableCell className="font-sans font-medium py-1 truncate max-w-[180px]">
                      {c.vendor_name || c.payee_name}
                    </TableCell>

                    {/* 12. Cheque Amount */}
                    <TableCell className="text-right font-mono font-bold text-foreground py-1">
                      {formatCurrency(c.amount)}
                    </TableCell>

                    {/* 13. Clear Date */}
                    <TableCell className="text-center font-mono text-muted-foreground py-1">
                      {c.clear_date || "-"}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── Pinned 2-Row Footer (shrink-0) ── */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Row 1: Pagination info, Selected Stats & Pagination buttons */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground">
              ทั้งหมด: <strong className="text-foreground font-mono">{filteredCheques.length}</strong> ฉบับ (แสดงหน้าละ {PAGE_SIZE} แถว)
            </span>
            <span>·</span>
            <span className="text-muted-foreground">
              เลือก: <strong className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">{selectedCount}</strong> ฉบับ
              {selectedTotalAmount > 0 && (
                <span className="ml-1 text-emerald-700 dark:text-emerald-300 font-mono font-bold">
                  (รวม {formatCurrency(selectedTotalAmount)} บาท)
                </span>
              )}
            </span>
            {selectedTotalAmount > 0 && (
              <span className="hidden lg:inline text-slate-500 font-medium truncate max-w-md">
                — {thaiBahtText(selectedTotalAmount)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Row 2: AS/400 Action buttons */}
        <div className="flex items-center gap-2 p-2 px-3">
          <Button
            size="sm"
            disabled={processing || selectedCount === 0}
            onClick={() => handleProcessClear("Y")}
            className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs px-3 shadow-xs flex items-center gap-1"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{processing ? "กำลังบันทึก..." : "บันทึกตัดเช็คขึ้นเงิน (F1 / Enter)"}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={handleDeselectAll}
            className="h-7 text-xs bg-card"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1 text-slate-600" />
            คืนค่าการเลือก (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={handleOpenPrintReport}
            className="h-7 text-xs bg-card"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-blue-600" />
            พิมพ์รายงานเช็คตัดจ่าย (F8)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchCheques}
            disabled={loading}
            className="h-7 text-xs bg-card"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรช (F12)
          </Button>



          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="h-7 text-xs ml-auto text-rose-700 hover:bg-rose-50 border-rose-200"
          >
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ── Vendor F4 Search Lookup Dialog ── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title="ค้นหารหัสเจ้าหนี้ / ผู้รับเงิน (F4 Lookups - SFLVNO)"
        items={lookupVendorItems}
        onSelect={(item) => handleSelectVendor(item.code, item.name)}
      />

      {/* ── Print Voucher Dialog ── */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
