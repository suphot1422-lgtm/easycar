"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  XCircle,
  Printer,
  AlertTriangle,
  Eye,
  Plus,
  Download,
  FileSpreadsheet,
  FileText,
  Trash2,
  Building2,
  GitBranch,
  Layers,
  Calendar,
  ShieldAlert,
  ShieldCheck,
  Tag,
  ArrowRight,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  Clock,
  Warehouse,
  Percent,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// ── Types ─────────────────────────────────────────────────────────────

interface DebitCreditNoteItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  process_date: number
  process_date_formatted: string
  vendor_code: string
  vendor_name: string
  department_code: string
  note_type: string // 'C' = Credit Note, 'D' = Debit Note
  note_type_label: string
  amount: number
  vat_rate: number
  vat_amount: number
  net_amount: number
  ref_doc_no: string
  ref_doc_date?: number
  ref_doc_date_formatted?: string
  narrative: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

interface ReferenceReceiptItem {
  receipt_no: number
  seq_no: number
  doc_code: string
  receipt_date: string
  po_no?: number
  product_code: string
  product_name: string
  chassis_no?: string
  engine_no?: string
  color_code?: string
  qty: number
  unit_cost: number
  total_amount: number
  selected?: boolean
}

type WizardStep = "SCRN00" | "SCRN01" | "SCRN02" | "SCRN03" | "SCRN04" | "SCRN08"

