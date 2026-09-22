"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  Truck, PackageCheck, FileText, Trash2
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

interface NonPoReceiptItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  receipt_no: number
  seq_no: number
  receipt_date: number
  receipt_date_formatted: string
  department_code: string
  tax_invoice_no: string
  tax_invoice_date?: number
  tax_invoice_date_formatted?: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  chassis_no: string
  color_code: string
  warehouse_code: string
  received_qty: number
  received_qty2: number
  unit_cost: number
  unit_cost2: number
  received_amount: number
  payment_type: string
  credit_term: number
  vat_flag: string
  vat_rate: number
  vat_amount: number
  notes: string
  created_by: string
}

interface FormLineItem {
  item_code: string
  item_name: string
  chassis_no: string
  color_code: string
  received_qty: number
  received_qty2: number
  unit_cost: number
  unit_cost2: number
  warehouse_code: string
  notes: string
}

export default function APM140Page() {
  const router = useRouter()

  // ─── STATE MANAGEMENT ───────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [loading, setLoading] = useState(false)
  const [receipts, setReceipts] = useState<NonPoReceiptItem[]>([])
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [selectedReceiptNo, setSelectedReceiptNo] = useState<number | null>(null)
  const [selectedReceiptItem, setSelectedReceiptItem] = useState<NonPoReceiptItem | null>(null)
  const [detailReceiptData, setDetailReceiptData] = useState<any>(null)

  // Filters (AS/400 Standard)
  const [filterDocCode, setFilterDocCode] = useState<string>("ALL")
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDepartment, setFilterDepartment] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // Pagination (Rule 12 Standard: 10 rows per page)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Form State (Screen 2: Create / Edit Non-PO Receipt)
  const [isEditMode, setIsEditMode] = useState(false)
  const [formDocCode, setFormDocCode] = useState("614")
  const [formReceiptNo, setFormReceiptNo] = useState<number | null>(null)
  const [formReceiptDate, setFormReceiptDate] = useState("")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formTaxInvoiceNo, setFormTaxInvoiceNo] = useState("")
  const [formTaxInvoiceDate, setFormTaxInvoiceDate] = useState("")
  const [formPaymentType, setFormPaymentType] = useState("C") // C=Credit, S=Cash
  const [formCreditTerm, setFormCreditTerm] = useState(30)
  const [formVatFlag, setFormVatFlag] = useState("Y")
  const [formVatRate, setFormVatRate] = useState(7.0)
  const [formWarehouse, setFormWarehouse] = useState("W01")

  // Form Line Items
  const [formLines, setFormLines] = useState<FormLineItem[]>([
    {
      item_code: "",
      item_name: "",
      chassis_no: "",
      color_code: "",
      received_qty: 1,
      received_qty2: 0,
      unit_cost: 0,
      unit_cost2: 0,
      warehouse_code: "W01",
      notes: "",
    }
  ])

  // Modals
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // ─── DATA FETCHING (BIKPT1 + BIKVM1 + BIKPM1) ──────────────────────
  const fetchReceipts = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterDocCode !== "ALL") params.append("doc_code", filterDocCode)
      if (filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDepartment !== "ALL") params.append("department", filterDepartment)
      if (filterStatus !== "ALL") params.append("status", filterStatus)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลจาก AS/400 iszdta.BIKPT1 ได้")
      const json = await res.json()
      if (json.success) {
        setReceipts(json.receipts || [])
        setTotalAmountSum(json.total_amount_sum || 0)
      }
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReceipts()
  }, [filterDocCode, filterCompany, filterBranch, filterDepartment, filterStatus, filterDateFrom, filterDateTo])

  // Reset page to 1 when search or filters change
  useEffect(() => {
    setPage(1)
  }, [filterSearch, filterDocCode, filterStatus])

  // Client-side Filtered Receipts & Pagination (Rule 12)
  const filteredReceipts = useMemo(() => {
    return receipts.filter(r => {
      if (!filterSearch) return true
      const q = filterSearch.toLowerCase().trim()
      return (
        String(r.receipt_no).includes(q) ||
        (r.tax_invoice_no && r.tax_invoice_no.toLowerCase().includes(q)) ||
        (r.vendor_code && r.vendor_code.toLowerCase().includes(q)) ||
        (r.vendor_name && r.vendor_name.toLowerCase().includes(q)) ||
        (r.item_code && r.item_code.toLowerCase().includes(q)) ||
        (r.item_name && r.item_name.toLowerCase().includes(q)) ||
        (r.chassis_no && r.chassis_no.toLowerCase().includes(q))
      )
    })
  }, [receipts, filterSearch])

  const totalPages = Math.ceil(filteredReceipts.length / pageSize) || 1
  const paginatedReceipts = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredReceipts.slice(start, start + pageSize)
  }, [filteredReceipts, page, pageSize])

  // ─── KEYBOARD SHORTCUTS ─────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchReceipts()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedReceiptNo])

  // ─── HANDLERS ───────────────────────────────────────────────────────
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setFormDocCode("614")
    setFormReceiptNo(null)
    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    setFormReceiptDate(`${dd}/${mm}/${yy}`)
    setFormVendorCode("")
    setFormVendorName("")
    setFormDeptCode("01")
    setFormTaxInvoiceNo("")
    setFormTaxInvoiceDate(`${dd}/${mm}/${yy}`)
    setFormPaymentType("C")
    setFormCreditTerm(30)
    setFormVatFlag("Y")
    setFormVatRate(7.0)
    setFormWarehouse("W01")
    setFormLines([
      {
        item_code: "",
        item_name: "",
        chassis_no: "",
        color_code: "",
        received_qty: 1,
        received_qty2: 0,
        unit_cost: 0,
        unit_cost2: 0,
        warehouse_code: "W01",
        notes: "",
      }
    ])
    setViewMode("detail")
  }

  const handleOpenDetail = async (receipt: NonPoReceiptItem) => {
    setSelectedReceiptNo(receipt.receipt_no)
    setSelectedReceiptItem(receipt)
    setIsEditMode(true)
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts/${receipt.receipt_no}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success) {
          setDetailReceiptData(json.receipt)
          setFormDocCode(json.receipt.doc_code)
          setFormReceiptNo(json.receipt.receipt_no)
          setFormReceiptDate(json.receipt.receipt_date_formatted)
          setFormVendorCode(json.receipt.vendor_code)
          setFormVendorName(json.receipt.vendor_name)
          setFormDeptCode(json.receipt.department_code || "01")
          setFormTaxInvoiceNo(json.receipt.tax_invoice_no !== "-" ? json.receipt.tax_invoice_no : "")
          setFormTaxInvoiceDate(json.receipt.tax_invoice_date_formatted || "")
          setFormPaymentType(json.receipt.payment_type || "C")
          setFormCreditTerm(json.receipt.credit_term || 30)
          setFormVatFlag(json.receipt.vat_flag || "Y")
          setFormVatRate(json.receipt.vat_rate || 7.0)
          setFormLines(json.receipt.items.map((it: any) => ({
            item_code: it.item_code,
            item_name: it.item_name,
            chassis_no: it.chassis_no || "",
            color_code: it.color_code || "",
            received_qty: it.received_qty,
            received_qty2: it.received_qty2 || 0,
            unit_cost: it.unit_cost,
            unit_cost2: it.unit_cost2 || 0,
            warehouse_code: it.warehouse_code || "W01",
            notes: it.notes || "",
          })))
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
      setViewMode("detail")
    }
  }

  const handleAddLine = () => {
    setFormLines(prev => [
      ...prev,
      {
        item_code: "",
        item_name: "",
        chassis_no: "",
        color_code: "",
        received_qty: 1,
        received_qty2: 0,
        unit_cost: 0,
        unit_cost2: 0,
        warehouse_code: formWarehouse,
        notes: "",
      }
    ])
  }

  const handleRemoveLine = (index: number) => {
    if (formLines.length === 1) {
      setFeedbackMsg({ type: "error", text: "ต้องมีรายการสินค้าอย่างน้อย 1 รายการ" })
      return
    }
    setFormLines(prev => prev.filter((_, idx) => idx !== index))
  }

  const handleLineChange = (index: number, field: keyof FormLineItem, val: any) => {
    setFormLines(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: val }
      return updated
    })
  }

  // Vendor Lookup Auto-fill
  const handleVendorCodeBlur = async () => {
    const code = formVendorCode.trim()
    if (!code) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/vendors/search?q=${encodeURIComponent(code)}`)
      if (res.ok) {
        const json = await res.json()
        const found = json.vendors?.find((v: any) => v.vendor_code.trim() === code)
        if (found) {
          setFormVendorName(found.vendor_name)
        } else if (json.vendors && json.vendors.length > 0) {
          setFormVendorName(json.vendors[0].vendor_name)
        } else {
          setFormVendorName(`ผู้จำหน่าย ${code}`)
        }
      }
    } catch {
      setFormVendorName(`ผู้จำหน่าย ${code}`)
    }
  }

  // Item Lookup Auto-fill
  const handleItemCodeBlur = async (index: number) => {
    const code = formLines[index]?.item_code?.trim()
    if (!code) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/items/search?q=${encodeURIComponent(code)}`)
      if (res.ok) {
        const json = await res.json()
        const found = json.items?.find((i: any) => i.item_code.trim() === code)
        if (found) {
          handleLineChange(index, "item_name", found.item_name)
          if (found.standard_cost && formLines[index].unit_cost === 0) {
            handleLineChange(index, "unit_cost", found.standard_cost)
          }
        }
      }
    } catch {
      // Keep existing name
    }
  }

  // Calculations
  const calculatedSubtotal = useMemo(() => {
    return formLines.reduce((sum, ln) => sum + (ln.received_qty * ln.unit_cost), 0)
  }, [formLines])

  const calculatedVatAmount = useMemo(() => {
    if (formVatFlag !== "Y") return 0
    return Math.round(calculatedSubtotal * (formVatRate / 100) * 100) / 100
  }, [calculatedSubtotal, formVatFlag, formVatRate])

  const calculatedTotalAmount = useMemo(() => {
    return calculatedSubtotal + calculatedVatAmount
  }, [calculatedSubtotal, calculatedVatAmount])

  // Submit Create Receipt
  const handleSaveReceipt = async () => {
    if (!formVendorCode.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสผู้ขาย/เจ้าหนี้" })
      return
    }
    if (!formReceiptDate.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุวันที่รับของ (DD/MM/YY)" })
      return
    }
    const validLines = formLines.filter(l => l.item_code.trim() !== "")
    if (validLines.length === 0) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสสินค้าอย่างน้อย 1 รายการ" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        company_code: filterCompany === "ALL" ? "99" : filterCompany,
        branch_code: filterBranch === "ALL" ? "00" : filterBranch,
        doc_code: formDocCode,
        receipt_date: formReceiptDate,
        vendor_code: formVendorCode.trim(),
        department_code: formDeptCode,
        tax_invoice_no: formTaxInvoiceNo.trim(),
        tax_invoice_date: formTaxInvoiceDate.trim(),
        payment_type: formPaymentType,
        credit_term: Number(formCreditTerm) || 0,
        warehouse_code: formWarehouse,
        vat_flag: formVatFlag,
        vat_rate: Number(formVatRate) || 7.0,
        items: validLines.map(l => ({
          item_code: l.item_code.trim(),
          item_name: l.item_name.trim(),
          chassis_no: l.chassis_no.trim(),
          color_code: l.color_code.trim(),
          received_qty: Number(l.received_qty) || 1,
          received_qty2: Number(l.received_qty2) || 0,
          unit_cost: Number(l.unit_cost) || 0,
          unit_cost2: Number(l.unit_cost2) || 0,
          warehouse_code: l.warehouse_code || formWarehouse,
          notes: l.notes.trim(),
        }))
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "เกิดข้อผิดพลาดในการบันทึกใบรับสินค้า")
      }

      setFeedbackMsg({
        type: "success",
        text: `บันทึกใบรับสินค้าไม่อ้างอิง PO เลขที่ #${json.receipt_no} เรียบร้อยแล้ว`
      })
      await fetchReceipts()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการบันทึก" })
    } finally {
      setSubmitting(false)
    }
  }

  // Cancel Receipt (AS/400 F4 Cancel R.V.)
  const handleCancelReceipt = async () => {
    if (!selectedReceiptNo) return
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts/${selectedReceiptNo}/cancel`, {
        method: "POST",
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "ไม่สามารถยกเลิกใบรับสินค้าได้")
      }
      setIsCancelModalOpen(false)
      setFeedbackMsg({ type: "success", text: json.message })
      await fetchReceipts()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  // Export Excel CSV Report (Standard APM140)
  const handleExportCsv = () => {
    const headers = [
      "สถานะ",
      "เลขที่ใบรับของ (DNOPT1)",
      "ลำดับ (SEQPT1)",
      "วันที่รับของ (DODPT1)",
      "เลขที่ใบกำกับภาษี (RNOPT1)",
      "รหัสผู้ขาย (VNOPT1)",
      "ชื่อผู้จำหน่าย/เจ้าหนี้",
      "รหัสสินค้า (PRDPT1)",
      "ชื่อสินค้า/รายละเอียด",
      "เลขตัวถัง/แชสซี (SERPT1)",
      "คลังสินค้า (TWHPT1)",
      "จำนวนรับ (QR1PT1)",
      "ราคา/หน่วย (UC1PT1)",
      "จำนวนเงิน (AC1PT1)"
    ]

    const rows = receipts.map(r => [
      r.status === "A" ? "Active" : "Inactive",
      r.receipt_no,
      r.seq_no,
      r.receipt_date_formatted,
      r.tax_invoice_no,
      r.vendor_code,
      r.vendor_name,
      r.item_code,
      r.item_name,
      r.chassis_no || "-",
      r.warehouse_code,
      r.received_qty,
      r.unit_cost,
      r.received_amount
    ])

    exportReportToExcel({
      reportCode: "APM140",
      reportTitle: "บันทึกและพิมพ์ใบรับสินค้าไม่อ้างอิงใบสั่งซื้อ (iszdta.BIKPT1)",
      params: {
        "ประเภทรับ": filterDocCode,
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
        "สถานะ": filterStatus,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${receipts.length} รายการ`,
        "ยอดเงินรับรวมทั้งสิ้น": `${formatCurrency(totalAmountSum)} บาท`,
      }
    })
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบรับสินค้าไม่อ้างอิงใบสั่งซื้อ (Subfile APM140S)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">
          
          {/* Breadcrumb & Header Title */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-500 text-sm">ระบบจัดซื้อและรับสินค้า</span>
              <span className="text-slate-400">/</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 text-base flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-rose-600" />
                APM140
              </span>
              <span className="text-slate-700 dark:text-slate-300 font-medium text-sm">
                บันทึกและพิมพ์ใบรับสินค้าไม่อ้างอิงใบสั่งซื้อ
              </span>
              <Badge variant="outline" className="text-xs bg-slate-100 dark:bg-slate-800 font-mono">
                iszdta.BIKPT1
              </Badge>
              <Badge className="bg-blue-600 text-white text-xs">
                DSPF
              </Badge>
            </div>

            {/* Quick Search */}
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="ค้นหาใบรับ, ผู้ขาย, สินค้า, แชสซี..."
                value={filterSearch}
                onChange={(e) => {
                  setFilterSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-9 bg-white dark:bg-slate-900 text-sm h-9"
              />
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-3 text-xs">
            {/* Document Code Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">ประเภทรับ:</span>
              <select
                value={filterDocCode}
                onChange={(e) => { setFilterDocCode(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="614">614 — รับอุปกรณ์/พิเศษ (Non-PO)</option>
                <option value="611">611 — รับรถยนต์ (Car)</option>
                <option value="601">601 — รับอะไหล่/ทั่วไป</option>
              </select>
            </div>

            {/* Company Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <select
                value={filterCompany}
                onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="99">99 — สำนักงานใหญ่</option>
                <option value="ALL">ทั้งหมด</option>
              </select>
            </div>

            {/* Branch Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <select
                value={filterBranch}
                onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="ALL">ทั้งหมด</option>
              </select>
            </div>

            {/* Department Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">แผนก:</span>
              <select
                value={filterDepartment}
                onChange={(e) => { setFilterDepartment(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทุกแผนก</option>
                <option value="01">01 — แผนกทั่วไป</option>
                <option value="10">10 — แผนกขาย</option>
                <option value="20">20 — แผนกบริการ</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สถานะ:</span>
              <select
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="A">A — ปกติ (Active)</option>
                <option value="I">I — ยกเลิก (Inactive)</option>
              </select>
            </div>

            {/* Date Range with AS400DatePicker */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">วันที่รับ:</span>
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

            {/* Reset Filter Button */}
            {(filterDocCode !== "ALL" || filterStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterDocCode("ALL")
                  setFilterStatus("ALL")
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

          {/* Table Header Info */}
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 px-1">
            <div className="flex items-center gap-2 font-medium">
              <span className="text-rose-600">■</span>
              <span>ตาราง AS/400: <strong className="text-slate-800 dark:text-slate-200">iszdta.BIKPT1</strong></span>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px] py-0">
                Active & Schema-Ready ({receipts.length} รายการ)
              </Badge>
            </div>
            <div>
              ยอดเงินรับรวมทั้งสิ้น: <strong className="text-slate-900 dark:text-white font-bold text-sm">{formatCurrency(totalAmountSum)}</strong> บาท
            </div>
          </div>

          {/* Main Data Table (Rule 12 Standard: Viewport Bounding & Inner Scrollbar) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
              <Table className="text-xs w-full border-collapse">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-sm border-b border-slate-200 dark:border-slate-700">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12 text-center font-bold">#</TableHead>
                    <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                    <TableHead className="w-28 font-bold">เลขที่ใบรับของ<div className="text-[10px] text-slate-400 font-normal">DNOPT1</div></TableHead>
                    <TableHead className="w-14 text-center font-bold">ลำดับ<div className="text-[10px] text-slate-400 font-normal">SEQPT1</div></TableHead>
                    <TableHead className="w-24 text-center font-bold">วันที่รับของ<div className="text-[10px] text-slate-400 font-normal">DODPT1</div></TableHead>
                    <TableHead className="w-32 font-bold">เลขที่ใบกำกับ<div className="text-[10px] text-slate-400 font-normal">RNOPT1</div></TableHead>
                    <TableHead className="w-24 font-bold">รหัสผู้ขาย<div className="text-[10px] text-slate-400 font-normal">VNOPT1</div></TableHead>
                    <TableHead className="min-w-[180px] font-bold">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                    <TableHead className="w-32 font-bold">รหัสสินค้า<div className="text-[10px] text-slate-400 font-normal">PRDPT1</div></TableHead>
                    <TableHead className="min-w-[160px] font-bold">ชื่อสินค้า/รายละเอียด</TableHead>
                    <TableHead className="w-36 font-bold">เลขตัวถัง/แชสซี<div className="text-[10px] text-slate-400 font-normal">SERPT1</div></TableHead>
                    <TableHead className="w-16 text-center font-bold">คลัง<div className="text-[10px] text-slate-400 font-normal">TWHPT1</div></TableHead>
                    <TableHead className="w-16 text-right font-bold text-emerald-600 dark:text-emerald-400">จำนวนรับ<div className="text-[10px] text-slate-400 font-normal">QR1PT1</div></TableHead>
                    <TableHead className="w-24 text-right font-bold">ราคา/หน่วย<div className="text-[10px] text-slate-400 font-normal">UC1PT1</div></TableHead>
                    <TableHead className="w-28 text-right font-bold">ยอดเงินรับ (บาท)<div className="text-[10px] text-slate-400 font-normal">AC1PT1</div></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={15} className="text-center py-16 text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                          <span>กำลังดึงข้อมูลใบรับสินค้าไม่อ้างอิง PO จาก AS/400 (iszdta.BIKPT1)...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedReceipts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={15} className="text-center py-12 text-slate-400">
                        ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่ระบุ
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedReceipts.map((item, idx) => {
                      const isSelected = selectedReceiptNo === item.receipt_no && selectedReceiptItem?.seq_no === item.seq_no
                      return (
                        <TableRow
                          key={`pt1-${item.receipt_no}-${item.seq_no}`}
                          onClick={() => {
                            setSelectedReceiptNo(item.receipt_no)
                            setSelectedReceiptItem(item)
                          }}
                          onDoubleClick={() => handleOpenDetail(item)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-blue-50 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          {/* Row Number */}
                          <TableCell className="text-center text-slate-400 font-mono py-2">
                            {isSelected ? <span className="text-blue-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                          </TableCell>

                          {/* Status */}
                          <TableCell className="text-center py-2">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-bold px-1.5 py-0 ${
                                item.status === "A"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40"
                                  : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40"
                              }`}
                            >
                              {item.status === "A" ? "A" : "I"}
                            </Badge>
                          </TableCell>

                          {/* Receipt Voucher No */}
                          <TableCell className="font-mono font-bold text-blue-600 dark:text-blue-400 py-2">
                            {item.receipt_no}
                          </TableCell>

                          {/* Seq No */}
                          <TableCell className="text-center font-mono py-2 text-slate-500">
                            {item.seq_no}
                          </TableCell>

                          {/* Receipt Date */}
                          <TableCell className="text-center font-mono py-2">
                            {item.receipt_date_formatted || "-"}
                          </TableCell>

                          {/* Tax Invoice No */}
                          <TableCell className="font-mono text-slate-700 dark:text-slate-300 py-2 truncate max-w-[140px]">
                            {item.tax_invoice_no}
                          </TableCell>

                          {/* Vendor Code */}
                          <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2">
                            {item.vendor_code}
                          </TableCell>

                          {/* Vendor Name */}
                          <TableCell className="py-2 text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                            {item.vendor_name}
                          </TableCell>

                          {/* Item Code */}
                          <TableCell className="font-mono font-semibold text-slate-800 dark:text-slate-200 py-2">
                            {item.item_code}
                          </TableCell>

                          {/* Item Name */}
                          <TableCell className="py-2 text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                            {item.item_name}
                          </TableCell>

                          {/* Chassis / Serial No */}
                          <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2 text-[11px] truncate max-w-[140px]">
                            {item.chassis_no || "-"}
                          </TableCell>

                          {/* Warehouse */}
                          <TableCell className="text-center font-mono py-2">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                              {item.warehouse_code || "W01"}
                            </span>
                          </TableCell>

                          {/* Qty Received */}
                          <TableCell className="text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 py-2">
                            {item.received_qty.toLocaleString()}
                          </TableCell>

                          {/* Unit Cost */}
                          <TableCell className="text-right font-mono py-2">
                            {formatCurrency(item.unit_cost)}
                          </TableCell>

                          {/* Received Amount */}
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white py-2">
                            {formatCurrency(item.received_amount)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls (Rule 12 Standard: 10 rows per page, completely visible above sticky footer) */}
            <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
              <div>
                แสดง {filteredReceipts.length > 0 ? (page - 1) * pageSize + 1 : 0} ถึง {Math.min(page * pageSize, filteredReceipts.length)} จากทั้งหมด {filteredReceipts.length} รายการ (หน้าละ {pageSize} แถว)
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ก่อนหน้า
                </Button>
                <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                >
                  ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ (Non-PO Goods Receipt)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-4">
          
          {/* Top Bar with Return Action */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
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
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {isEditMode ? `ใบรับสินค้าไม่อ้างอิง PO #${formReceiptNo}` : "บันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ (Non-PO Goods Receipt)"}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono">
                  DSPF: APM140S / DB: BIKPT1
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && selectedReceiptItem?.status === "A" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-8 text-xs text-rose-600 border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1.5"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  ยกเลิกใบรับสินค้านี้ (F4)
                </Button>
              )}
              {isEditMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์เอกสาร (PDF)
                </Button>
              )}
            </div>
          </div>

          {/* Form Header Box */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-4 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
              <FileText className="h-4 w-4 text-rose-600" />
              ข้อมูลส่วนหัวใบรับสินค้า (Receipt Voucher Header — SCRN04)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Document Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ประเภทรับ:</label>
                <select
                  disabled={isEditMode}
                  value={formDocCode}
                  onChange={(e) => setFormDocCode(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 disabled:bg-slate-100 dark:disabled:bg-slate-800"
                >
                  <option value="614">614 — รับอุปกรณ์/พิเศษ (Non-PO)</option>
                  <option value="611">611 — รับรถยนต์ (Car)</option>
                  <option value="601">601 — รับอะไหล่/ทั่วไป</option>
                </select>
              </div>

              {/* Receipt Date with AS400DatePicker */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่รับของ (DD/MM/YY):</label>
                <AS400DatePicker
                  disabled={isEditMode}
                  value={formReceiptDate}
                  onChange={setFormReceiptDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Receipt No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบรับของ (DNOPT1):</label>
                <Input
                  disabled
                  value={formReceiptNo ? String(formReceiptNo) : "(ระบบออกให้อัตโนมัติ)"}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Department */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">แผนก:</label>
                <select
                  disabled={isEditMode}
                  value={formDeptCode}
                  onChange={(e) => setFormDeptCode(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="01">01 — แผนกทั่วไป</option>
                  <option value="10">10 — แผนกขาย</option>
                  <option value="20">20 — แผนกบริการ</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Vendor Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสผู้ขาย/เจ้าหนี้ (5 หลัก):</label>
                <Input
                  disabled={isEditMode}
                  maxLength={5}
                  value={formVendorCode}
                  onChange={(e) => setFormVendorCode(e.target.value)}
                  onBlur={handleVendorCodeBlur}
                  placeholder="เช่น 70125"
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Vendor Name */}
              <div className="md:col-span-2">
                <label className="text-slate-500 font-medium block mb-1">ชื่อผู้จำหน่าย/เจ้าหนี้:</label>
                <Input
                  disabled
                  value={formVendorName}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60"
                />
              </div>

              {/* Warehouse */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">คลังรับสินค้า:</label>
                <Input
                  disabled={isEditMode}
                  value={formWarehouse}
                  onChange={(e) => setFormWarehouse(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Tax Invoice No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่ใบกำกับภาษี (RNOPT1):</label>
                <Input
                  disabled={isEditMode}
                  maxLength={15}
                  value={formTaxInvoiceNo}
                  onChange={(e) => setFormTaxInvoiceNo(e.target.value)}
                  placeholder="เช่น IV690106002"
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Tax Invoice Date with AS400DatePicker */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่ใบกำกับภาษี:</label>
                <AS400DatePicker
                  disabled={isEditMode}
                  value={formTaxInvoiceDate}
                  onChange={setFormTaxInvoiceDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Payment Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ประเภทการชำระ:</label>
                <select
                  disabled={isEditMode}
                  value={formPaymentType}
                  onChange={(e) => setFormPaymentType(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="C">C — เงินเชื่อ (Credit Payment)</option>
                  <option value="S">S — เงินสด (Cash Payment)</option>
                </select>
              </div>

              {/* Credit Term */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เครดิตเทอม (วัน):</label>
                <Input
                  type="number"
                  disabled={isEditMode}
                  value={formCreditTerm}
                  onChange={(e) => setFormCreditTerm(Number(e.target.value) || 0)}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* VAT Flag */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ภาษีมูลค่าเพิ่ม (V.A.T.):</label>
                <select
                  disabled={isEditMode}
                  value={formVatFlag}
                  onChange={(e) => setFormVatFlag(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="Y">Y — มีภาษีมูลค่าเพิ่ม</option>
                  <option value="N">N — ไม่มีภาษี (Non-VAT)</option>
                </select>
              </div>

              {/* VAT Rate */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">อัตราภาษี (%):</label>
                <Input
                  type="number"
                  disabled={isEditMode || formVatFlag !== "Y"}
                  value={formVatRate}
                  onChange={(e) => setFormVatRate(Number(e.target.value) || 0)}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Line Items Table Box */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <PackageCheck className="h-4 w-4 text-emerald-600" />
                รายการสินค้าในใบรับ (Line Items — SCRDA1)
              </div>
              {!isEditMode && (
                <Button
                  size="sm"
                  onClick={handleAddLine}
                  className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
                >
                  <Plus className="h-3 w-3" />
                  เพิ่มแถวรายการ
                </Button>
              )}
            </div>

            <div className="overflow-x-auto">
              <Table className="text-xs w-full">
                <TableHeader className="bg-slate-100 dark:bg-slate-800">
                  <TableRow>
                    <TableHead className="w-10 text-center font-bold">#</TableHead>
                    <TableHead className="w-40 font-bold">รหัสสินค้า (PRDPT1)</TableHead>
                    <TableHead className="min-w-[180px] font-bold">ชื่อสินค้า/คำอธิบาย</TableHead>
                    {formDocCode === "611" && (
                      <>
                        <TableHead className="w-36 font-bold">เลขตัวถัง (SERPT1)</TableHead>
                        <TableHead className="w-20 font-bold">รหัสสี (COLPT1)</TableHead>
                      </>
                    )}
                    <TableHead className="w-24 text-right font-bold">จำนวนรับ (QR1PT1)</TableHead>
                    <TableHead className="w-28 text-right font-bold">ราคา/หน่วย (UC1PT1)</TableHead>
                    <TableHead className="w-32 text-right font-bold">จำนวนเงิน (AC1PT1)</TableHead>
                    <TableHead className="w-28 font-bold">หมายเหตุ</TableHead>
                    {!isEditMode && <TableHead className="w-12 text-center"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {formLines.map((line, idx) => {
                    const lineAmount = line.received_qty * line.unit_cost
                    return (
                      <TableRow key={`line-${idx}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <TableCell className="text-center font-mono py-2 text-slate-400">
                          {idx + 1}
                        </TableCell>

                        {/* Item Code */}
                        <TableCell className="py-1.5">
                          {isEditMode ? (
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{line.item_code}</span>
                          ) : (
                            <Input
                              maxLength={20}
                              value={line.item_code}
                              onChange={(e) => handleLineChange(idx, "item_code", e.target.value)}
                              onBlur={() => handleItemCodeBlur(idx)}
                              placeholder="รหัสสินค้า"
                              className="h-8 text-xs font-mono"
                            />
                          )}
                        </TableCell>

                        {/* Item Name */}
                        <TableCell className="py-1.5">
                          {isEditMode ? (
                            <span>{line.item_name}</span>
                          ) : (
                            <Input
                              value={line.item_name}
                              onChange={(e) => handleLineChange(idx, "item_name", e.target.value)}
                              placeholder="รายละเอียดสินค้า"
                              className="h-8 text-xs"
                            />
                          )}
                        </TableCell>

                        {/* Car Fields (Chassis & Color) */}
                        {formDocCode === "611" && (
                          <>
                            <TableCell className="py-1.5">
                              {isEditMode ? (
                                <span className="font-mono text-[11px]">{line.chassis_no || "-"}</span>
                              ) : (
                                <Input
                                  maxLength={20}
                                  value={line.chassis_no}
                                  onChange={(e) => handleLineChange(idx, "chassis_no", e.target.value)}
                                  placeholder="เลขตัวถัง"
                                  className="h-8 text-xs font-mono"
                                />
                              )}
                            </TableCell>
                            <TableCell className="py-1.5">
                              {isEditMode ? (
                                <span className="font-mono text-[11px]">{line.color_code || "-"}</span>
                              ) : (
                                <Input
                                  maxLength={4}
                                  value={line.color_code}
                                  onChange={(e) => handleLineChange(idx, "color_code", e.target.value)}
                                  placeholder="รหัสสี"
                                  className="h-8 text-xs font-mono"
                                />
                              )}
                            </TableCell>
                          </>
                        )}

                        {/* Qty Received */}
                        <TableCell className="py-1.5 text-right">
                          {isEditMode ? (
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {line.received_qty.toLocaleString()}
                            </span>
                          ) : (
                            <Input
                              type="number"
                              min={1}
                              value={line.received_qty}
                              onChange={(e) => handleLineChange(idx, "received_qty", Number(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-8 text-xs font-mono text-right"
                            />
                          )}
                        </TableCell>

                        {/* Unit Cost */}
                        <TableCell className="py-1.5 text-right">
                          {isEditMode ? (
                            <span className="font-mono">{formatCurrency(line.unit_cost)}</span>
                          ) : (
                            <Input
                              type="number"
                              step="0.01"
                              min={0}
                              value={line.unit_cost}
                              onChange={(e) => handleLineChange(idx, "unit_cost", Number(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-8 text-xs font-mono text-right"
                            />
                          )}
                        </TableCell>

                        {/* Line Amount */}
                        <TableCell className="py-1.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {formatCurrency(lineAmount)}
                        </TableCell>

                        {/* Notes */}
                        <TableCell className="py-1.5">
                          {isEditMode ? (
                            <span className="text-slate-500 text-[11px]">{line.notes || "-"}</span>
                          ) : (
                            <Input
                              maxLength={25}
                              value={line.notes}
                              onChange={(e) => handleLineChange(idx, "notes", e.target.value)}
                              placeholder="หมายเหตุ"
                              className="h-8 text-xs"
                            />
                          )}
                        </TableCell>

                        {/* Delete Row Button */}
                        {!isEditMode && (
                          <TableCell className="py-1.5 text-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveLine(idx)}
                              className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Totals Summary Footer */}
            <div className="p-4 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-xs">
              <div className="text-slate-600 dark:text-slate-400">
                <span>จำนวนรวม <strong>{formLines.length}</strong> รายการ</span>
                <span className="mx-2">•</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  ( {thaiBahtText(calculatedTotalAmount)} )
                </span>
              </div>

              <div className="space-y-1 text-right min-w-[280px]">
                <div className="flex justify-between text-slate-500">
                  <span>ยอดรวมก่อนภาษี:</span>
                  <span className="font-mono font-semibold">{formatCurrency(calculatedSubtotal)} บาท</span>
                </div>
                {formVatFlag === "Y" && (
                  <div className="flex justify-between text-slate-500">
                    <span>ภาษีมูลค่าเพิ่ม ({formVatRate}%):</span>
                    <span className="font-mono font-semibold">{formatCurrency(calculatedVatAmount)} บาท</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-900 dark:text-white font-bold text-sm border-t pt-1">
                  <span>ยอดเงินรับสุทธิทั้งสิ้น:</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400">{formatCurrency(calculatedTotalAmount)} บาท</span>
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
              แสดง <strong>{receipts.length}</strong> รายการ จาก AS/400 (iszdta.BIKPT1)
            </span>
          ) : (
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {isEditMode ? `โหมดดูใบรับสินค้า #${formReceiptNo}` : "โหมดบันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ"}
            </span>
          )}
        </div>

        {/* Center: Action Buttons */}
        <div className="flex items-center gap-2">
          {viewMode === "list" ? (
            <>
              {/* + รับสินค้าไม่อ้างอิง PO (F1) */}
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                + เพิ่มรายการ (F1)
              </Button>

              {/* แก้ไข/ดูรายละเอียด (F5) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedReceiptItem}
                onClick={() => selectedReceiptItem && handleOpenDetail(selectedReceiptItem)}
                className="h-8 text-xs gap-1.5"
              >
                <Eye className="h-3.5 w-3.5 text-slate-600" />
                แก้ไข/ดูรายละเอียด (F5)
              </Button>

              {/* พิมพ์เอกสาร (PDF) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedReceiptItem}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์เอกสาร (PDF)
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
                onClick={fetchReceipts}
                className="h-8 text-xs gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                รีเฟรช (F5)
              </Button>
            </>
          ) : (
            <>
              {!isEditMode ? (
                <Button
                  size="sm"
                  disabled={submitting}
                  onClick={handleSaveReceipt}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกใบรับสินค้า (F10 / Enter)"}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์เอกสาร (F2)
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

        {/* Far Right: ออก (F3) */}
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (viewMode === "detail") {
                setViewMode("list")
              } else {
                router.push("/purchasing")
              }
            }}
            className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบรับสินค้าไม่อ้างอิง PO (Print Voucher APM140P)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-indigo-600" />
              พิมพ์ใบรับสินค้าไม่อ้างอิงใบสั่งซื้อ — Receipt Voucher (APM140P)
            </DialogTitle>
          </DialogHeader>

          {/* Printable Layout */}
          <div className="p-6 bg-white dark:bg-slate-900 border rounded-lg shadow-sm text-xs font-sans space-y-4 print:p-0 print:border-none">
            {/* Document Header */}
            <div className="border-b pb-3 flex justify-between items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  บริษัท โตโยต้า บิ๊ก จำกัด / บริษัท อีซูซุอันดามันเซลส์ จำกัด
                </h2>
                <p className="text-slate-500 text-[11px]">
                  99 หมู่ 1 ถ.เพชรเกษม ต.เขารูปช้าง อ.เมือง จ.สงขลา 90000
                </p>
                <p className="text-slate-500 text-[11px]">เลขประจำตัวผู้เสียภาษี: 0905536000123</p>
              </div>
              <div className="text-right">
                <Badge className="bg-slate-800 text-white font-mono text-sm px-3 py-1">
                  ใบรับสินค้า (RECEIPT VOUCHER)
                </Badge>
                <div className="mt-1 font-mono text-xs text-slate-600">
                  ประเภท: <strong>{selectedReceiptItem?.doc_code || formDocCode}</strong> (Non-PO)
                </div>
              </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/50 p-3 rounded border text-xs">
              <div className="space-y-1">
                <div>
                  <span className="text-slate-500">เลขที่ใบรับของ:</span>{" "}
                  <strong className="font-mono text-blue-600 text-sm">{selectedReceiptItem?.receipt_no || formReceiptNo}</strong>
                </div>
                <div>
                  <span className="text-slate-500">วันที่รับของ:</span>{" "}
                  <strong className="font-mono">{selectedReceiptItem?.receipt_date_formatted || formReceiptDate}</strong>
                </div>
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย:</span>{" "}
                  <strong>{selectedReceiptItem?.vendor_code || formVendorCode}</strong> — {selectedReceiptItem?.vendor_name || formVendorName}
                </div>
              </div>

              <div className="space-y-1 text-right md:text-left">
                <div>
                  <span className="text-slate-500">เลขที่ใบกำกับภาษี:</span>{" "}
                  <strong className="font-mono">{selectedReceiptItem?.tax_invoice_no || formTaxInvoiceNo || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">วันที่ใบกำกับภาษี:</span>{" "}
                  <strong className="font-mono">{selectedReceiptItem?.tax_invoice_date_formatted || formTaxInvoiceDate || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">คลังรับสินค้า:</span>{" "}
                  <strong className="font-mono">{selectedReceiptItem?.warehouse_code || formWarehouse}</strong>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <Table className="text-xs border">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-32">รหัสสินค้า</TableHead>
                  <TableHead>รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-32">เลขตัวถัง / แชสซี</TableHead>
                  <TableHead className="w-16 text-right">จำนวน</TableHead>
                  <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                  <TableHead className="w-28 text-right">จำนวนเงิน (บาท)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {viewMode === "detail" ? (
                  formLines.map((line, idx) => (
                    <TableRow key={`prn-${idx}`}>
                      <TableCell className="text-center font-mono py-1.5">{idx + 1}</TableCell>
                      <TableCell className="font-mono font-bold py-1.5">{line.item_code}</TableCell>
                      <TableCell className="py-1.5">{line.item_name || line.item_code}</TableCell>
                      <TableCell className="font-mono text-[11px] py-1.5">{line.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{line.received_qty}</TableCell>
                      <TableCell className="text-right font-mono py-1.5">{formatCurrency(line.unit_cost)}</TableCell>
                      <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(line.received_qty * line.unit_cost)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell className="text-center font-mono py-1.5">1</TableCell>
                    <TableCell className="font-mono font-bold py-1.5">{selectedReceiptItem?.item_code}</TableCell>
                    <TableCell className="py-1.5">{selectedReceiptItem?.item_name}</TableCell>
                    <TableCell className="font-mono text-[11px] py-1.5">{selectedReceiptItem?.chassis_no || "-"}</TableCell>
                    <TableCell className="text-right font-mono py-1.5">{selectedReceiptItem?.received_qty}</TableCell>
                    <TableCell className="text-right font-mono py-1.5">{formatCurrency(selectedReceiptItem?.unit_cost || 0)}</TableCell>
                    <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(selectedReceiptItem?.received_amount || 0)}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>

            {/* Total & Signatures */}
            <div className="flex justify-between items-start pt-2">
              <div className="text-xs text-slate-500">
                ผู้รับของ: {selectedReceiptItem?.created_by || "ADMIN"}
              </div>
              <div className="text-right space-y-1 font-mono text-xs">
                <div>ยอดรวมทั้งสิ้น: <strong>{formatCurrency(selectedReceiptItem?.received_amount || calculatedTotalAmount)} บาท</strong></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
              <div className="border-t pt-2">
                <p>ลงชื่อ ..............................................................</p>
                <p className="text-slate-500 mt-1">ผู้ตรวจรับสินค้า</p>
              </div>
              <div className="border-t pt-2">
                <p>ลงชื่อ ..............................................................</p>
                <p className="text-slate-500 mt-1">ผู้ส่งสินค้า / ผู้จำหน่าย</p>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
            <span className="text-xs text-slate-500">กด Ctrl+P เพื่อพิมพ์ออกเครื่องพิมพ์</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button size="sm" onClick={() => window.print()} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: ยืนยันยกเลิกใบรับสินค้า (Cancel Confirmation)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              ยืนยันการยกเลิกใบรับสินค้า #{selectedReceiptNo}
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบรับสินค้านี้? เมื่อยกเลิกแล้ว:
            <br />• สถานะเอกสารจะเปลี่ยนเป็น <strong>&apos;I&apos; (Inactive)</strong> ใน AS/400 (iszdta.BIKPT1)
          </p>

          <DialogFooter className="gap-2 pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsCancelModalOpen(false)}>
              ย้อนกลับ
            </Button>
            <Button
              size="sm"
              disabled={submitting}
              onClick={handleCancelReceipt}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบรับสินค้า"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