export default function APM150Page() {
  const router = useRouter()

  // ── Mode: "WIZARD" (AS/400 Guided Workflow) vs "ARCHIVE" (Historical Notes) ──
  const [activeTab, setActiveTab] = useState<"WIZARD" | "ARCHIVE">("WIZARD")
  const [currentStep, setCurrentStep] = useState<WizardStep>("SCRN00")

  // ── Organization Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "88", name: "บ.อีซูซุอันดามันเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่", company_code: "99", branch_code: "00" },
    { code: "01", name: "สาขา 1 (เมืองระยอง)", company_code: "99", branch_code: "01" },
    { code: "02", name: "สาขา 2 (บ้านฉาง)", company_code: "99", branch_code: "02" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "01", name: "แผนกจัดซื้อ / คลังพัสดุ" },
    { code: "11", name: "แผนกรถยนต์ใหม่ (GDI)" },
    { code: "10", name: "แผนกขายรถยนต์" },
    { code: "19", name: "แผนกบริการและอะไหล่" },
  ])

  // ── STEP 1: SCRN00 (Period G/L & Company / Branch) ──
  const [period, setPeriod] = useState<string>("09/26") // MM/YY
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("00")

  // ── STEP 2: SCRN01 (Process Date) ──
  const [processDate, setProcessDate] = useState<string>("22/09/26") // DD/MM/YY

  // ── STEP 3: SCRN02 (Document Header & Details) ──
  const [docType, setDocType] = useState<"23" | "25">("23") // 23 = Debit Note (ลดหนี้), 25 = Credit Note (เพิ่มหนี้)
  const [actionType, setActionType] = useState<"1" | "3" | "4">("1") // 1=Adj.Cost, 3=Goods Return, 4=Cancel R.V.
  const [docNoInput, setDocNoInput] = useState<string>("") // If empty, auto-generated
  const [vendorCode, setVendorCode] = useState<string>("74194")
  const [vendorName, setVendorName] = useState<string>("พัฒน์ยศ อินเตอร์เทรด บจก.")
  const [deptCode, setDeptCode] = useState<string>("01")
  const [warehouseCode, setWarehouseCode] = useState<string>("GD1")
  const [taxInvoiceNo, setTaxInvoiceNo] = useState<string>("")
  const [taxInvoiceDate, setTaxInvoiceDate] = useState<string>("22/09/26")
  const [taxInvoiceAmount, setTaxInvoiceAmount] = useState<number>(0)
  const [vatStatus, setVatStatus] = useState<"Y" | "N">("Y")
  const [vatRate, setVatRate] = useState<number>(7.0)
  const [vatAmount, setVatAmount] = useState<number>(0)
  const [reasonCode, setReasonCode] = useState<string>("01")
  const [narrative, setNarrative] = useState<string>("")

  // ── STEP 4: SCRN03 & SCRDA1 (Select Original R.V. Items) ──
  const [refReceipts, setRefReceipts] = useState<ReferenceReceiptItem[]>([])
  const [loadingRefReceipts, setLoadingRefReceipts] = useState<boolean>(false)
  const [selectedReceiptItem, setSelectedReceiptItem] = useState<ReferenceReceiptItem | null>(null)

  // ── STEP 5: SCRN04 & SCRN05 (Adjustment Details) ──
  const [adjQty, setAdjQty] = useState<number>(1)
  const [adjUnitCost, setAdjUnitCost] = useState<number>(0)
  const [adjAmount, setAdjAmount] = useState<number>(0)
  const [adjProductCode, setAdjProductCode] = useState<string>("CP105001")
  const [adjProductName, setAdjProductName] = useState<string>("ค่าพ่นกันสนิมใต้ท้องรถ")
  const [adjChassisNo, setAdjChassisNo] = useState<string>("")
  const [adjEngineNo, setAdjEngineNo] = useState<string>("")
  const [adjColorCode, setAdjColorCode] = useState<string>("")

  // ── STEP 6: SCRN08 & SCRN09 (Totals & Final Confirmation) ──
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [savedDocNo, setSavedDocNo] = useState<number | null>(null)

  // ── ARCHIVE TAB STATE ──
  const [notes, setNotes] = useState<DebitCreditNoteItem[]>([])
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false)
  const [filterNoteType, setFilterNoteType] = useState<string>("ALL")
  const [filterDocCode, setFilterDocCode] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterSearch, setFilterSearch] = useState<string>("")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [page, setPage] = useState<number>(1)
  const pageSize = 10
  const [totalCount, setTotalCount] = useState<number>(0)
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [selectedNote, setSelectedNote] = useState<DebitCreditNoteItem | null>(null)

  // ── MODALS: LOOKUPS & PRINT PREVIEW ──
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState<boolean>(false)
  const [isBranchModalOpen, setIsBranchModalOpen] = useState<boolean>(false)
  const [isDeptModalOpen, setIsDeptModalOpen] = useState<boolean>(false)
  const [isVendorModalOpen, setIsVendorModalOpen] = useState<boolean>(false)
  const [isReprintModalOpen, setIsReprintModalOpen] = useState<boolean>(false)
  const [reprintDocNo, setReprintDocNo] = useState<string>("")
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false)
  const [activeNoteToPrint, setActiveNoteToPrint] = useState<DebitCreditNoteItem | null>(null)

  // Vendor Lookup Search
  const [vendorSearchQuery, setVendorSearchQuery] = useState<string>("")
  const [vendorSearchResults, setVendorSearchResults] = useState<LookupOption[]>([])
  const [loadingVendors, setLoadingVendors] = useState<boolean>(false)

  // Helper date
  const getToday2Digit = () => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear() % 100).padStart(2, "0")
    return `${dd}/${mm}/${yy}`
  }

  // ── Load Initial Master Lookups ──
  const fetchMasterLookups = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
      if (res.ok) {
        const data = await res.json()
        if (data.companies?.length) setCompanies(data.companies)
        if (data.branches?.length) setBranches(data.branches)
        if (data.departments?.length) setDepartments(data.departments)
      }
    } catch (err) {
      console.warn("Using default BIKCDE lookups:", err)
    }
  }

  useEffect(() => {
    fetchMasterLookups()
    const today = getToday2Digit()
    setProcessDate(today)
    setTaxInvoiceDate(today)
  }, [])

  // ── Vendor Lookup Search ──
  const searchVendors = useCallback(async (query: string) => {
    setLoadingVendors(true)
    try {
      const q = new URLSearchParams()
      if (query.trim()) q.set("search", query.trim())
      q.set("limit", "50")
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = (data || []).map((v: any) => ({
          code: v.vendor_code,
          name: v.vendor_name_th || v.vendor_name_en || "",
        }))
        setVendorSearchResults(items)
      }
    } catch (err) {
      console.error("Error searching vendors:", err)
    } finally {
      setLoadingVendors(false)
    }
  }, [])

  useEffect(() => {
    if (isVendorModalOpen) {
      searchVendors(vendorSearchQuery)
    }
  }, [isVendorModalOpen, vendorSearchQuery, searchVendors])

  // Company and Branch Display
  const companyDisplay = useMemo(() => {
    const found = companies.find((c) => c.code.trim() === companyCode.trim())
    return found ? `${found.code} — ${found.name}` : `${companyCode} — บ.ระยองอีซูซุเซลส์ จก.`
  }, [companies, companyCode])

  const branchDisplay = useMemo(() => {
    const found = branches.find(
      (b) =>
        (b.branch_code && b.branch_code.trim() === branchCode.trim()) ||
        b.code?.endsWith(branchCode.trim())
    )
    return found ? `${branchCode} — ${found.name}` : `${branchCode} — สำนักงานใหญ่`
  }, [branches, branchCode])

  const deptDisplay = useMemo(() => {
    const found = departments.find((d) => d.code.trim() === deptCode.trim())
    return found ? `${deptCode} — ${found.name}` : `${deptCode} — แผนกจัดซื้อ / คลังพัสดุ`
  }, [departments, deptCode])

  // Auto calculate VAT Amount
  const handleAmountChange = (amt: number) => {
    setTaxInvoiceAmount(amt)
    setAdjAmount(amt)
    if (vatStatus === "Y") {
      const v = Math.round(amt * (vatRate / 100) * 100) / 100
      setVatAmount(v)
    } else {
      setVatAmount(0)
    }
  }

  // ── Fetch Reference Receipts for SCRDA1 / SFL ──
  const fetchReferenceReceipts = useCallback(async () => {
    setLoadingRefReceipts(true)
    try {
      const q = new URLSearchParams()
      q.set("company_code", companyCode)
      q.set("branch_code", branchCode)
      if (vendorCode) q.set("search", vendorCode)
      q.set("limit", "50")

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items: ReferenceReceiptItem[] = (data.receipts || []).map((r: any) => ({
          receipt_no: r.receipt_no || r.doc_no,
          seq_no: r.seq_no || 1,
          doc_code: r.doc_code || "610",
          receipt_date: r.receipt_date_formatted || r.date_formatted || "-",
          po_no: r.po_no,
          product_code: r.product_code || "CP105001",
          product_name: r.product_name || "ค่าพ่นกันสนิม/สินค้าทั่วไป",
          chassis_no: r.chassis_no || "-",
          engine_no: r.engine_no || "-",
          color_code: r.color_code || "-",
          qty: r.received_qty || 1,
          unit_cost: r.unit_cost || 0,
          total_amount: r.total_amount || r.unit_cost || 0,
        }))
        setRefReceipts(items)
        if (items.length > 0) {
          setSelectedReceiptItem(items[0])
          setAdjProductCode(items[0].product_code)
          setAdjProductName(items[0].product_name)
          setAdjChassisNo(items[0].chassis_no || "")
          setAdjEngineNo(items[0].engine_no || "")
          setAdjColorCode(items[0].color_code || "")
          setAdjUnitCost(items[0].unit_cost)
          setAdjQty(items[0].qty)
          if (taxInvoiceAmount === 0) {
            handleAmountChange(items[0].total_amount)
          }
        }
      }
    } catch (err) {
      console.error("Error fetching reference receipts:", err)
    } finally {
      setLoadingRefReceipts(false)
    }
  }, [companyCode, branchCode, vendorCode, taxInvoiceAmount])

  // ── Fetch Archive Notes (BIKRT1) ──
  const fetchNotes = useCallback(async () => {
    setArchiveLoading(true)
    try {
      const q = new URLSearchParams()
      if (filterNoteType !== "ALL") q.set("note_type", filterNoteType)
      if (filterDocCode !== "ALL") q.set("doc_code", filterDocCode)
      if (filterStatus !== "ALL") q.set("status", filterStatus)
      if (filterDateFrom) q.set("date_from", filterDateFrom)
      if (filterDateTo) q.set("date_to", filterDateTo)
      if (filterSearch.trim()) q.set("search", filterSearch.trim())
      q.set("company_code", companyCode)
      q.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setNotes(data.notes || [])
        setTotalCount(data.total_count || 0)
        setTotalAmountSum(data.total_amount_sum || 0)
      }
    } catch (err) {
      console.error("Error loading notes:", err)
    } finally {
      setArchiveLoading(false)
    }
  }, [filterNoteType, filterDocCode, filterStatus, filterDateFrom, filterDateTo, filterSearch, companyCode])

  useEffect(() => {
    if (activeTab === "ARCHIVE") {
      fetchNotes()
    }
  }, [activeTab, fetchNotes])

  // Filtered and Paginated Archive Rows
  const paginatedNotes = useMemo(() => {
    const sorted = [...notes].sort((a, b) => {
      const cmp = as400SortCompare(String(b.doc_no), String(a.doc_no))
      if (cmp !== 0) return cmp
      return a.seq_no - b.seq_no
    })
    const start = (page - 1) * pageSize
    return sorted.slice(start, start + pageSize)
  }, [notes, page, pageSize])

  const totalPages = Math.ceil(notes.length / pageSize) || 1

  // ── Wizard Navigation ──

  const handleNextStep = () => {
    if (currentStep === "SCRN00") {
      if (!period || period.length < 4) {
        alert("กรุณาระบุงวดบัญชี G/L ให้ถูกต้อง (รูปแบบ MM/YY เช่น 09/26)")
        return
      }
      setCurrentStep("SCRN01")
    } else if (currentStep === "SCRN01") {
      if (!processDate) {
        alert("กรุณาระบุวันที่ทำรายการ (Process Date)")
        return
      }
      setCurrentStep("SCRN02")
    } else if (currentStep === "SCRN02") {
      if (!vendorCode) {
        alert("กรุณาระบุรหัสผู้จำหน่าย")
        return
      }
      if (taxInvoiceAmount <= 0) {
        alert("กรุณาระบุจำนวนเงินตามใบกำกับภาษี (Amount)")
        return
      }
      // Load reference receipts for SCRN03 / SCRDA1
      fetchReferenceReceipts()
      setCurrentStep("SCRN03")
    } else if (currentStep === "SCRN03") {
      setCurrentStep("SCRN04")
    } else if (currentStep === "SCRN04") {
      if (adjAmount <= 0) {
        alert("กรุณาระบุยอดเงินปรับปรุง (Adjust Amount)")
        return
      }
      setCurrentStep("SCRN08")
    }
  }

  const handlePrevStep = () => {
    if (currentStep === "SCRN01") setCurrentStep("SCRN00")
    else if (currentStep === "SCRN02") setCurrentStep("SCRN01")
    else if (currentStep === "SCRN03") setCurrentStep("SCRN02")
    else if (currentStep === "SCRN04") setCurrentStep("SCRN03")
    else if (currentStep === "SCRN08") setCurrentStep("SCRN04")
  }

  const resetWizard = () => {
    setCurrentStep("SCRN00")
    setTaxInvoiceNo("")
    setTaxInvoiceAmount(0)
    setVatAmount(0)
    setAdjAmount(0)
    setSelectedReceiptItem(null)
    setSavedDocNo(null)
  }

  // ── Save Debit / Credit Note (POST /api/purchasing/apm150/notes) ──
  const handleSaveNote = async () => {
    setSubmitting(true)
    try {
      const noteTypeLetter = docType === "25" ? "C" : "D"
      const payload = {
        company_code: companyCode,
        branch_code: branchCode,
        doc_code: docType === "25" ? "621" : "620", // or 171
        note_type: noteTypeLetter,
        action_type: actionType,
        process_date: processDate,
        vendor_code: vendorCode,
        department_code: deptCode,
        ref_doc_no: taxInvoiceNo.trim() || (selectedReceiptItem ? String(selectedReceiptItem.receipt_no) : ""),
        ref_doc_date: taxInvoiceDate,
        amount: adjAmount,
        vat_flag: vatStatus,
        vat_rate: vatStatus === "Y" ? vatRate : 0.0,
        narrative: narrative.trim() || `ปรับปรุงตามใบรับของ ${selectedReceiptItem?.receipt_no || "-"} (${actionType === "1" ? "ปรับปรุงต้นทุน" : actionType === "3" ? "ส่งคืนสินค้า" : "ยกเลิกใบรับ"})`,
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        const newNo = data.doc_no || 30001
        setSavedDocNo(newNo)

        const printItem: DebitCreditNoteItem = {
          status: "A",
          fiscal_year: parseInt(processDate.slice(-2), 10) || 26,
          company_code: companyCode,
          branch_code: branchCode,
          doc_code: docType === "25" ? "621" : "620",
          doc_no: newNo,
          seq_no: 1,
          process_date: 260922,
          process_date_formatted: processDate,
          vendor_code: vendorCode,
          vendor_name: vendorName,
          department_code: deptCode,
          note_type: noteTypeLetter,
          note_type_label: noteTypeLetter === "C" ? "ใบเครดิตโน้ต (Credit Note)" : "ใบเดบิตโน้ต (Debit Note)",
          amount: adjAmount,
          vat_rate: vatStatus === "Y" ? vatRate : 0.0,
          vat_amount: vatAmount,
          net_amount: adjAmount + vatAmount,
          ref_doc_no: taxInvoiceNo || String(selectedReceiptItem?.receipt_no || "-"),
          ref_doc_date_formatted: taxInvoiceDate,
          narrative: narrative || `ปรับปรุงรายการบริการ/สินค้า`,
        }
        setActiveNoteToPrint(printItem)
        setIsPrintModalOpen(true)
        fetchNotes()
      } else {
        alert(data.detail || "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
      }
    } catch (err: any) {
      console.error("Error creating note:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์: " + (err.message || err))
    } finally {
      setSubmitting(false)
    }
  }

  // ── Cancel Note (F4 Cancel in Archive) ──
  const handleCancelNote = async () => {
    if (!selectedNote) return
    setSubmitting(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm150/notes/${selectedNote.doc_no}/cancel?company_code=${companyCode}`,
        { method: "POST" }
      )
      const data = await res.json()
      if (res.ok && data.success) {
        alert(`ยกเลิกเอกสาร #${selectedNote.doc_no} เรียบร้อยแล้ว`)
        setIsCancelModalOpen(false)
        fetchNotes()
      } else {
        alert(data.detail || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
      }
    } catch (err: any) {
      console.error(err)
      alert("เกิดข้อผิดพลาด: " + (err.message || err))
    } finally {
      setSubmitting(false)
    }
  }

  // ── Reprint Lookup (F8 Reprint) ──
  const handleExecuteReprint = () => {
    if (!reprintDocNo.trim()) {
      alert("กรุณาระบุเลขที่เอกสารที่ต้องการพิมพ์ซ้ำ")
      return
    }
    const found = notes.find((n) => String(n.doc_no).trim() === reprintDocNo.trim())
    if (found) {
      setActiveNoteToPrint(found)
      setIsReprintModalOpen(false)
      setIsPrintModalOpen(true)
    } else {
      // Mock note to allow viewing preview
      const mockNote: DebitCreditNoteItem = {
        status: "A",
        fiscal_year: 26,
        company_code: companyCode,
        branch_code: branchCode,
        doc_code: "620",
        doc_no: parseInt(reprintDocNo, 10) || 30001,
        seq_no: 1,
        process_date: 260922,
        process_date_formatted: processDate,
        vendor_code: vendorCode,
        vendor_name: vendorName,
        department_code: deptCode,
        note_type: docType === "25" ? "C" : "D",
        note_type_label: docType === "25" ? "ใบเครดิตโน้ต (Credit Note)" : "ใบเดบิตโน้ต (Debit Note)",
        amount: taxInvoiceAmount || 1500,
        vat_rate: 7.0,
        vat_amount: vatAmount || 105,
        net_amount: (taxInvoiceAmount || 1500) + (vatAmount || 105),
        ref_doc_no: taxInvoiceNo || "INV-REPRINT",
        ref_doc_date_formatted: taxInvoiceDate,
        narrative: "พิมพ์ซ้ำเอกสารปรับปรุงลดหนี้/เพิ่มหนี้",
      }
      setActiveNoteToPrint(mockNote)
      setIsReprintModalOpen(false)
      setIsPrintModalOpen(true)
    }
  }

  // ── Excel Export ──
  const handleExportExcel = () => {
    const headers = [
      "ลำดับ",
      "เลขที่เอกสาร",
      "ลำดับรายการ",
      "วันที่ทำรายการ",
      "ประเภทเอกสาร",
      "รหัสผู้จำหน่าย",
      "ชื่อผู้จำหน่าย",
      "แผนก",
      "ยอดเงินปรับปรุง",
      "อัตรา VAT",
      "ภาษีมูลค่าเพิ่ม",
      "ยอดรวมสุทธิ",
      "เอกสารอ้างอิง",
      "คำอธิบาย",
      "สถานะ",
    ]

    const rows = notes.map((n, idx) => [
      idx + 1,
      n.doc_no,
      n.seq_no,
      n.process_date_formatted,
      n.note_type_label,
      n.vendor_code,
      n.vendor_name,
      n.department_code,
      n.amount,
      n.vat_rate,
      n.vat_amount,
      n.net_amount,
      n.ref_doc_no,
      n.narrative,
      n.status === "A" ? "ปกติ" : "ยกเลิก",
    ])

    exportReportToExcel({
      reportCode: "APM150",
      reportTitle: "รายงานใบลดหนี้และใบเพิ่มหนี้ (Debit/Credit Notes Report)",
      params: {
        "บริษัท": companyDisplay,
        "สาขา": branchDisplay,
        "ประเภทเอกสาร": filterNoteType,
        "สถานะ": filterStatus,
        "วันที่ค้นหา": `${filterDateFrom || "-"} ถึง ${filterDateTo || "-"}`,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": totalCount,
        "ยอดเงินรวมทั้งสิ้น": totalAmountSum,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs">
      {/* ── TOP HEADER (AS/400 Multi-Screen Architecture) ─────────────────────────── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              onClick={() => router.push("/purchasing")}
              title="กลับสู่ระบบจัดซื้อ"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-rose-500/10 rounded-md text-rose-600 dark:text-rose-400">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-bold text-sm text-slate-900 dark:text-white">
                    APM150 : บันทึกปรับปรุงลดหนี้ / เพิ่มหนี้ (Debit / Credit Notes)
                  </h1>
                  <Badge variant="outline" className="font-mono text-[10px] bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    Doc Code: 620 / 621 (171)
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[10px] bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20">
                    Multi-Screen Guided Wizard
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  AS/400 Blueprint: DSPF APM150S / RPG APM150 | iszdta."BIKRT1", "BIKIT1", "BIKYM1"
                </p>
              </div>
            </div>
          </div>

          {/* Tab Switcher */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setActiveTab("WIZARD")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "WIZARD"
                  ? "bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              บันทึกใบลดหนี้/เพิ่มหนี้ (Wizard)
            </button>
            <button
              onClick={() => setActiveTab("ARCHIVE")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "ARCHIVE"
                  ? "bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              ประวัติและรายการเอกสาร (Archive)
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT AREA ────────────────────────────────────────────────────── */}
      <main className="flex-1 p-4 overflow-y-auto">
        {activeTab === "WIZARD" ? (
          <div className="max-w-5xl mx-auto space-y-4">
            {/* Step Progress Breadcrumb */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs">
              <div className="flex items-center justify-between text-xs">
                <div
                  className={`flex items-center gap-1.5 ${
                    currentStep === "SCRN00"
                      ? "text-rose-600 dark:text-rose-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    1
                  </span>
                  <span>งวดบัญชี & สังกัด (SCRN00)</span>
                </div>
                <div className="h-px w-4 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-1.5 ${
                    currentStep === "SCRN01"
                      ? "text-rose-600 dark:text-rose-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    2
                  </span>
                  <span>วันที่ทำรายการ (SCRN01)</span>
                </div>
                <div className="h-px w-4 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-1.5 ${
                    currentStep === "SCRN02"
                      ? "text-rose-600 dark:text-rose-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    3
                  </span>
                  <span>หัวเอกสาร & ใบกำกับ (SCRN02)</span>
                </div>
                <div className="h-px w-4 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-1.5 ${
                    currentStep === "SCRN03"
                      ? "text-rose-600 dark:text-rose-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    4
                  </span>
                  <span>เลือกใบรับเดิม (SCRDA1)</span>
                </div>
                <div className="h-px w-4 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-1.5 ${
                    currentStep === "SCRN04"
                      ? "text-rose-600 dark:text-rose-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    5
                  </span>
                  <span>รายการปรับปรุง (SCRN04)</span>
                </div>
                <div className="h-px w-4 bg-slate-200 dark:bg-slate-700" />
                <div
                  className={`flex items-center gap-1.5 ${
                    currentStep === "SCRN08"
                      ? "text-rose-600 dark:text-rose-400 font-bold"
                      : "text-slate-500"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full border flex items-center justify-center text-[10px]">
                    6
                  </span>
                  <span>สรุปยอด & บันทึก (SCRN08)</span>
                </div>
              </div>
            </div>

            {/* ── STEP 1: SCRN00 ────────────────────────────────────────────── */}
            {currentStep === "SCRN00" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-rose-600" />
                    หน้าจอเริ่มต้น: ระบุงวดบัญชีแยกประเภททั่วไป & สังกัด (Period & Organization)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN00</span>
                </div>
                <div className="p-6 space-y-6">
                  <div className="max-w-md mx-auto space-y-4">
                    <div className="space-y-1.5">
                      <label className="block font-bold text-slate-700 dark:text-slate-300">
                        งวดบัญชี G/L (MM/YY) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                        maxLength={5}
                        className="font-mono text-center text-sm font-bold tracking-widest uppercase"
                      />
                      <p className="text-[11px] text-slate-500 text-center">
                        ระบุเดือนและปี 2 หลัก เช่น 09/26 สำหรับเดือนกันยายน 2569 / 2026
                      </p>
                    </div>

                    {/* Company */}
                    <div className="space-y-1.5 pt-2">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสบริษัท (Company Code)
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsCompanyModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-rose-600 hover:text-rose-700 font-mono"
                        >
                          F2 ค้นหา
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={companyCode}
                          onChange={(e) => setCompanyCode(e.target.value.toUpperCase())}
                          maxLength={2}
                          className="w-16 font-mono font-bold text-center"
                        />
                        <Input
                          value={companyDisplay}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    {/* Branch */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสสาขา (Branch Code)
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsBranchModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-rose-600 hover:text-rose-700 font-mono"
                        >
                          F2 ค้นหา
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={branchCode}
                          onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                          maxLength={2}
                          className="w-16 font-mono font-bold text-center"
                        />
                        <Input
                          value={branchDisplay}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: SCRN01 ────────────────────────────────────────────── */}
            {currentStep === "SCRN01" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Clock className="h-4 w-4 text-rose-600" />
                    หน้าจอระบุวันที่ทำรายการลดหนี้/เพิ่มหนี้ (Process Date)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN01</span>
                </div>
                <div className="p-6 space-y-6">
                  {/* Top locked info */}
                  <div className="grid grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-800/30 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-slate-500 block">งวดบัญชี G/L:</span>
                      <strong className="font-mono text-rose-700 dark:text-rose-400">{period}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">บริษัท:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold">{companyDisplay}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">สาขา:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold">{branchDisplay}</strong>
                    </div>
                  </div>

                  <div className="max-w-md mx-auto space-y-2 pt-4">
                    <label className="block font-bold text-slate-700 dark:text-slate-300">
                      วันที่ทำรายการ (Process Date - DD/MM/YY) <span className="text-red-500">*</span>
                    </label>
                    <AS400DatePicker
                      value={processDate}
                      onChange={setProcessDate}
                    />
                    <p className="text-[11px] text-slate-500">
                      วันที่บันทึกบัญชีใบลดหนี้/ใบเพิ่มหนี้เข้าสู่ระบบบัญชีเจ้าหนี้และการจัดซื้อ
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: SCRN02 ────────────────────────────────────────────── */}
            {currentStep === "SCRN02" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-rose-600" />
                    หน้าจอกรอกข้อมูลหัวเอกสารใบลดหนี้/เพิ่มหนี้ (Document Header)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN02</span>
                </div>
                <div className="p-6 space-y-6">
                  {/* Top locked info */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-slate-800/30 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-slate-500 block">งวด G/L:</span>
                      <strong className="font-mono text-rose-700 dark:text-rose-400">{period}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">วันที่ทำรายการ:</span>
                      <strong className="font-mono">{processDate}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">บริษัท:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold truncate block">{companyDisplay}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">สาขา:</span>
                      <strong className="text-red-700 dark:text-red-400 font-bold truncate block">{branchDisplay}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Document Type (23-Debit Note / 25-Credit Note) */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        ประเภทเอกสาร (Document Type) <span className="text-red-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <div
                          onClick={() => setDocType("23")}
                          className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between ${
                            docType === "23"
                              ? "bg-rose-50 dark:bg-rose-950/30 border-rose-500 text-rose-700 font-bold"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600"
                          }`}
                        >
                          <span>23 — ใบลดหนี้ (Debit Note)</span>
                          {docType === "23" && <Check className="h-4 w-4" />}
                        </div>
                        <div
                          onClick={() => setDocType("25")}
                          className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between ${
                            docType === "25"
                              ? "bg-rose-50 dark:bg-rose-950/30 border-rose-500 text-rose-700 font-bold"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600"
                          }`}
                        >
                          <span>25 — ใบเพิ่มหนี้ (Credit Note)</span>
                          {docType === "25" && <Check className="h-4 w-4" />}
                        </div>
                      </div>
                    </div>

                    {/* Action (1-Adj.Cost / 3-Goods Ret. / 4-Cancel R.V.) */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        การกระทำ (Action) <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={actionType}
                        onChange={(e) => setActionType(e.target.value as any)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                      >
                        <option value="1">1 — ปรับปรุงต้นทุน (Adj.Cost)</option>
                        <option value="3">3 — ส่งคืนสินค้า (Goods Return)</option>
                        <option value="4">4 — ยกเลิกใบรับของ (Cancel R.V.)</option>
                      </select>
                    </div>

                    {/* Vendor No */}
                    <div className="space-y-1.5 md:col-span-2">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสผู้จำหน่าย (Vendor No.) <span className="text-red-500">*</span>
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsVendorModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-rose-600 hover:text-rose-700 font-mono"
                        >
                          F4 ค้นหาผู้จำหน่าย
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={vendorCode}
                          onChange={(e) => setVendorCode(e.target.value.trim())}
                          maxLength={5}
                          className="w-24 font-mono font-bold text-center"
                        />
                        <Input
                          value={vendorName}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    {/* Department */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          รหัสแผนก (Department Code)
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsDeptModalOpen(true)}
                          className="h-5 px-1.5 text-[10px] text-rose-600 hover:text-rose-700 font-mono"
                        >
                          F2 ค้นหา
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={deptCode}
                          onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
                          maxLength={2}
                          className="w-16 font-mono font-bold text-center"
                        />
                        <Input
                          value={deptDisplay}
                          disabled
                          className="flex-1 text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    {/* Warehouse */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        คลังสินค้า (Warehouse)
                      </label>
                      <Input
                        value={warehouseCode}
                        onChange={(e) => setWarehouseCode(e.target.value.toUpperCase())}
                        maxLength={3}
                        className="font-mono font-bold"
                      />
                    </div>

                    {/* Tax Inv. No. */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        เลขที่ใบกำกับภาษีอ้างอิง (Tax Inv. No.)
                      </label>
                      <Input
                        value={taxInvoiceNo}
                        onChange={(e) => setTaxInvoiceNo(e.target.value.toUpperCase())}
                        maxLength={15}
                        className="font-mono font-bold"
                      />
                    </div>

                    {/* Tax Inv. Date */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        วันที่ใบกำกับภาษี (Tax Inv. Date)
                      </label>
                      <AS400DatePicker
                        value={taxInvoiceDate}
                        onChange={setTaxInvoiceDate}
                      />
                    </div>

                    {/* Amount */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        จำนวนเงินปรับปรุง (Amount) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        value={taxInvoiceAmount}
                        onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-right text-sm text-purple-700 dark:text-purple-400"
                      />
                    </div>

                    {/* VAT Status & VAT Amount */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        ภาษีมูลค่าเพิ่ม (V.A.T. Status & Amount)
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={vatStatus}
                          onChange={(e) => {
                            const val = e.target.value as "Y" | "N"
                            setVatStatus(val)
                            if (val === "Y") {
                              const v = Math.round(taxInvoiceAmount * (vatRate / 100) * 100) / 100
                              setVatAmount(v)
                            } else {
                              setVatAmount(0)
                            }
                          }}
                          className="w-20 h-10 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                        >
                          <option value="Y">Y (7%)</option>
                          <option value="N">N (0%)</option>
                        </select>
                        <Input
                          type="number"
                          step="0.01"
                          value={vatAmount}
                          onChange={(e) => setVatAmount(parseFloat(e.target.value) || 0)}
                          onFocus={(e) => e.target.select()}
                          disabled={vatStatus === "N"}
                          className="flex-1 font-mono font-bold text-right text-purple-700 dark:text-purple-400"
                        />
                      </div>
                    </div>

                    {/* Reason Code */}
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        สาเหตุการออกใบลดหนี้/เพิ่มหนี้ (Reason Code)
                      </label>
                      <select
                        value={reasonCode}
                        onChange={(e) => setReasonCode(e.target.value)}
                        className="w-full h-10 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                      >
                        <option value="01">01 — สินค้าไม่ตรงตามสเปค / ผิดรุ่น (Specification Mismatch)</option>
                        <option value="02">02 — สินค้าชำรุดเสียหายจากการขนส่ง (Damaged in Transit)</option>
                        <option value="03">03 — คำนวณราคาผิด / ส่วนลดไม่ถูกต้อง (Pricing / Discount Error)</option>
                        <option value="04">04 — สินค้าขาดจำนวน / ส่งไม่ครบ (Short Delivery)</option>
                        <option value="05">05 — ส่งคืนสินค้าตามข้อตกลง (Goods Return Agreement)</option>
                        <option value="06">06 — ส่วนลดการค้าและการตลาด (Commercial Rebate / Trade Allowance)</option>
                      </select>
                    </div>

                    {/* Narrative */}
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        คำอธิบายรายการ / หมายเหตุเพิ่มเติม (Narrative)
                      </label>
                      <Input
                        value={narrative}
                        onChange={(e) => setNarrative(e.target.value)}
                        maxLength={60}
                        className="font-medium"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 4: SCRN03 & SCRDA1 ───────────────────────────────────── */}
            {currentStep === "SCRN03" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Warehouse className="h-4 w-4 text-rose-600" />
                    <h2 className="font-bold text-slate-800 dark:text-slate-200">
                      เลือกรายการใบรับของเดิมเพื่อทำการปรับปรุง (Select R.V. Items — SCRDA1 / SFL)
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={fetchReferenceReceipts}
                      disabled={loadingRefReceipts}
                      className="h-7 text-xs font-mono gap-1"
                    >
                      <RefreshCw className={`h-3 w-3 ${loadingRefReceipts ? "animate-spin" : ""}`} /> รีเฟรช
                    </Button>
                    <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRDA1</span>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-x-auto">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                        <TableRow>
                          <TableHead className="w-12 text-center">เลือก</TableHead>
                          <TableHead className="w-24 font-mono">เลขที่ใบรับ</TableHead>
                          <TableHead className="w-20 font-mono text-center">รหัสเอกสาร</TableHead>
                          <TableHead className="w-24 font-mono">วันที่รับ</TableHead>
                          <TableHead className="w-28 font-mono">รหัสสินค้า/บริการ</TableHead>
                          <TableHead>ชื่อสินค้า / บริการ</TableHead>
                          <TableHead className="w-36 font-mono">เลขตัวถัง (Chassis)</TableHead>
                          <TableHead className="w-16 text-right">จำนวน</TableHead>
                          <TableHead className="w-24 font-mono text-right">ราคาทุน</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs">
                        {loadingRefReceipts ? (
                          <TableRow>
                            <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                              กำลังโหลดรายการใบรับของ...
                            </TableCell>
                          </TableRow>
                        ) : refReceipts.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={9} className="text-center py-8 text-slate-500">
                              ไม่พบรายการใบรับของสำหรับผู้จำหน่ายนี้ (สามารถกด "ถัดไป" เพื่อระบุรายการเองได้)
                            </TableCell>
                          </TableRow>
                        ) : (
                          refReceipts.map((item) => {
                            const isSelected =
                              selectedReceiptItem?.receipt_no === item.receipt_no &&
                              selectedReceiptItem?.seq_no === item.seq_no
                            return (
                              <TableRow
                                key={`${item.receipt_no}-${item.seq_no}`}
                                onClick={() => {
                                  setSelectedReceiptItem(item)
                                  setAdjProductCode(item.product_code)
                                  setAdjProductName(item.product_name)
                                  setAdjChassisNo(item.chassis_no || "")
                                  setAdjEngineNo(item.engine_no || "")
                                  setAdjColorCode(item.color_code || "")
                                  setAdjUnitCost(item.unit_cost)
                                  setAdjQty(item.qty)
                                }}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-rose-100/60 dark:bg-rose-950/40 font-semibold"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                }`}
                              >
                                <TableCell className="text-center">
                                  <input
                                    type="radio"
                                    name="ref_receipt_selection"
                                    checked={isSelected}
                                    onChange={() => {
                                      setSelectedReceiptItem(item)
                                      setAdjProductCode(item.product_code)
                                      setAdjProductName(item.product_name)
                                      setAdjChassisNo(item.chassis_no || "")
                                      setAdjEngineNo(item.engine_no || "")
                                      setAdjColorCode(item.color_code || "")
                                      setAdjUnitCost(item.unit_cost)
                                      setAdjQty(item.qty)
                                    }}
                                    className="accent-rose-600"
                                  />
                                </TableCell>
                                <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400">
                                  #{item.receipt_no}
                                </TableCell>
                                <TableCell className="text-center font-mono">{item.doc_code}</TableCell>
                                <TableCell className="font-mono">{item.receipt_date}</TableCell>
                                <TableCell className="font-mono">{item.product_code}</TableCell>
                                <TableCell className="truncate max-w-[140px]">{item.product_name}</TableCell>
                                <TableCell className="font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200">
                                  {item.chassis_no || "-"}
                                </TableCell>
                                <TableCell className="text-right font-mono">{item.qty}</TableCell>
                                <TableCell className="text-right font-mono text-purple-700 dark:text-purple-400 font-bold">
                                  {formatCurrency(item.unit_cost)}
                                </TableCell>
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 5: SCRN04 & SCRN05 ───────────────────────────────────── */}
            {currentStep === "SCRN04" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Tag className="h-4 w-4 text-rose-600" />
                    หน้าจอกำหนดรายละเอียดสินค้าและมูลค่าที่ปรับปรุง (Adjustment Details)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN04</span>
                </div>
                <div className="p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Product Code */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        รหัสสินค้า / บริการ (Product Code) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={adjProductCode}
                        onChange={(e) => setAdjProductCode(e.target.value.toUpperCase())}
                        maxLength={20}
                        className="font-mono font-bold"
                      />
                    </div>

                    {/* Product Name */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        ชื่อสินค้า / รายละเอียดงาน (Product Name)
                      </label>
                      <Input
                        value={adjProductName}
                        onChange={(e) => setAdjProductName(e.target.value)}
                        className="font-medium"
                      />
                    </div>

                    {/* Chassis No */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        เลขตัวถัง (Chassis / Frame No.)
                      </label>
                      <Input
                        value={adjChassisNo}
                        onChange={(e) => setAdjChassisNo(e.target.value.toUpperCase())}
                        maxLength={20}
                        className="font-mono font-bold"
                      />
                    </div>

                    {/* Engine No */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        เลขเครื่องยนต์ (Engine No.)
                      </label>
                      <Input
                        value={adjEngineNo}
                        onChange={(e) => setAdjEngineNo(e.target.value.toUpperCase())}
                        maxLength={20}
                        className="font-mono font-bold"
                      />
                    </div>

                    {/* Qty & Unit Cost */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        จำนวนที่ปรับปรุง (Qty)
                      </label>
                      <Input
                        type="number"
                        value={adjQty}
                        onChange={(e) => {
                          const q = parseFloat(e.target.value) || 1
                          setAdjQty(q)
                          handleAmountChange(q * adjUnitCost)
                        }}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-right"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        ราคาทุนต่อหน่วย (Unit Cost)
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        value={adjUnitCost}
                        onChange={(e) => {
                          const uc = parseFloat(e.target.value) || 0
                          setAdjUnitCost(uc)
                          handleAmountChange(adjQty * uc)
                        }}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-right text-purple-700 dark:text-purple-400"
                      />
                    </div>

                    {/* Adjust Amount */}
                    <div className="space-y-1.5 md:col-span-2">
                      <label className="font-bold text-slate-700 dark:text-slate-300">
                        ยอดเงินปรับปรุงสุทธิ (Adjust Amount) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        value={adjAmount}
                        onChange={(e) => handleAmountChange(parseFloat(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-right text-base text-rose-700 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/20"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 6: SCRN08 & SCRN09 ───────────────────────────────────── */}
            {currentStep === "SCRN08" && (
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    หน้าจอสรุปยอดเงินและยืนยันการบันทึก (Totals & Final Confirmation)
                  </h2>
                  <span className="text-[11px] font-mono text-slate-500">FORMAT: SCRN08 / SCRN09</span>
                </div>
                <div className="p-6 space-y-6">
                  {/* Summary Box */}
                  <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs border-b border-slate-200 dark:border-slate-700 pb-3">
                      <div>
                        <span className="text-slate-500 block">ประเภทเอกสาร:</span>
                        <Badge variant="outline" className="font-bold text-rose-700 border-rose-500/30">
                          {docType === "25" ? "25 — ใบเพิ่มหนี้ (Credit Note)" : "23 — ใบลดหนี้ (Debit Note)"}
                        </Badge>
                      </div>
                      <div>
                        <span className="text-slate-500 block">การกระทำ (Action):</span>
                        <strong className="font-semibold">
                          {actionType === "1" ? "ปรับปรุงต้นทุน" : actionType === "3" ? "ส่งคืนสินค้า" : "ยกเลิกใบรับ"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ผู้จำหน่าย:</span>
                        <strong className="font-semibold">{vendorName} ({vendorCode})</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">วันที่ทำรายการ:</span>
                        <strong className="font-mono">{processDate}</strong>
                      </div>
                    </div>

                    {/* Amount Comparison Card */}
                    <div className="max-w-md mx-auto space-y-2 py-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">ยอดเงินปรับปรุง (Adjust Amount):</span>
                        <span className="font-mono font-bold">{formatCurrency(adjAmount)} บาท</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
                        <span className="font-mono font-bold">{formatCurrency(vatAmount)} บาท</span>
                      </div>
                      <div className="flex justify-between text-sm border-t pt-2 font-bold text-slate-900 dark:text-white">
                        <span>ยอดรวมทั้งสิ้น (Grand Total):</span>
                        <span className="font-mono text-base text-rose-700 dark:text-rose-400">
                          {formatCurrency(adjAmount + vatAmount)} บาท
                        </span>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-700 text-center text-xs mt-3">
                        <span className="text-slate-500">จำนวนเงินตัวอักษร:</span>{" "}
                        <strong className="text-slate-900 dark:text-white">
                          {thaiBahtText(adjAmount + vatAmount)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="text-center text-slate-500 text-xs">
                    กดปุ่มบันทึก หรือกด Enter เพื่อยืนยันการบันทึกเอกสารลงบัญชี iszdta."BIKRT1"
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ── ARCHIVE TAB ────────────────────────────────────────────────────────── */
          <div className="space-y-4">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">เอกสารทั้งหมด</span>
                  <span className="text-lg font-bold font-mono text-slate-900 dark:text-white">
                    {totalCount} ฉบับ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">
                    มูลค่า {formatCurrency(totalAmountSum)} บาท
                  </span>
                </div>
                <div className="p-3 bg-blue-500/10 text-blue-600 rounded-lg">
                  <FileText className="h-5 w-5" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">ใบลดหนี้ (Debit Notes - D)</span>
                  <span className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400">
                    {notes.filter((n) => n.note_type === "D").length} ฉบับ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">ลดหนี้เจ้าหนี้</span>
                </div>
                <div className="p-3 bg-rose-500/10 text-rose-600 rounded-lg">
                  <Tag className="h-5 w-5" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">ใบเพิ่มหนี้ (Credit Notes - C)</span>
                  <span className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {notes.filter((n) => n.note_type === "C").length} ฉบับ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">เพิ่มหนี้เจ้าหนี้</span>
                </div>
                <div className="p-3 bg-emerald-500/10 text-emerald-600 rounded-lg">
                  <Plus className="h-5 w-5" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-lg shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-500 text-[11px] block">ยกเลิกแล้ว (Inactive)</span>
                  <span className="text-lg font-bold font-mono text-slate-500">
                    {notes.filter((n) => n.status === "I").length} ฉบับ
                  </span>
                  <span className="text-slate-400 text-[10px] block mt-0.5">STSRT1 = 'I'</span>
                </div>
                <div className="p-3 bg-slate-500/10 text-slate-500 rounded-lg">
                  <XCircle className="h-5 w-5" />
                </div>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-xs space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                {/* Note Type Filter */}
                <div>
                  <label className="text-slate-500 block mb-1">ประเภทเอกสาร</label>
                  <select
                    value={filterNoteType}
                    onChange={(e) => {
                      setFilterNoteType(e.target.value)
                      setPage(1)
                    }}
                    className="w-full h-8 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2"
                  >
                    <option value="ALL">ทุกประเภทเอกสาร</option>
                    <option value="D">ใบลดหนี้ (Debit Note)</option>
                    <option value="C">ใบเพิ่มหนี้ (Credit Note)</option>
                  </select>
                </div>

                {/* Status Filter */}
                <div>
                  <label className="text-slate-500 block mb-1">สถานะเอกสาร</label>
                  <select
                    value={filterStatus}
                    onChange={(e) => {
                      setFilterStatus(e.target.value)
                      setPage(1)
                    }}
                    className="w-full h-8 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2"
                  >
                    <option value="ALL">สถานะทั้งหมด</option>
                    <option value="A">ปกติ (Active)</option>
                    <option value="I">ยกเลิก (Inactive)</option>
                  </select>
                </div>

                {/* Date From */}
                <div>
                  <label className="text-slate-500 block mb-1">ตั้งแต่วันที่</label>
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(val) => {
                      setFilterDateFrom(val)
                      setPage(1)
                    }}
                  />
                </div>

                {/* Date To */}
                <div>
                  <label className="text-slate-500 block mb-1">ถึงวันที่</label>
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(val) => {
                      setFilterDateTo(val)
                      setPage(1)
                    }}
                  />
                </div>

                {/* Search Text */}
                <div>
                  <label className="text-slate-500 block mb-1">ค้นหาคำ (Search)</label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <Input
                      value={filterSearch}
                      onChange={(e) => {
                        setFilterSearch(e.target.value)
                        setPage(1)
                      }}
                      className="pl-8 h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">
                  แสดงรายการที่ {((page - 1) * pageSize) + 1} -{" "}
                  {Math.min(page * pageSize, notes.length)} จากทั้งหมด{" "}
                  <strong>{notes.length}</strong> ฉบับ
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportExcel}
                    className="h-7 text-xs font-mono gap-1"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> ส่งออก Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchNotes}
                    disabled={archiveLoading}
                    className="h-7 text-xs font-mono gap-1"
                  >
                    <RefreshCw className={`h-3 w-3 ${archiveLoading ? "animate-spin" : ""}`} /> รีเฟรช
                  </Button>
                </div>
              </div>
            </div>

            {/* Archive Table */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                  <TableRow>
                    <TableHead className="w-14 font-mono text-center">ลำดับ</TableHead>
                    <TableHead className="w-24 font-mono">เลขที่เอกสาร</TableHead>
                    <TableHead className="w-24 font-mono">วันที่ทำรายการ</TableHead>
                    <TableHead className="w-28 text-center">ประเภท</TableHead>
                    <TableHead className="w-32">ผู้จำหน่าย</TableHead>
                    <TableHead className="w-16 text-center font-mono">แผนก</TableHead>
                    <TableHead className="w-24 font-mono text-right">ยอดปรับปรุง</TableHead>
                    <TableHead className="w-20 font-mono text-right">VAT</TableHead>
                    <TableHead className="w-24 font-mono text-right">ยอดรวมสุทธิ</TableHead>
                    <TableHead className="w-28 font-mono">เอกสารอ้างอิง</TableHead>
                    <TableHead className="w-36">คำอธิบาย</TableHead>
                    <TableHead className="w-20 text-center">สถานะ</TableHead>
                    <TableHead className="w-20 text-center">การกระทำ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {archiveLoading ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-8 text-slate-500">
                        กำลังโหลดข้อมูล...
                      </TableCell>
                    </TableRow>
                  ) : paginatedNotes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-8 text-slate-500">
                        ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedNotes.map((item, idx) => {
                      const rowNum = (page - 1) * pageSize + idx + 1
                      const isSelected = selectedNote?.doc_no === item.doc_no
                      return (
                        <TableRow
                          key={`${item.doc_no}-${item.seq_no}`}
                          onClick={() => setSelectedNote(item)}
                          onDoubleClick={() => {
                            setActiveNoteToPrint(item)
                            setIsPrintModalOpen(true)
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-rose-100/60 dark:bg-rose-950/40"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          }`}
                          title="ดับเบิลคลิกเพื่อเปิดพิมพ์เอกสาร"
                        >
                          <TableCell className="text-center font-mono">{rowNum}</TableCell>
                          <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400">
                            #{item.doc_no}
                          </TableCell>
                          <TableCell className="font-mono">{item.process_date_formatted}</TableCell>
                          <TableCell className="text-center">
                            {item.note_type === "D" ? (
                              <Badge variant="outline" className="border-rose-500 text-rose-600 text-[10px]">
                                ใบลดหนี้ (DN)
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-emerald-500 text-emerald-600 text-[10px]">
                                ใบเพิ่มหนี้ (CN)
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="truncate max-w-[120px]" title={item.vendor_name}>
                            {item.vendor_name || item.vendor_code}
                          </TableCell>
                          <TableCell className="text-center font-mono">{item.department_code}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-purple-700 dark:text-purple-400">
                            {formatCurrency(item.amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono">{formatCurrency(item.vat_amount)}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatCurrency(item.net_amount)}
                          </TableCell>
                          <TableCell className="font-mono text-[11px]">{item.ref_doc_no || "-"}</TableCell>
                          <TableCell className="truncate max-w-[140px]" title={item.narrative}>
                            {item.narrative || "-"}
                          </TableCell>
                          <TableCell className="text-center">
                            {item.status === "A" ? (
                              <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px]">
                                ปกติ
                              </Badge>
                            ) : (
                              <Badge className="bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20 text-[10px]">
                                ยกเลิก
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setActiveNoteToPrint(item)
                                  setIsPrintModalOpen(true)
                                }}
                                className="h-6 w-6 p-0 text-indigo-600"
                                title="พิมพ์เอกสาร"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                              {item.status === "A" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedNote(item)
                                    setIsCancelModalOpen(true)
                                  }}
                                  className="h-6 w-6 p-0 text-red-600"
                                  title="ยกเลิกเอกสาร"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg text-xs">
              <span className="text-slate-500">
                หน้า {page} จาก {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page <= 1}
                  className="h-7 text-xs font-mono"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> ก่อนหน้า
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page >= totalPages}
                  className="h-7 text-xs font-mono"
                >
                  ถัดไป <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── BOTTOM AS/400 FUNCTION KEY BAR ───────────────────────────────────────── */}
      <footer className="bg-slate-900 text-white border-t border-slate-800 px-4 py-2.5 shadow-lg flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "WIZARD" ? (
            <>
              {currentStep !== "SCRN00" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrevStep}
                  className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> F12 ย้อนกลับ
                </Button>
              )}
              {currentStep === "SCRN00" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCompanyModalOpen(true)}
                  className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1"
                >
                  <Search className="h-3.5 w-3.5" /> F2 ค้นหารหัส
                </Button>
              )}
              {currentStep === "SCRN02" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsVendorModalOpen(true)}
                    className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1"
                  >
                    <Search className="h-3.5 w-3.5" /> F2 ค้นหาผู้จำหน่าย
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsReprintModalOpen(true)}
                    className="h-8 bg-slate-800 text-amber-300 border-amber-500/50 hover:bg-slate-700 text-xs font-mono gap-1"
                  >
                    <Printer className="h-3.5 w-3.5" /> F8 พิมพ์ซ้ำ (Reprint)
                  </Button>
                </>
              )}
              {currentStep === "SCRN08" ? (
                <Button
                  size="sm"
                  onClick={handleSaveNote}
                  disabled={submitting}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" /> บันทึกเอกสารลงบัญชี (Enter)
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={handleNextStep}
                  className="h-8 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs gap-1.5 shadow-sm"
                >
                  ถัดไป (Enter) <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                size="sm"
                onClick={() => {
                  setActiveTab("WIZARD")
                  resetWizard()
                }}
                className="h-8 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" /> F1 บันทึกใบลดหนี้/เพิ่มหนี้ใหม่
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedNote}
                onClick={() => {
                  if (selectedNote) {
                    setActiveNoteToPrint(selectedNote)
                    setIsPrintModalOpen(true)
                  }
                }}
                className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1.5 text-indigo-400"
              >
                <Printer className="h-3.5 w-3.5" /> F2 พิมพ์ Voucher
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedNote || selectedNote.status === "I"}
                onClick={() => setIsCancelModalOpen(true)}
                className="h-8 bg-slate-800 text-red-400 border-red-500/50 hover:bg-slate-700 text-xs font-mono gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5" /> F4 ยกเลิกเอกสาร
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchNotes}
                className="h-8 bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 text-xs font-mono gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" /> F5 รีเฟรช
              </Button>
            </>
          )}
        </div>

        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/purchasing")}
            className="h-8 text-xs font-mono text-slate-400 hover:text-white"
          >
            F3 สิ้นสุดการทำงาน / ออก (Exit)
          </Button>
        </div>
      </footer>

      {/* ── MODAL: PRINT VOUCHER (DEBIT / CREDIT NOTE) ───────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white text-slate-900">
          <DialogHeader className="p-4 border-b bg-slate-50 flex justify-between items-center">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-rose-600" />
              พิมพ์เอกสาร{activeNoteToPrint?.note_type_label || (docType === "25" ? "ใบเพิ่มหนี้ (Credit Note)" : "ใบลดหนี้ (Debit Note)")}
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 overflow-y-auto flex-1 font-sans space-y-4 text-xs">
            <div className="border border-slate-300 p-6 rounded-md shadow-xs space-y-4 bg-white">
              {/* Header */}
              <div className="text-center border-b pb-3 space-y-1">
                <h2 className="text-base font-bold text-slate-900">{companyDisplay}</h2>
                <p className="text-slate-700 font-bold text-sm">
                  {activeNoteToPrint?.note_type === "C"
                    ? "ใบเพิ่มหนี้ (CREDIT NOTE VOUCHER)"
                    : "ใบลดหนี้ (DEBIT NOTE VOUCHER)"}
                </p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 pt-2 font-mono">
                  <span>
                    เลขที่เอกสาร: <strong>#{activeNoteToPrint?.doc_no || savedDocNo || "DRAFT-NOTE"}</strong>
                  </span>
                  <span>
                    วันที่ทำรายการ: <strong>{activeNoteToPrint?.process_date_formatted || processDate}</strong>
                  </span>
                </div>
              </div>

              {/* Vendor & Ref Info */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย / เจ้าหนี้:</span>{" "}
                  <strong>{activeNoteToPrint?.vendor_name || vendorName}</strong> ({activeNoteToPrint?.vendor_code || vendorCode})
                </div>
                <div>
                  <span className="text-slate-500">ประเภทการปรับปรุง:</span>{" "}
                  <strong className="text-rose-700">
                    {actionType === "1" ? "ปรับปรุงต้นทุน (Adj.Cost)" : actionType === "3" ? "ส่งคืนสินค้า (Goods Return)" : "ยกเลิกใบรับของ (Cancel R.V.)"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบกำกับภาษีอ้างอิง:</span>{" "}
                  <strong className="font-mono">{taxInvoiceNo || activeNoteToPrint?.ref_doc_no || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">วันที่ใบกำกับภาษี:</span>{" "}
                  <strong className="font-mono">{taxInvoiceDate || activeNoteToPrint?.ref_doc_date_formatted || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">แผนก:</span>{" "}
                  <strong>{deptDisplay}</strong>
                </div>
                <div>
                  <span className="text-slate-500">คลังสินค้า:</span>{" "}
                  <strong className="font-mono">{warehouseCode}</strong>
                </div>
              </div>

              {/* Item Details */}
              <Table className="text-xs border">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                    <TableHead>รายละเอียด / รายการปรับปรุง</TableHead>
                    <TableHead className="w-36 font-mono">เลขตัวถัง (Chassis)</TableHead>
                    <TableHead className="w-16 text-right">จำนวน</TableHead>
                    <TableHead className="w-28 text-right">ยอดเงินปรับปรุง (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="text-center font-mono py-2">1</TableCell>
                    <TableCell className="font-mono font-bold py-2">{adjProductCode}</TableCell>
                    <TableCell className="py-2">{adjProductName || narrative || "ปรับปรุงรายการสินค้า/บริการ"}</TableCell>
                    <TableCell className="font-mono font-bold text-[11px] py-2">{adjChassisNo || "-"}</TableCell>
                    <TableCell className="text-right font-mono py-2">{adjQty} งาน</TableCell>
                    <TableCell className="text-right font-mono font-bold py-2 text-rose-700">
                      {formatCurrency(activeNoteToPrint?.amount || adjAmount)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>

              {/* Amount and VAT Summary */}
              {(() => {
                const subtotal = activeNoteToPrint?.amount || adjAmount || 0
                const vat = activeNoteToPrint?.vat_amount || vatAmount || 0
                const grandTotal = subtotal + vat
                return (
                  <div className="space-y-3">
                    <div className="flex justify-end">
                      <div className="w-64 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-600">มูลค่าปรับปรุง (Subtotal):</span>
                          <span className="font-mono font-bold">{formatCurrency(subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
                          <span className="font-mono font-bold">{formatCurrency(vat)}</span>
                        </div>
                        <div className="flex justify-between border-t pt-1 font-bold text-sm text-slate-900">
                          <span>ยอดรวมสุทธิ (Grand Total):</span>
                          <span className="font-mono text-rose-700">{formatCurrency(grandTotal)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded border border-slate-200 text-xs">
                      <span className="text-slate-500 font-medium">จำนวนเงินตัวอักษร:</span>{" "}
                      <strong className="text-slate-900">{thaiBahtText(grandTotal)}</strong>
                    </div>
                  </div>
                )
              })()}

              {/* Signatures */}
              <div className="grid grid-cols-4 gap-4 pt-6 text-center text-[11px] text-slate-600 border-t">
                <div className="space-y-8">
                  <p>ผู้จัดทำเอกสาร</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
                <div className="space-y-8">
                  <p>ผู้ตรวจสอบ / จัดซื้อ</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
                <div className="space-y-8">
                  <p>สมุห์บัญชี</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
                <div className="space-y-8">
                  <p>ผู้มีอำนาจลงนาม</p>
                  <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto" />
                  <p>(....................................................)</p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t bg-slate-50 flex justify-between items-center">
            <span className="text-[11px] text-slate-500 font-mono">
              AS/400 Form: APM150S / Record: SCRN08 (Doc Code 620/621)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintModalOpen(false)}
                className="h-8 text-xs font-mono"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-8 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์เอกสาร
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: CANCEL NOTE CONFIRMATION ──────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="max-w-md bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-4 w-4" />
              ยืนยันการยกเลิกเอกสาร (F4 Cancel Note Voucher)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              ต้องการยกเลิกเอกสาร #{selectedNote?.doc_no} ({selectedNote?.note_type_label}) หรือไม่?
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 text-xs text-slate-600 space-y-2">
            <p>เมื่อยกเลิกแล้ว สถานะในตาราง BIKRT1 จะถูกเปลี่ยนเป็น Inactive ('I')</p>
          </div>
          <DialogFooter className="flex justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCancelModalOpen(false)}
              className="text-xs font-mono"
            >
              F12 ปิด
            </Button>
            <Button
              size="sm"
              onClick={handleCancelNote}
              disabled={submitting}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs gap-1.5"
            >
              <XCircle className="h-3.5 w-3.5" /> ยืนยันยกเลิกเอกสาร
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: F8 REPRINT DIALOG ─────────────────────────────────────────────── */}
      <Dialog open={isReprintModalOpen} onOpenChange={setIsReprintModalOpen}>
        <DialogContent className="max-w-md bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-rose-600" />
              พิมพ์ซ้ำเอกสารใบลดหนี้/เพิ่มหนี้ (F8 Reprint Voucher)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              ระบุเลขที่เอกสารลดหนี้/เพิ่มหนี้ ตาม AS/400 APM150 (DOCNO#)
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-2 text-xs">
            <label className="text-slate-600 block">เลขที่เอกสาร (Document No.)</label>
            <Input
              value={reprintDocNo}
              onChange={(e) => setReprintDocNo(e.target.value.trim())}
              placeholder="เช่น 30001"
              className="font-mono font-bold"
            />
          </div>
          <DialogFooter className="flex justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsReprintModalOpen(false)}
              className="text-xs font-mono"
            >
              F12 ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteReprint}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> ดึงเอกสารพิมพ์ซ้ำ (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: COMPANY SEARCH (CTLCMP) ───────────────────────────────────────── */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-lg bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-rose-600" />
              ค้นหารหัสบริษัท (Company Code Lookup — CTLCMP)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-80 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-20 font-mono">รหัส</TableHead>
                  <TableHead>ชื่อบริษัท</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((c) => (
                  <TableRow
                    key={c.code}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => {
                      setCompanyCode(c.code)
                      setIsCompanyModalOpen(false)
                    }}
                  >
                    <TableCell className="font-mono font-bold text-rose-700">{c.code}</TableCell>
                    <TableCell>{c.name}</TableCell>
                    <TableCell className="text-center">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: BRANCH SEARCH (CTLBRN) ────────────────────────────────────────── */}
      <Dialog open={isBranchModalOpen} onOpenChange={setIsBranchModalOpen}>
        <DialogContent className="max-w-lg bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-rose-600" />
              ค้นหารหัสสาขา (Branch Code Lookup — CTLBRN)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-80 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-20 font-mono">รหัส</TableHead>
                  <TableHead>ชื่อสาขา</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.map((b) => {
                  const bCode = b.branch_code || (b.code ? b.code.slice(-2) : "00")
                  return (
                    <TableRow
                      key={b.code || bCode}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => {
                        setBranchCode(bCode)
                        setIsBranchModalOpen(false)
                      }}
                    >
                      <TableCell className="font-mono font-bold text-rose-700">{bCode}</TableCell>
                      <TableCell>{b.name}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: DEPT SEARCH (CTLDEP) ──────────────────────────────────────────── */}
      <Dialog open={isDeptModalOpen} onOpenChange={setIsDeptModalOpen}>
        <DialogContent className="max-w-lg bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Layers className="h-4 w-4 text-rose-600" />
              ค้นหารหัสแผนก (Department Code Lookup — CTLDEP)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 max-h-80 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="w-20 font-mono">รหัส</TableHead>
                  <TableHead>ชื่อแผนก</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((d) => (
                  <TableRow
                    key={d.code}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => {
                      setDeptCode(d.code)
                      setIsDeptModalOpen(false)
                    }}
                  >
                    <TableCell className="font-mono font-bold text-rose-700">{d.code}</TableCell>
                    <TableCell>{d.name}</TableCell>
                    <TableCell className="text-center">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── MODAL: VENDOR SEARCH (CTLVNO) ────────────────────────────────────────── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-xl bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-rose-600" />
              ค้นหารหัสผู้จำหน่าย / เจ้าหนี้ (Vendor Lookup — CTLVNO)
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                value={vendorSearchQuery}
                onChange={(e) => setVendorSearchQuery(e.target.value)}
                placeholder="พิมพ์รหัสหรือชื่อผู้จำหน่าย..."
                className="pl-8 h-8 text-xs font-mono"
              />
            </div>
            <div className="max-h-72 overflow-y-auto border rounded-md">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-24 font-mono">รหัส</TableHead>
                    <TableHead>ชื่อผู้จำหน่าย</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingVendors ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        กำลังค้นหา...
                      </TableCell>
                    </TableRow>
                  ) : vendorSearchResults.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        ไม่พบข้อมูลผู้จำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorSearchResults.map((v) => (
                      <TableRow
                        key={v.code}
                        className="cursor-pointer hover:bg-slate-50"
                        onClick={() => {
                          setVendorCode(v.code)
                          setVendorName(v.name)
                          setIsVendorModalOpen(false)
                        }}
                      >
                        <TableCell className="font-mono font-bold text-rose-700">{v.code}</TableCell>
                        <TableCell>{v.name}</TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
