"use client"

import React, { useState, useEffect, useMemo } from "react"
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
  Truck,
  PackageCheck,
  FileText,
  Trash2,
  Calendar,
  Building2,
  GitBranch,
  Layers,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  HelpCircle,
  FileCheck,
  Hash,
  DollarSign,
  Percent,
  Warehouse,
  RotateCcw,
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

interface ReceiptItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  receipt_no: number
  seq_no: number
  receipt_date: number
  receipt_date_formatted: string
  dept_code: string
  invoice_no: string
  chassis_no: string
  vendor_code: string
  vendor_name: string
  po_doc_code?: string
  po_no: number
  po_date?: number
  po_date_formatted?: string
  item_code: string
  item_name: string
  color_code?: string
  order_qty: number
  received_qty: number
  balance_qty: number
  unit_cost: number
  received_amount: number
  warehouse_code: string
  created_by?: string
}

interface PendingPOItem {
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  company_code: string
  branch_code: string
  dept_code: string
  doc_code: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  color_code: string
  chassis_no: string
  engine_no: string
  order_qty: number
  received_qty: number
  balance_qty: number
  unit_cost: number
  warehouse_code: string
  note: string
}

interface SelectedReceiveItem {
  po_no: number
  seq_no: number
  item_code: string
  item_name: string
  chassis_no: string
  engine_no: string
  color_code: string
  order_qty: number
  balance_qty: number
  receive_qty: number
  unit_cost: number
  discount_pct: number
  adjusted_amount: number
  vat_flag: string
  warehouse_code: string
  dept_code: string
  note: string
}

interface LookupOption {
  code: string
  name: string
  [key: string]: any
}

type WizardStep = "SCRN01" | "SCRN02" | "SCRN03" | "SCRN04" | "SCRN07" | "SCRN08" | "SCRN14"

export default function APM130Page() {
  const router = useRouter()

  // ── Mode: "WIZARD" (AS/400 Guided Workflow) vs "ARCHIVE" (Historical Receipts) ──
  const [activeTab, setActiveTab] = useState<"WIZARD" | "ARCHIVE">("WIZARD")
  const [currentStep, setCurrentStep] = useState<WizardStep>("SCRN01")

  // ── Common Lookups ──
  const [companies, setCompanies] = useState<LookupOption[]>([
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "88", name: "บ.อีซูซุอันดามันเซลส์ จก." },
  ])
  const [branches, setBranches] = useState<LookupOption[]>([
    { code: "00", name: "สำนักงานใหญ่" },
    { code: "01", name: "สาขา 1 (เมืองระยอง)" },
    { code: "02", name: "สาขา 2 (บ้านฉาง)" },
  ])
  const [departments, setDepartments] = useState<LookupOption[]>([
    { code: "01", name: "แผนกจัดซื้อ / คลังพัสดุ" },
    { code: "10", name: "แผนกขายรถยนต์" },
    { code: "11", name: "แผนกรถยนต์ใหม่ (GDI)" },
    { code: "19", name: "แผนกบริการและอะไหล่" },
    { code: "20", name: "แผนกศูนย์บริการ" },
  ])

  // ── STEP 1: SCRN01 (Product To Process Car & Period G/L) ──
  const [accfa, setAccfa] = useState<"Y" | "N">("Y") // Y = Car (611), N = Other (601)
  const [period, setPeriod] = useState<string>("09/26") // MM/YY

  // ── STEP 2: SCRN02 (Company & Branch) ──
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("00")

  // ── STEP 3: SCRN03 (Receipt Voucher No.) ──
  const [receiptVoucherNo, setReceiptVoucherNo] = useState<string>("") // Empty = auto-generate from BIKNB1

  // ── STEP 4: SCRN04 & SCRN05 (Vendor, Department & R.V. Date) ──
  const [vendorCode, setVendorCode] = useState<string>("")
  const [vendorName, setVendorName] = useState<string>("")
  const [vendorAddress, setVendorAddress] = useState<string>("")
  const [deptCode, setDeptCode] = useState<string>("01")
  const [receiptDate, setReceiptDate] = useState<string>("22/09/26") // DD/MM/YY
  const [targetWarehouse, setTargetWarehouse] = useState<string>("GD1")

  // ── STEP 5: SCRN07 (Delivery Note / Tax Invoice & VAT) ──
  const [deliveryNoteNo, setDeliveryNoteNo] = useState<string>("")
  const [deliveryDate, setDeliveryDate] = useState<string>("22/09/26")
  const [invoiceAmount, setInvoiceAmount] = useState<number>(0)
  const [vatFlag, setVatFlag] = useState<"Y" | "N">("Y")
  const [vatType, setVatType] = useState<string>("1") // 1 = VAT, 2 = Undue, 3 = Non-VAT
  const [vatPct, setVatPct] = useState<number>(7.0)
  const [vatIncluded, setVatIncluded] = useState<"I" | "E">("I") // I = Include, E = Exclude
  const [currencyRate, setCurrencyRate] = useState<number>(1.0)
  const [payBranch, setPayBranch] = useState<string>("00")
  const [payDept, setPayDept] = useState<string>("01")

  // ── STEP 6: SCRCT01 / SCRN08 (Pending P/O Selection & Line Receive) ──
  const [pendingPOs, setPendingPOs] = useState<PendingPOItem[]>([])
  const [loadingPOs, setLoadingPOs] = useState<boolean>(false)
  const [selectedLines, setSelectedLines] = useState<SelectedReceiveItem[]>([])
  const [activeLineIdx, setActiveLineIdx] = useState<number>(0)

  // ── STEP 7: SCRN14 (Final Review & Confirmation) ──
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [savedSuccessReceiptNo, setSavedSuccessReceiptNo] = useState<number | null>(null)

  // ── ARCHIVE TAB: Historical Receipts Listing ──
  const [archiveReceipts, setArchiveReceipts] = useState<ReceiptItem[]>([])
  const [loadingArchive, setLoadingArchive] = useState<boolean>(false)
  const [archiveTotal, setArchiveTotal] = useState<number>(0)
  const [archiveTotalAmount, setArchiveTotalAmount] = useState<number>(0)
  const [archivePage, setArchivePage] = useState<number>(1)
  const archivePageSize = 10
  const [filterArchiveSearch, setFilterArchiveSearch] = useState<string>("")
  const [filterArchiveCompany, setFilterArchiveCompany] = useState<string>("99")
  const [filterArchiveBranch, setFilterArchiveBranch] = useState<string>("00")
  const [filterArchiveDept, setFilterArchiveDept] = useState<string>("ALL")
  const [filterArchiveDocCode, setFilterArchiveDocCode] = useState<string>("ALL")
  const [filterArchiveStatus, setFilterArchiveStatus] = useState<string>("ALL")
  const [filterArchiveDateFrom, setFilterArchiveDateFrom] = useState<string>("")
  const [filterArchiveDateTo, setFilterArchiveDateTo] = useState<string>("")
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptItem | null>(null)

  // ── MODALS (F-Keys / Lookups) ──
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false)
  const [isDisplayModalOpen, setIsDisplayModalOpen] = useState<boolean>(false)
  const [displaySearchNo, setDisplaySearchNo] = useState<string>("")
  const [displayReceiptData, setDisplayReceiptData] = useState<any>(null)
  const [loadingDisplay, setLoadingDisplay] = useState<boolean>(false)

  // F4 Search Modals
  const [isVendorModalOpen, setIsVendorModalOpen] = useState<boolean>(false)
  const [vendorModalSearch, setVendorModalSearch] = useState<string>("")
  const [vendorModalList, setVendorModalList] = useState<LookupOption[]>([])
  const [loadingVendors, setLoadingVendors] = useState<boolean>(false)

  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState<boolean>(false)
  const [isBranchModalOpen, setIsBranchModalOpen] = useState<boolean>(false)
  const [isDeptModalOpen, setIsDeptModalOpen] = useState<boolean>(false)

  // Document Code derived from ACCFA
  const docCode = accfa === "Y" ? "611" : "601"
  const docName = accfa === "Y" ? "611 — ใบรับรถยนต์เข้าคลัง" : "601 — ใบรับสินค้า/พัสดุทั่วไป"

  // ── Initial Lookups Load ──
  useEffect(() => {
    async function loadLookups() {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
        if (res.ok) {
          const data = await res.json()
          if (data.companies?.length) setCompanies(data.companies)
          if (data.branches?.length) setBranches(data.branches)
          if (data.departments?.length) setDepartments(data.departments)
        }
      } catch (err) {
        console.error("Failed to load lookups", err)
      }
    }
    loadLookups()
  }, [])

  // ── Auto-fill Vendor Details on Blur ──
  const handleVendorCodeBlur = async () => {
    const clean = vendorCode.trim()
    if (!clean) {
      setVendorName("")
      setVendorAddress("")
      return
    }
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(
          clean
        )}&company_code=${companyCode}&dept_code=${deptCode}`
      )
      if (res.ok) {
        const data = await res.json()
        setVendorName(data.vendor_name || "")
        setVendorAddress(data.address || "")
      } else {
        // Fallback search
        const sRes = await fetch(
          `${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(clean)}&limit=1`
        )
        if (sRes.ok) {
          const sData = await sRes.json()
          if (sData.items?.length > 0) {
            setVendorName(sData.items[0].name)
            setVendorAddress(sData.items[0].address || "")
          }
        }
      }
    } catch (err) {
      console.error("Vendor fetch error", err)
    }
  }

  // ── Open Vendor Search Modal ──
  const openVendorModal = async () => {
    setIsVendorModalOpen(true)
    setLoadingVendors(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(
          vendorModalSearch
        )}&limit=50`
      )
      if (res.ok) {
        const data = await res.json()
        setVendorModalList(data.items || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingVendors(false)
    }
  }

  const handleSearchVendors = async () => {
    setLoadingVendors(true)
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(
          vendorModalSearch
        )}&limit=50`
      )
      if (res.ok) {
        const data = await res.json()
        setVendorModalList(data.items || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingVendors(false)
    }
  }

  // ── Fetch Pending Purchase Orders for Vendor / Company / Dept ──
  const fetchPendingPOs = async () => {
    setLoadingPOs(true)
    try {
      const q = new URLSearchParams()
      q.append("company_code", companyCode)
      q.append("branch_code", branchCode)
      if (vendorCode) q.append("vendor_code", vendorCode.trim())
      q.append("doc_code", accfa === "Y" ? "511" : "ALL") // 511 = Car PO

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/pending-orders?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items: PendingPOItem[] = data.items || []
        setPendingPOs(items)

        // Pre-select first item or all if small
        if (items.length > 0 && selectedLines.length === 0) {
          const initial = items.slice(0, 5).map((po) => ({
            po_no: po.po_no,
            seq_no: po.seq_no,
            item_code: po.item_code,
            item_name: po.item_name,
            chassis_no: po.chassis_no || "",
            engine_no: po.engine_no || "",
            color_code: po.color_code || "",
            order_qty: po.order_qty,
            balance_qty: po.balance_qty,
            receive_qty: po.balance_qty > 0 ? po.balance_qty : 1,
            unit_cost: po.unit_cost,
            discount_pct: 0,
            adjusted_amount: 0,
            vat_flag: "Y",
            warehouse_code: po.warehouse_code || targetWarehouse,
            dept_code: po.dept_code || deptCode,
            note: po.note || "",
          }))
          setSelectedLines(initial)
        }
      }
    } catch (err) {
      console.error("Failed to fetch pending POs", err)
    } finally {
      setLoadingPOs(false)
    }
  }

  // ── Toggle / Update Receive Line Items ──
  const toggleSelectPO = (po: PendingPOItem) => {
    const existsIdx = selectedLines.findIndex(
      (l) => l.po_no === po.po_no && l.seq_no === po.seq_no
    )
    if (existsIdx >= 0) {
      setSelectedLines((prev) => prev.filter((_, idx) => idx !== existsIdx))
    } else {
      setSelectedLines((prev) => [
        ...prev,
        {
          po_no: po.po_no,
          seq_no: po.seq_no,
          item_code: po.item_code,
          item_name: po.item_name,
          chassis_no: po.chassis_no || "",
          engine_no: po.engine_no || "",
          color_code: po.color_code || "",
          order_qty: po.order_qty,
          balance_qty: po.balance_qty,
          receive_qty: po.balance_qty > 0 ? po.balance_qty : 1,
          unit_cost: po.unit_cost,
          discount_pct: 0,
          adjusted_amount: 0,
          vat_flag: "Y",
          warehouse_code: po.warehouse_code || targetWarehouse,
          dept_code: po.dept_code || deptCode,
          note: po.note || "",
        },
      ])
    }
  }

  const updateSelectedLine = (
    index: number,
    field: keyof SelectedReceiveItem,
    value: any
  ) => {
    setSelectedLines((prev) => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: value }
      return updated
    })
  }

  // ── Calculations ──
  const calculatedGoodsAmount = useMemo(() => {
    return selectedLines.reduce((sum, item) => {
      const lineCost = item.receive_qty * item.unit_cost
      const disc = (lineCost * (item.discount_pct || 0)) / 100
      return sum + lineCost - disc + (item.adjusted_amount || 0)
    }, 0)
  }, [selectedLines])

  const calculatedVatAmount = useMemo(() => {
    if (vatFlag !== "Y" || vatType === "3") return 0
    if (vatIncluded === "I") {
      return (calculatedGoodsAmount * vatPct) / (100 + vatPct)
    }
    return (calculatedGoodsAmount * vatPct) / 100
  }, [calculatedGoodsAmount, vatFlag, vatType, vatPct, vatIncluded])

  const calculatedNetAmount = useMemo(() => {
    if (vatFlag === "Y" && vatIncluded === "E") {
      return calculatedGoodsAmount + calculatedVatAmount
    }
    return calculatedGoodsAmount
  }, [calculatedGoodsAmount, calculatedVatAmount, vatFlag, vatIncluded])

  // Synchronize Invoice Amount default if 0
  useEffect(() => {
    if (invoiceAmount === 0 && calculatedGoodsAmount > 0) {
      setInvoiceAmount(calculatedGoodsAmount)
    }
  }, [calculatedGoodsAmount, invoiceAmount])

  // ── Submit New Receipt to AS/400 (SCRN14) ──
  const handleSaveReceipt = async () => {
    if (selectedLines.length === 0) {
      alert("กรุณาเลือกรายการสินค้าจากใบสั่งซื้ออย่างน้อย 1 รายการ")
      return
    }
    if (!deliveryNoteNo.trim()) {
      alert("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษี (DNO#)")
      setCurrentStep("SCRN07")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        doc_code: docCode,
        fiscal_period: period,
        company_code: companyCode,
        branch_code: branchCode,
        dept_code: deptCode,
        receipt_no: receiptVoucherNo ? parseInt(receiptVoucherNo, 10) : null,
        receipt_date: receiptDate,
        vendor_code: vendorCode.trim(),
        delivery_note_no: deliveryNoteNo.trim(),
        delivery_date: deliveryDate,
        invoice_amount: invoiceAmount || calculatedGoodsAmount,
        receipt_amount: calculatedNetAmount,
        vat_flag: vatFlag,
        vat_type: vatType,
        vat_pct: vatPct,
        vat_amount: calculatedVatAmount,
        vat_included: vatIncluded,
        warehouse_code: targetWarehouse,
        items: selectedLines.map((l, idx) => ({
          seq_no: idx + 1,
          po_no: l.po_no,
          po_seq_no: l.seq_no,
          item_code: l.item_code,
          item_name: l.item_name,
          chassis_no: l.chassis_no,
          engine_no: l.engine_no,
          color_code: l.color_code,
          order_qty: l.order_qty,
          already_received_qty: l.order_qty - l.balance_qty,
          balance_qty: l.balance_qty,
          received_qty: l.receive_qty,
          unit_cost: l.unit_cost,
          discount_pct: l.discount_pct,
          adjusted_amount: l.adjusted_amount,
          warehouse_code: l.warehouse_code,
          branch_code: branchCode,
          dept_code: l.dept_code,
          note: l.note,
        })),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        const newRv = data.receipt_no || (receiptVoucherNo ? parseInt(receiptVoucherNo, 10) : 0)
        setSavedSuccessReceiptNo(newRv)
        setReceiptVoucherNo(String(newRv))
        // Fetch archive so updated
        fetchArchiveReceipts()
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาดในการบันทึก: ${err.detail || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (err) {
      console.error("Save error", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Fetch Archive Receipts ──
  const fetchArchiveReceipts = async () => {
    setLoadingArchive(true)
    try {
      const q = new URLSearchParams()
      if (filterArchiveCompany !== "ALL") q.append("company_code", filterArchiveCompany)
      if (filterArchiveBranch !== "ALL") q.append("branch_code", filterArchiveBranch)
      if (filterArchiveDept !== "ALL") q.append("dept_code", filterArchiveDept)
      if (filterArchiveDocCode !== "ALL") q.append("doc_code", filterArchiveDocCode)
      if (filterArchiveStatus !== "ALL") q.append("status", filterArchiveStatus)
      if (filterArchiveDateFrom) q.append("date_from", filterArchiveDateFrom)
      if (filterArchiveDateTo) q.append("date_to", filterArchiveDateTo)
      if (filterArchiveSearch) q.append("search", filterArchiveSearch)
      q.append("limit", "100")
      q.append("offset", "0")

      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = data.items || []
        setArchiveReceipts(items)
        setArchiveTotal(data.total || items.length)
        setArchiveTotalAmount(data.total_amount || 0)
        if (items.length > 0 && !selectedReceipt) {
          setSelectedReceipt(items[0])
        }
      }
    } catch (err) {
      console.error("Failed to load archive", err)
    } finally {
      setLoadingArchive(false)
    }
  }

  // ── Cancel Receipt (F21) ──
  const handleCancelReceipt = async () => {
    if (!selectedReceipt) return
    try {
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm130/receipts/${selectedReceipt.receipt_no}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "ยกเลิกตามคำสั่งผู้ใช้งาน (F21 Cancel R.V.)" }),
        }
      )
      if (res.ok) {
        alert(`ยกเลิกใบรับสินค้า #${selectedReceipt.receipt_no} เรียบร้อยแล้ว`)
        setIsCancelModalOpen(false)
        fetchArchiveReceipts()
      } else {
        const err = await res.json()
        alert(`ไม่สามารถยกเลิกได้: ${err.detail || "เกิดข้อผิดพลาด"}`)
      }
    } catch (err) {
      console.error(err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    }
  }

  // ── Look up Single R.V. for Display (SCRN10) ──
  const handleLookupDisplayRV = async (noStr: string) => {
    const cleanNo = parseInt(noStr.trim(), 10)
    if (isNaN(cleanNo) || cleanNo <= 0) {
      alert("กรุณาระบุเลขที่ใบรับของที่ต้องการค้นหา")
      return
    }
    setLoadingDisplay(true)
    setIsDisplayModalOpen(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm130/receipts/${cleanNo}`)
      if (res.ok) {
        const data = await res.json()
        setDisplayReceiptData(data)
      } else {
        setDisplayReceiptData(null)
        alert(`ไม่พบข้อมูลใบรับสินค้าเลขที่ #${cleanNo}`)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingDisplay(false)
    }
  }

  // ── Keyboard Shortcuts (AS/400 Function Keys) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (activeTab === "WIZARD" && currentStep !== "SCRN01") {
          setCurrentStep("SCRN01")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        handleBackStep()
      } else if (e.key === "F1") {
        e.preventDefault()
        if (activeTab === "ARCHIVE") {
          setActiveTab("WIZARD")
          setCurrentStep("SCRN01")
        } else if (currentStep === "SCRN03") {
          setDisplaySearchNo(receiptVoucherNo)
          if (receiptVoucherNo) handleLookupDisplayRV(receiptVoucherNo)
          else setIsDisplayModalOpen(true)
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (currentStep === "SCRN02") {
          setIsCompanyModalOpen(true)
        } else if (currentStep === "SCRN03") {
          setIsPrintModalOpen(true)
        } else if (currentStep === "SCRN04") {
          openVendorModal()
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (activeTab === "ARCHIVE") fetchArchiveReceipts()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, currentStep, receiptVoucherNo, companyCode, deptCode])

  // ── Step Navigation Handlers ──
  const handleNextStep = () => {
    if (currentStep === "SCRN01") {
      if (!period.trim()) {
        alert("กรุณาระบุงวดบัญชี G/L (MM/YY)")
        return
      }
      setCurrentStep("SCRN02")
    } else if (currentStep === "SCRN02") {
      if (!companyCode || !branchCode) {
        alert("กรุณาระบุรหัสบริษัทและสาขา")
        return
      }
      setCurrentStep("SCRN03")
    } else if (currentStep === "SCRN03") {
      setCurrentStep("SCRN04")
    } else if (currentStep === "SCRN04") {
      if (!vendorCode.trim()) {
        alert("กรุณาระบุรหัสผู้จำหน่าย/เจ้าหนี้")
        return
      }
      if (!receiptDate.trim()) {
        alert("กรุณาระบุวันที่ใบรับของ")
        return
      }
      // Load open POs in background
      fetchPendingPOs()
      setCurrentStep("SCRN07")
    } else if (currentStep === "SCRN07") {
      if (!deliveryNoteNo.trim()) {
        alert("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษี (DNO#)")
        return
      }
      if (pendingPOs.length === 0) {
        fetchPendingPOs()
      }
      setCurrentStep("SCRN08")
    } else if (currentStep === "SCRN08") {
      if (selectedLines.length === 0) {
        alert("กรุณาเลือกรายการสินค้าจากใบสั่งซื้ออย่างน้อย 1 รายการ")
        return
      }
      setCurrentStep("SCRN14")
    }
  }

  const handleBackStep = () => {
    if (currentStep === "SCRN14") setCurrentStep("SCRN08")
    else if (currentStep === "SCRN08") setCurrentStep("SCRN07")
    else if (currentStep === "SCRN07") setCurrentStep("SCRN04")
    else if (currentStep === "SCRN04") setCurrentStep("SCRN03")
    else if (currentStep === "SCRN03") setCurrentStep("SCRN02")
    else if (currentStep === "SCRN02") setCurrentStep("SCRN01")
    else if (currentStep === "SCRN01") setActiveTab("ARCHIVE")
  }

  const resetWizard = () => {
    setCurrentStep("SCRN01")
    setReceiptVoucherNo("")
    setVendorCode("")
    setVendorName("")
    setVendorAddress("")
    setDeliveryNoteNo("")
    setSelectedLines([])
    setSavedSuccessReceiptNo(null)
  }

  // ── Lookup Names Resolvers ──
  const companyObj = companies.find((c) => c.code === companyCode)
  const branchObj = branches.find((b) => b.code === branchCode)
  const deptObj = departments.find((d) => d.code === deptCode)

  const companyDisplay = companyObj ? `${companyObj.code} — ${companyObj.name}` : companyCode
  const branchDisplay = branchObj ? `${branchObj.code} — ${branchObj.name}` : branchCode
  const deptDisplay = deptObj ? `${deptObj.code} — ${deptObj.name}` : deptCode

  // Pagination for Archive
  const paginatedArchive = useMemo(() => {
    const start = (archivePage - 1) * archivePageSize
    return archiveReceipts.slice(start, start + archivePageSize)
  }, [archiveReceipts, archivePage])
  const totalArchivePages = Math.ceil(archiveReceipts.length / archivePageSize) || 1

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      
      {/* ── TOP HEADER / BREADCRUMB BANNER ─────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/purchasing")}
              className="h-8 w-8 p-0 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-900">
                APM130
              </span>
              <div>
                <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-rose-600" />
                  รับสินค้าค้างในใบสั่งซื้อ (Process Delivery Note By P.O. As Request)
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  AS/400 PURSRC: APM130S / Database: iszdta.BIKOM4 & BIKOM3
                </p>
              </div>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => {
                setActiveTab("WIZARD")
                if (savedSuccessReceiptNo) resetWizard()
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
                activeTab === "WIZARD"
                  ? "bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              บันทึกใบรับสินค้า (Step Wizard)
            </button>
            <button
              onClick={() => {
                setActiveTab("ARCHIVE")
                fetchArchiveReceipts()
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
                activeTab === "ARCHIVE"
                  ? "bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              รายการใบรับสินค้าในระบบ ({archiveTotal > 0 ? archiveTotal : archiveReceipts.length})
            </button>
          </div>
        </div>

        {/* Guided Step Navigator Bar (when in WIZARD mode) */}
        {activeTab === "WIZARD" && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Screen Flow:
              </span>

              {/* Step 1: SCRN01 */}
              <button
                onClick={() => setCurrentStep("SCRN01")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN01"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>1. SCRN01</span>
                <span className="hidden sm:inline font-sans text-[10px]">ประเภท & งวด</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 2: SCRN02 */}
              <button
                onClick={() => setCurrentStep("SCRN02")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN02"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>2. SCRN02</span>
                <span className="hidden sm:inline font-sans text-[10px]">บริษัท/สาขา</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 3: SCRN03 */}
              <button
                onClick={() => setCurrentStep("SCRN03")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN03"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>3. SCRN03</span>
                <span className="hidden sm:inline font-sans text-[10px]">เลขที่ R.V.</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 4: SCRN04 */}
              <button
                onClick={() => setCurrentStep("SCRN04")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN04"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>4. SCRN04</span>
                <span className="hidden sm:inline font-sans text-[10px]">เจ้าหนี้ & วันที่</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 5: SCRN07 */}
              <button
                onClick={() => setCurrentStep("SCRN07")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN07"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>5. SCRN07</span>
                <span className="hidden sm:inline font-sans text-[10px]">ใบส่งของ & ภาษี</span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 6: SCRN08 */}
              <button
                onClick={() => {
                  fetchPendingPOs()
                  setCurrentStep("SCRN08")
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN08"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>6. SCRN08</span>
                <span className="hidden sm:inline font-sans text-[10px]">
                  เลือก P/O ({selectedLines.length})
                </span>
              </button>
              <span className="text-slate-300 dark:text-slate-700">›</span>

              {/* Step 7: SCRN14 */}
              <button
                onClick={() => setCurrentStep("SCRN14")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors ${
                  currentStep === "SCRN14"
                    ? "bg-rose-600 text-white font-bold shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                <span>7. SCRN14</span>
                <span className="hidden sm:inline font-sans text-[10px]">สรุป & บันทึก</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span>ประเภท: <strong>{docCode}</strong> ({accfa === "Y" ? "รถยนต์" : "ทั่วไป"})</span>
              <span>•</span>
              <span>งวด: <strong>{period}</strong></span>
            </div>
          </div>
        )}
      </div>

      {/* ── MAIN CONTENT AREA ──────────────────────────────────────────────────────── */}
      <div className="flex-1 p-6 max-w-7xl w-full mx-auto pb-24">

        {/* ══════════════════════════════════════════════════════════════════════════════
            MODE A: AS/400 GUIDED MULTI-SCREEN WIZARD (ENTRY WORKFLOW)
        ══════════════════════════════════════════════════════════════════════════════ */}
        {activeTab === "WIZARD" && (
          <div className="space-y-6">

            {/* ─── SUCCESS BANNER (AFTER SAVE) ─────────────────────────────────── */}
            {savedSuccessReceiptNo && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg flex items-center justify-between gap-4 shadow-sm animate-in fade-in duration-300">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center text-emerald-600">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                      บันทึกใบรับสินค้าเข้าสู่ระบบ AS/400 สำเร็จเรียบร้อยแล้ว
                    </h3>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono">
                      เลขที่เอกสารรับ (R.V. No.): <strong>#{savedSuccessReceiptNo}</strong> — อัปเดตยอดคงเหลือใน BIKOM3 แล้ว
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => setIsPrintModalOpen(true)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs gap-1.5 shadow-sm"
                  >
                    <Printer className="h-4 w-4" />
                    พิมพ์เอกสาร R.V. (F2)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={resetWizard}
                    className="text-xs gap-1.5"
                  >
                    <RotateCcw className="h-4 w-4" />
                    สร้างใบรับสินค้าใหม่
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 1: SCRN01 (Product To Process Car & Period G/L) ────────── */}
            {currentStep === "SCRN01" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-2xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN01</span>
                    <span>•</span>
                    <span>ENTRY GATEWAY</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุประเภทสินค้าและงวดบัญชีแยกประเภท (Period For G/L)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    กำหนดหมวดหมู่เอกสารรับและรอบบัญชีที่ต้องการบันทึกตัดยอดใบส่งสินค้าจากใบสั่งซื้อ
                  </p>
                </div>

                <div className="space-y-5 text-xs">
                  {/* ACCFA: Product To Process Car */}
                  <div className="space-y-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 block">
                      ประเภทสินค้าที่ต้องการดำเนินการรับเข้า:
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setAccfa("Y")}
                        className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3 ${
                          accfa === "Y"
                            ? "border-rose-500 bg-rose-50/50 dark:bg-rose-950/20 ring-2 ring-rose-500/20"
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                            accfa === "Y"
                              ? "border-rose-600 bg-rose-600 text-white"
                              : "border-slate-300"
                          }`}
                        >
                          {accfa === "Y" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>Y — รับรถยนต์ (Car)</span>
                            <Badge className="bg-rose-600 text-[10px] text-white">รหัส 611</Badge>
                          </div>
                          <p className="text-slate-500 text-[11px] mt-1 leading-relaxed">
                            บันทึกรับรถยนต์ใหม่เข้าคลัง GD1 พร้อมตรวจสอบเลขตัวถัง (Chassis No.) และเลขเครื่องยนต์
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAccfa("N")}
                        className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3 ${
                          accfa === "N"
                            ? "border-rose-500 bg-rose-50/50 dark:bg-rose-950/20 ring-2 ring-rose-500/20"
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                            accfa === "N"
                              ? "border-rose-600 bg-rose-600 text-white"
                              : "border-slate-300"
                          }`}
                        >
                          {accfa === "N" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>N — พัสดุ / อะไหล่ / อื่นๆ (Other)</span>
                            <Badge variant="outline" className="text-[10px]">รหัส 601</Badge>
                          </div>
                          <p className="text-slate-500 text-[11px] mt-1 leading-relaxed">
                            บันทึกรับอะไหล่ วัสดุสิ้นเปลือง อุปกรณ์ตกแต่ง และสินทรัพย์ทั่วไป
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* PERD#: Period For G/L */}
                  <div className="space-y-1.5 pt-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>งวดบัญชีแยกประเภททั่วไป (Period For G/L):</span>
                      <span className="text-slate-400 font-mono text-[11px]">(รูปแบบ MM/YY เช่น 09/26, 10/26)</span>
                    </label>
                    <Input
                      maxLength={5}
                      value={period}
                      onChange={(e) => setPeriod(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono font-bold text-sm h-10 max-w-xs text-rose-700 dark:text-rose-400"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <span className="text-slate-400 font-mono text-xs">
                    กด Enter หรือคลิกปุ่มเพื่อดำเนินการต่อ
                  </span>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleNextStep}
                      className="bg-rose-600 hover:bg-rose-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                    >
                      ยอมรับและดำเนินการต่อ (Enter)
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* ─── SCREEN 2: SCRN02 (Company Code & Branch Code) ─────────────────── */}
            {currentStep === "SCRN02" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-2xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN02</span>
                    <span>•</span>
                    <span>ORGANIZATION CONTEXT</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุรหัสบริษัทและสาขา (Company & Branch Code)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    เลือกหน่วยงานทางธุรกิจที่เป็นผู้ตรวจรับเอกสารและบันทึกคลังสินค้า
                  </p>
                </div>

                {/* Context Card */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-4 text-xs font-mono">
                  <div>
                    <span className="text-slate-400 block text-[10px]">ประเภทเอกสาร (DCODE):</span>
                    <strong className="text-rose-600">{docName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">งวดบัญชี (PERD#):</span>
                    <strong className="text-slate-800 dark:text-slate-200">{period}</strong>
                  </div>
                </div>

                <div className="space-y-4 text-xs">
                  {/* Company Code */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสบริษัท (Company Code):</span>
                      <button
                        type="button"
                        onClick={() => setIsCompanyModalOpen(true)}
                        className="text-rose-600 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Search className="h-3 w-3" /> ค้นหาบริษัท (F2)
                      </button>
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={companyCode}
                        onChange={(e) => setCompanyCode(e.target.value)}
                        className="flex-1 h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                      >
                        {companies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Branch Code */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสสาขา (Branch Code):</span>
                      <button
                        type="button"
                        onClick={() => setIsBranchModalOpen(true)}
                        className="text-rose-600 hover:underline flex items-center gap-1 text-[11px]"
                      >
                        <Search className="h-3 w-3" /> ค้นหาสาขา (F2)
                      </button>
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={branchCode}
                        onChange={(e) => setBranchCode(e.target.value)}
                        className="flex-1 h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                      >
                        {branches.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ยอมรับและดำเนินการต่อ (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 3: SCRN03 (Receipt Voucher No. & Action Menu) ───────────── */}
            {currentStep === "SCRN03" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-2xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN03</span>
                    <span>•</span>
                    <span>RECEIPT VOUCHER NUMBER ENTRY</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุเลขที่ใบรับของ หรือเลือกหัวข้อการทำงาน
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    สร้างใบรับของใหม่ หรือค้นหาพิมพ์ซ้ำและยกเลิกใบรับของที่มีอยู่แล้ว
                  </p>
                </div>

                {/* Organization summary */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">บริษัท:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-medium">
                      {companyDisplay}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">สาขา:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-medium">
                      {branchDisplay}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">ประเภท / งวด:</span>
                    <span className="font-mono text-rose-700 dark:text-rose-400 font-bold">
                      {docCode} ({accfa === "Y" ? "รถยนต์" : "ทั่วไป"}) — งวด {period}
                    </span>
                  </div>
                </div>

                {/* Receipt Voucher No Input */}
                <div className="space-y-2 text-xs">
                  <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                    <span>เลขที่ใบรับของ (Receipt Voucher No.):</span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      (เว้นว่างไว้เพื่อให้ระบบรันเลขอัตโนมัติจาก BIKNB1)
                    </span>
                  </label>
                  <div className="relative">
                    <Input
                      maxLength={6}
                      value={receiptVoucherNo}
                      onChange={(e) => setReceiptVoucherNo(e.target.value.replace(/\D/g, ""))}
                      onFocus={(e) => e.target.select()}
                      className="font-mono font-bold text-base h-11 pl-4 pr-32 text-slate-900 dark:text-white"
                    />
                    {!receiptVoucherNo && (
                      <span className="absolute right-3 top-2.5 text-[11px] font-mono text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        Auto-Generated
                      </span>
                    )}
                  </div>
                </div>

                {/* AS/400 Action Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDisplaySearchNo(receiptVoucherNo)
                      if (receiptVoucherNo) handleLookupDisplayRV(receiptVoucherNo)
                      else setIsDisplayModalOpen(true)
                    }}
                    className="h-10 text-[11px] flex flex-col items-center justify-center p-1 hover:border-blue-400"
                  >
                    <Eye className="h-4 w-4 text-blue-600 mb-0.5" />
                    <span>ดูข้อมูล R.V. (F1)</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPrintModalOpen(true)}
                    className="h-10 text-[11px] flex flex-col items-center justify-center p-1 hover:border-indigo-400"
                  >
                    <Printer className="h-4 w-4 text-indigo-600 mb-0.5" />
                    <span>พิมพ์ซ้ำ R.V. (F2)</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCancelModalOpen(true)}
                    className="h-10 text-[11px] flex flex-col items-center justify-center p-1 hover:border-red-400 text-rose-600"
                  >
                    <Trash2 className="h-4 w-4 text-rose-600 mb-0.5" />
                    <span>ยกเลิก R.V. (F21)</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActiveTab("ARCHIVE")
                      fetchArchiveReceipts()
                    }}
                    className="h-10 text-[11px] flex flex-col items-center justify-center p-1 hover:border-emerald-400"
                  >
                    <FileText className="h-4 w-4 text-emerald-600 mb-0.5" />
                    <span>ดูประวัติทั้งหมด</span>
                  </Button>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ออกใบรับของใหม่ (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 4: SCRN04 & SCRN05 (Vendor No., Dept & R.V. Date) ──────── */}
            {currentStep === "SCRN04" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-3xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN04 & SCRN05</span>
                    <span>•</span>
                    <span>VENDOR & VOUCHER DETAILS</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ระบุรหัสผู้จำหน่าย/เจ้าหนี้ แผนก และวันที่ใบรับของ
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ระบบจะนำรหัสเจ้าหนี้ไปดึงใบสั่งซื้อ (P/O) ที่ค้างรับมาให้เลือกในขั้นตอนถัดไป
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Vendor Code with 2-way lookup */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>รหัสผู้จำหน่าย / เจ้าหนี้ (Vendor No.):</span>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={openVendorModal}
                          className="text-rose-600 hover:underline flex items-center gap-1 text-[11px]"
                        >
                          <Search className="h-3 w-3" /> ค้นหารหัส (F2)
                        </button>
                        <button
                          type="button"
                          onClick={openVendorModal}
                          className="text-rose-600 hover:underline flex items-center gap-1 text-[11px]"
                        >
                          <Search className="h-3 w-3" /> ค้นหาตามชื่อ (F4)
                        </button>
                      </div>
                    </label>
                    <div className="flex gap-2">
                      <Input
                        maxLength={5}
                        value={vendorCode}
                        onChange={(e) => setVendorCode(e.target.value)}
                        onBlur={handleVendorCodeBlur}
                        onFocus={(e) => e.target.select()}
                        className="font-mono font-bold text-sm w-36 h-9"
                      />
                      <Input
                        disabled
                        value={vendorName}
                        className="flex-1 h-9 font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                    {vendorAddress && (
                      <p className="text-[11px] text-slate-500 pl-1 font-sans">
                        ที่อยู่: {vendorAddress}
                      </p>
                    )}
                  </div>

                  {/* Department */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      รหัสแผนกที่รับผิดชอบ (Department Code):
                    </label>
                    <select
                      value={deptCode}
                      onChange={(e) => setDeptCode(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    >
                      {departments.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Target Warehouse */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      คลังสินค้าปลายทาง (Target Warehouse):
                    </label>
                    <select
                      value={targetWarehouse}
                      onChange={(e) => setTargetWarehouse(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-bold text-rose-700 dark:text-rose-400"
                    >
                      <option value="GD1">GD1 — โกดังรถยนต์ใหม่ / คลังสินค้าหลัก</option>
                      <option value="WH1">WH1 — คลังอะไหล่และอุปกรณ์เสริม</option>
                      <option value="BKK">BKK — คลังสำนักงานกรุงเทพ</option>
                    </select>
                  </div>

                  {/* Receipt Voucher Date */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      วันที่ตรวจรับของ (R.V. Date DD/MM/YY):
                    </label>
                    <AS400DatePicker
                      value={receiptDate}
                      onChange={setReceiptDate}
                      className="w-full"
                    />
                  </div>

                  {/* Receipt Voucher Number Display */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      เลขที่ใบรับของ (R.V. No.):
                    </label>
                    <Input
                      disabled
                      value={receiptVoucherNo ? `#${receiptVoucherNo}` : "(ระบบออกให้อัตโนมัติ)"}
                      className="h-9 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ยืนยันข้อมูลและไปต่อ (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 5: SCRN07 (Delivery Note / Tax Invoice & VAT) ──────────── */}
            {currentStep === "SCRN07" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-3xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN07</span>
                    <span>•</span>
                    <span>DELIVERY NOTE & TAX INVOICE</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ข้อมูลใบส่งของ / ใบกำกับภาษี และภาษีมูลค่าเพิ่ม
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ระบุเลขอ้างอิงจากผู้จำหน่าย วันที่ใบกำกับภาษี และข้อกำหนดการคิดภาษีซื้อ
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Delivery Note / Invoice No (DNO#) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      เลขที่ใบส่งของ / ใบกำกับภาษี (Invoice No.):
                    </label>
                    <Input
                      maxLength={15}
                      value={deliveryNoteNo}
                      onChange={(e) => setDeliveryNoteNo(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono font-bold text-sm h-9"
                    />
                  </div>

                  {/* Delivery Date (DDTE#) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      วันที่ตามใบส่งของ / ใบกำกับ (DD/MM/YY):
                    </label>
                    <AS400DatePicker
                      value={deliveryDate}
                      onChange={setDeliveryDate}
                      className="w-full"
                    />
                  </div>

                  {/* Invoice Amount (IAMT#) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      มูลค่าตามใบกำกับภาษี (Invoice Amount):
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      value={invoiceAmount || 0}
                      onChange={(e) => setInvoiceAmount(parseFloat(e.target.value) || 0)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono font-bold text-sm h-9 text-right"
                    />
                  </div>

                  {/* VAT Flag (VAT#) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      คิดภาษีมูลค่าเพิ่ม (V.A.T.):
                    </label>
                    <select
                      value={vatFlag}
                      onChange={(e) => setVatFlag(e.target.value as "Y" | "N")}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    >
                      <option value="Y">Y — คิดภาษีมูลค่าเพิ่ม (Calculate VAT)</option>
                      <option value="N">N — ไม่คิดภาษีมูลค่าเพิ่ม (No VAT)</option>
                    </select>
                  </div>

                  {/* VAT Type (VTP#) */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      ประเภทภาษี (V.A.T. Type):
                    </label>
                    <select
                      disabled={vatFlag === "N"}
                      value={vatType}
                      onChange={(e) => setVatType(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium disabled:opacity-50"
                    >
                      <option value="1">1 — ภาษีมูลค่าเพิ่มปกติ (VAT)</option>
                      <option value="2">2 — ภาษีรอตัด / ยังไม่ถึงกำหนด (Undue VAT)</option>
                      <option value="3">3 — ยกเว้นภาษี (Non-VAT / Exempt)</option>
                    </select>
                  </div>

                  {/* VAT Rate & Included/Excluded */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        อัตราภาษี (%):
                      </label>
                      <Input
                        disabled={vatFlag === "N" || vatType === "3"}
                        type="number"
                        step="0.01"
                        value={vatPct}
                        onChange={(e) => setVatPct(parseFloat(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="font-mono text-xs h-9 text-right"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="font-semibold text-slate-700 dark:text-slate-200">
                        รวม / แยกนอก:
                      </label>
                      <select
                        disabled={vatFlag === "N" || vatType === "3"}
                        value={vatIncluded}
                        onChange={(e) => setVatIncluded(e.target.value as "I" | "E")}
                        className="w-full h-9 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="I">I — รวมใน (Included)</option>
                        <option value="E">E — แยกนอก (Excluded)</option>
                      </select>
                    </div>
                  </div>

                  {/* Payment Branch & Dept */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      สาขาที่จ่ายชำระ (Payment Branch):
                    </label>
                    <select
                      value={payBranch}
                      onChange={(e) => setPayBranch(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    >
                      {branches.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      อัตราแลกเปลี่ยน (Currency Rate):
                    </label>
                    <Input
                      type="number"
                      step="0.0001"
                      value={currencyRate}
                      onChange={(e) => setCurrencyRate(parseFloat(e.target.value) || 1)}
                      onFocus={(e) => e.target.select()}
                      className="font-mono text-xs h-9 text-right"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm"
                  >
                    ไปยังหน้ารายการสินค้า P/O (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 6: SCRCT01 / SCRN08 (Pending P/O Items & Quantities) ────── */}
            {currentStep === "SCRN08" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                      <span>RECORD FORMAT: SCRCT01 / SCRDA01 & SCRN08</span>
                      <span>•</span>
                      <span>PURCHASE ORDER LINE ITEMS</span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Layers className="h-5 w-5 text-rose-600" />
                      เลือกรายการใบสั่งซื้อที่ค้างรับ และระบุจำนวนที่ตรวจรับเข้าคลัง
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={fetchPendingPOs}
                      disabled={loadingPOs}
                      className="h-8 text-xs gap-1.5"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingPOs ? "animate-spin" : ""}`} />
                      รีเฟรช P/O (F5)
                    </Button>
                  </div>
                </div>

                {/* Subfile: Pending Purchase Orders Table */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      รายการใบสั่งซื้อที่ค้างรับ (Pending P/O Balance):
                    </span>
                    <span className="font-mono text-slate-500">
                      พบ {pendingPOs.length} รายการ | เลือกตรวจรับแล้ว{" "}
                      <strong className="text-rose-600">{selectedLines.length}</strong> รายการ
                    </span>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <Table className="text-xs">
                      <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                        <TableRow>
                          <TableHead className="w-10 text-center">เลือก</TableHead>
                          <TableHead className="w-20 font-mono">เลขที่ P/O</TableHead>
                          <TableHead className="w-16 font-mono text-center">ลำดับ</TableHead>
                          <TableHead className="w-24">วันที่สั่ง</TableHead>
                          <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                          <TableHead>รายละเอียดสินค้า</TableHead>
                          <TableHead className="w-32 font-mono">เลขตัวถัง / แชสซี</TableHead>
                          <TableHead className="w-24 font-mono">เลขเครื่อง</TableHead>
                          <TableHead className="w-16 text-right">ยอดสั่ง</TableHead>
                          <TableHead className="w-16 text-right text-rose-600 font-bold">ค้างรับ</TableHead>
                          <TableHead className="w-24 text-right">ราคาทุน</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loadingPOs ? (
                          <TableRow>
                            <TableCell colSpan={11} className="py-8 text-center text-slate-400">
                              <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                              กำลังค้นหาใบสั่งซื้อที่ค้างรับจาก AS/400 (BIKOT3)...
                            </TableCell>
                          </TableRow>
                        ) : pendingPOs.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={11} className="py-8 text-center text-slate-400">
                              ไม่พบใบสั่งซื้อที่มียอดค้างรับสำหรับผู้จำหน่าย {vendorCode}
                            </TableCell>
                          </TableRow>
                        ) : (
                          pendingPOs.map((po) => {
                            const isSelected = selectedLines.some(
                              (l) => l.po_no === po.po_no && l.seq_no === po.seq_no
                            )
                            return (
                              <TableRow
                                key={`po-${po.po_no}-${po.seq_no}`}
                                onClick={() => toggleSelectPO(po)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-rose-50/70 dark:bg-rose-950/30 font-medium"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                }`}
                              >
                                <TableCell className="text-center">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}}
                                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500 h-3.5 w-3.5"
                                  />
                                </TableCell>
                                <TableCell className="font-mono font-bold text-slate-900 dark:text-white">
                                  #{po.po_no}
                                </TableCell>
                                <TableCell className="font-mono text-center">{po.seq_no}</TableCell>
                                <TableCell className="font-mono text-slate-600 dark:text-slate-400">
                                  {po.po_date_formatted}
                                </TableCell>
                                <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400">
                                  {po.item_code}
                                </TableCell>
                                <TableCell className="truncate max-w-[200px]">
                                  {po.item_name}
                                </TableCell>
                                <TableCell className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                                  {po.chassis_no || "-"}
                                </TableCell>
                                <TableCell className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                  {po.engine_no || "-"}
                                </TableCell>
                                <TableCell className="text-right font-mono">{po.order_qty}</TableCell>
                                <TableCell className="text-right font-mono font-bold text-rose-600">
                                  {po.balance_qty}
                                </TableCell>
                                <TableCell className="text-right font-mono font-medium">
                                  {formatCurrency(po.unit_cost)}
                                </TableCell>
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* SCRN08 Edit Box: Line Items to Receive */}
                {selectedLines.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center justify-between border-b pb-2">
                      <span className="flex items-center gap-1.5 text-rose-600">
                        <CheckCircle2 className="h-4 w-4" />
                        ระบุจำนวนรับและราคาทุนของรายการที่เลือก (SCRN08 & SCRN09):
                      </span>
                      <span className="font-mono text-slate-500 text-[11px]">
                        มูลค่ารวมสินค้า: <strong>{formatCurrency(calculatedGoodsAmount)}</strong> บาท
                      </span>
                    </div>

                    <div className="space-y-2">
                      {selectedLines.map((line, idx) => {
                        const lineTotal =
                          line.receive_qty * line.unit_cost -
                          (line.receive_qty * line.unit_cost * (line.discount_pct || 0)) / 100 +
                          (line.adjusted_amount || 0)
                        const balAfter = line.balance_qty - line.receive_qty

                        return (
                          <div
                            key={`sel-${line.po_no}-${line.seq_no}`}
                            className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200 dark:border-slate-700 grid grid-cols-1 md:grid-cols-6 gap-3 items-center text-xs"
                          >
                            <div className="md:col-span-2">
                              <div className="font-mono font-bold text-slate-900 dark:text-white">
                                PO #{line.po_no} (ลำดับ {line.seq_no}) — {line.item_code}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {line.item_name} {line.chassis_no ? `| แชสซี: ${line.chassis_no}` : ""}
                              </div>
                            </div>

                            {/* QTY1# Receive Qty */}
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-0.5">
                                จำนวนที่รับ (ค้าง {line.balance_qty}):
                              </label>
                              <Input
                                type="number"
                                min={1}
                                max={line.balance_qty > 0 ? line.balance_qty : undefined}
                                value={line.receive_qty}
                                onChange={(e) =>
                                  updateSelectedLine(idx, "receive_qty", parseInt(e.target.value, 10) || 0)
                                }
                                onFocus={(e) => e.target.select()}
                                className="h-8 font-mono font-bold text-xs text-center"
                              />
                            </div>

                            {/* UT1PO# Unit Cost */}
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-0.5">
                                ราคาทุน/หน่วย:
                              </label>
                              <Input
                                type="number"
                                step="0.01"
                                value={line.unit_cost}
                                onChange={(e) =>
                                  updateSelectedLine(idx, "unit_cost", parseFloat(e.target.value) || 0)
                                }
                                onFocus={(e) => e.target.select()}
                                className="h-8 font-mono text-xs text-right"
                              />
                            </div>

                            {/* SCRN09 Balance Check */}
                            <div>
                              <label className="text-[10px] text-slate-500 block mb-0.5">
                                ค้างรับคงเหลือ (SCRN09):
                              </label>
                              <div
                                className={`h-8 px-2 rounded border flex items-center justify-center font-mono font-bold text-xs ${
                                  balAfter === 0
                                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 border-emerald-200"
                                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 border-amber-200"
                                }`}
                              >
                                {balAfter === 0 ? "รับครบพอดี (0)" : `เหลือค้าง ${balAfter}`}
                              </div>
                            </div>

                            {/* Line Total & Remove */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-right">
                                <span className="text-[10px] text-slate-400 block">มูลค่ารายการ:</span>
                                <strong className="font-mono text-rose-700 dark:text-rose-400 font-bold">
                                  {formatCurrency(lineTotal)}
                                </strong>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setSelectedLines((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับ (F12)
                  </Button>
                  <Button
                    onClick={handleNextStep}
                    disabled={selectedLines.length === 0}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-5 gap-1.5 text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    ไปยังหน้าตรวจสอบและบันทึก (Enter)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* ─── SCREEN 7: SCRN14 (Final Review, Net Totals & Confirm Save) ────── */}
            {currentStep === "SCRN14" && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs max-w-4xl mx-auto space-y-6">
                <div className="border-b pb-4">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-mono text-xs font-bold mb-1">
                    <span>RECORD FORMAT: SCRN14</span>
                    <span>•</span>
                    <span>FINAL REVIEW & ACCOUNTING VOUCHER ENTRY</span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    ตรวจสอบความถูกต้องและยืนยันการบันทึกใบรับสินค้าเข้า AS/400
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ระบบจะบันทึกลงตาราง BIKOM4 ตัดยอดคงค้างใน BIKOM3 และรันเลขที่เอกสารใน BIKNB1
                  </p>
                </div>

                {/* Voucher Header Summary */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">เลขที่ใบรับของ (RVNO):</span>
                    <strong className="font-mono text-rose-600 text-sm">
                      {receiptVoucherNo ? `#${receiptVoucherNo}` : "(ระบบออกให้อัตโนมัติ)"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">วันที่ตรวจรับ (RDT#):</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {receiptDate}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">เลขที่ใบส่งของ/ใบกำกับ:</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {deliveryNoteNo || "-"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">คลังสินค้าปลายทาง:</span>
                    <strong className="font-mono text-rose-600">
                      {targetWarehouse}
                    </strong>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-400 block text-[10px]">ผู้จำหน่าย/เจ้าหนี้:</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {vendorCode} — {vendorName}
                    </strong>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-400 block text-[10px]">บริษัท / สาขา:</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {companyDisplay} | {branchDisplay}
                    </strong>
                  </div>
                </div>

                {/* Table of Selected Items */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-20 font-mono">P/O No.</TableHead>
                        <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                        <TableHead>รายละเอียดสินค้า</TableHead>
                        <TableHead className="w-32 font-mono">เลขตัวถัง</TableHead>
                        <TableHead className="w-16 text-right">จำนวน</TableHead>
                        <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                        <TableHead className="w-28 text-right">จำนวนเงิน (บาท)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedLines.map((line, idx) => {
                        const lineTotal = line.receive_qty * line.unit_cost
                        return (
                          <TableRow key={`rv-item-${idx}`}>
                            <TableCell className="text-center font-mono py-2">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-bold py-2">#{line.po_no}</TableCell>
                            <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400 py-2">
                              {line.item_code}
                            </TableCell>
                            <TableCell className="py-2 truncate max-w-[200px]">
                              {line.item_name}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] py-2">
                              {line.chassis_no || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono py-2 font-bold">
                              {line.receive_qty}
                            </TableCell>
                            <TableCell className="text-right font-mono py-2">
                              {formatCurrency(line.unit_cost)}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold py-2">
                              {formatCurrency(lineTotal)}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Totals & Net Summary Card */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-lg border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-xs">
                  <div className="space-y-1">
                    <span className="text-slate-400 block text-[11px]">จำนวนเงินตัวอักษร:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-medium">
                      ({thaiBahtText(calculatedNetAmount)})
                    </strong>
                  </div>

                  <div className="w-full md:w-72 space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">มูลค่าสินค้าก่อนภาษี:</span>
                      <span>{formatCurrency(calculatedGoodsAmount)} บาท</span>
                    </div>
                    {vatFlag === "Y" && vatType !== "3" && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>ภาษีมูลค่าเพิ่ม ({vatPct}%):</span>
                        <span>{formatCurrency(calculatedVatAmount)} บาท</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-1.5 border-t border-slate-300 dark:border-slate-700 font-bold text-sm text-rose-600">
                      <span>ยอดสุทธิทั้งสิ้น:</span>
                      <span>{formatCurrency(calculatedNetAmount)} บาท</span>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="pt-4 border-t flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleBackStep}
                    className="text-xs gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> ย้อนกลับแก้ไข (F12)
                  </Button>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={resetWizard}
                      className="text-xs"
                    >
                      ยกเลิก (F3)
                    </Button>
                    <Button
                      onClick={handleSaveReceipt}
                      disabled={submitting}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 gap-2 text-xs font-bold shadow-md"
                    >
                      {submitting ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" /> กำลังบันทึกเข้า AS/400...
                        </>
                      ) : (
                        <>
                          <Check className="h-4 w-4" /> บันทึกข้อมูลเข้า AS/400 (F10 / Enter)
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════════
            MODE B: HISTORICAL RECEIPTS ARCHIVE & INQUIRY (BIKOM4 LISTING)
        ══════════════════════════════════════════════════════════════════════════════ */}
        {activeTab === "ARCHIVE" && (
          <div className="space-y-4">
            
            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                
                {/* Search query */}
                <div className="lg:col-span-2">
                  <label className="text-slate-500 block mb-1 font-medium">ค้นหาเลขที่ RV, PO, ผู้ขาย, คัสซี:</label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                    <Input
                      value={filterArchiveSearch}
                      onChange={(e) => setFilterArchiveSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && fetchArchiveReceipts()}
                      className="pl-8 h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Company filter */}
                <div>
                  <label className="text-slate-500 block mb-1 font-medium">บริษัท:</label>
                  <select
                    value={filterArchiveCompany}
                    onChange={(e) => setFilterArchiveCompany(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="ALL">ทั้งหมด (All Companies)</option>
                    {companies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Branch filter */}
                <div>
                  <label className="text-slate-500 block mb-1 font-medium">สาขา:</label>
                  <select
                    value={filterArchiveBranch}
                    onChange={(e) => setFilterArchiveBranch(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="ALL">ทั้งหมด (All Branches)</option>
                    {branches.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Doc Code filter */}
                <div>
                  <label className="text-slate-500 block mb-1 font-medium">ประเภทเอกสาร:</label>
                  <select
                    value={filterArchiveDocCode}
                    onChange={(e) => setFilterArchiveDocCode(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                  >
                    <option value="ALL">ทั้งหมด (All Types)</option>
                    <option value="611">611 — รับรถยนต์</option>
                    <option value="601">601 — รับอะไหล่/ทั่วไป</option>
                    <option value="614">614 — รับอุปกรณ์พิเศษ</option>
                  </select>
                </div>

                {/* Refresh button */}
                <div className="flex items-end">
                  <Button
                    onClick={fetchArchiveReceipts}
                    disabled={loadingArchive}
                    className="w-full h-8 bg-rose-600 hover:bg-rose-700 text-white gap-1.5 text-xs shadow-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingArchive ? "animate-spin" : ""}`} />
                    ค้นหา (Enter)
                  </Button>
                </div>
              </div>
            </div>

            {/* Archive Table */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-500">
                  พบข้อมูลใน AS/400 BIKOM4 ทั้งหมด {archiveReceipts.length} รายการ (ดับเบิลคลิกแถวเพื่อเปิดพิมพ์เอกสาร)
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  มูลค่ารวม: {formatCurrency(archiveTotalAmount)} บาท
                </span>
              </div>

              <div className="overflow-x-auto">
                <Table className="text-xs">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                    <TableRow>
                      <TableHead className="w-10 text-center">#</TableHead>
                      <TableHead className="w-20 font-mono">เลขที่ RV</TableHead>
                      <TableHead className="w-16 font-mono text-center">ประเภท</TableHead>
                      <TableHead className="w-20 font-mono">วันที่รับ</TableHead>
                      <TableHead className="w-20 font-mono">เลขที่ PO</TableHead>
                      <TableHead className="w-48">ผู้จำหน่าย / เจ้าหนี้</TableHead>
                      <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                      <TableHead className="w-32 font-mono">เลขตัวถัง</TableHead>
                      <TableHead className="w-16 text-right">จำนวน</TableHead>
                      <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                      <TableHead className="w-28 text-right font-bold">จำนวนเงิน</TableHead>
                      <TableHead className="w-16 text-center">สถานะ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingArchive ? (
                      <TableRow>
                        <TableCell colSpan={12} className="py-12 text-center text-slate-400">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                          กำลังโหลดข้อมูลใบรับสินค้าจาก AS/400 (BIKOM4)...
                        </TableCell>
                      </TableRow>
                    ) : paginatedArchive.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={12} className="py-12 text-center text-slate-400">
                          ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่เลือก
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedArchive.map((item, idx) => {
                        const isSelected = selectedReceipt?.receipt_no === item.receipt_no
                        return (
                          <TableRow
                            key={`arc-${item.receipt_no}-${item.seq_no}`}
                            onClick={() => setSelectedReceipt(item)}
                            onDoubleClick={() => {
                              setSelectedReceipt(item)
                              setIsPrintModalOpen(true)
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-rose-50/70 dark:bg-rose-950/40 font-medium"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            }`}
                          >
                            <TableCell className="text-center font-mono py-2.5">
                              {(archivePage - 1) * archivePageSize + idx + 1}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400 py-2.5">
                              #{item.receipt_no}
                            </TableCell>
                            <TableCell className="font-mono text-center py-2.5">
                              <Badge variant="outline" className="text-[10px] font-mono">
                                {item.doc_code}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2.5">
                              {item.receipt_date_formatted}
                            </TableCell>
                            <TableCell className="font-mono py-2.5 font-bold">
                              #{item.po_no}
                            </TableCell>
                            <TableCell className="py-2.5 truncate max-w-[200px]">
                              {item.vendor_name}
                            </TableCell>
                            <TableCell className="font-mono py-2.5">{item.item_code}</TableCell>
                            <TableCell className="font-mono text-[11px] py-2.5">
                              {item.chassis_no || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono py-2.5 font-bold">
                              {item.received_qty}
                            </TableCell>
                            <TableCell className="text-right font-mono py-2.5">
                              {formatCurrency(item.unit_cost)}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold py-2.5 text-rose-600">
                              {formatCurrency(item.received_amount)}
                            </TableCell>
                            <TableCell className="text-center py-2.5">
                              <Badge
                                className={
                                  item.status === "A"
                                    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                    : "bg-red-100 text-red-800 border-red-200"
                                }
                              >
                                {item.status === "A" ? "Active" : "Cancelled"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Archive Pagination */}
              <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-mono">
                  แสดงหน้า {archivePage} จาก {totalArchivePages}
                </span>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={archivePage <= 1}
                    onClick={() => setArchivePage((p) => Math.max(1, p - 1))}
                    className="h-7 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ก่อนหน้า
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={archivePage >= totalArchivePages}
                    onClick={() => setArchivePage((p) => Math.min(totalArchivePages, p + 1))}
                    className="h-7 text-xs"
                  >
                    ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── AS/400 BOTTOM FUNCTION KEY BAR (STANDARD ACROSS SYSTEM) ──────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-6 py-2.5 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-1.5 flex-wrap">
          {activeTab === "WIZARD" ? (
            <>
              {currentStep !== "SCRN01" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBackStep}
                  className="h-8 text-xs gap-1 font-mono"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> F12 ย้อนกลับ
                </Button>
              )}
              {currentStep === "SCRN02" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCompanyModalOpen(true)}
                  className="h-8 text-xs gap-1 font-mono"
                >
                  <Search className="h-3.5 w-3.5 text-rose-600" /> F2 ค้นหาบริษัท/สาขา
                </Button>
              )}
              {currentStep === "SCRN03" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDisplaySearchNo(receiptVoucherNo)
                      if (receiptVoucherNo) handleLookupDisplayRV(receiptVoucherNo)
                      else setIsDisplayModalOpen(true)
                    }}
                    className="h-8 text-xs gap-1 font-mono text-blue-600"
                  >
                    <Eye className="h-3.5 w-3.5" /> F1 ดูข้อมูล R.V.
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPrintModalOpen(true)}
                    className="h-8 text-xs gap-1 font-mono text-indigo-600"
                  >
                    <Printer className="h-3.5 w-3.5" /> F2 พิมพ์ซ้ำ R.V.
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCancelModalOpen(true)}
                    className="h-8 text-xs gap-1 font-mono text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> F21 ยกเลิก R.V.
                  </Button>
                </>
              )}
              {currentStep === "SCRN04" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openVendorModal}
                    className="h-8 text-xs gap-1 font-mono"
                  >
                    <Search className="h-3.5 w-3.5 text-rose-600" /> F2 ค้นหารหัสผู้จำหน่าย
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openVendorModal}
                    className="h-8 text-xs gap-1 font-mono"
                  >
                    <Search className="h-3.5 w-3.5 text-rose-600" /> F4 ค้นหาตามชื่อ
                  </Button>
                </>
              )}
              {currentStep === "SCRN08" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchPendingPOs}
                  className="h-8 text-xs gap-1 font-mono"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> F5 รีเฟรช P/O
                </Button>
              )}
              {currentStep === "SCRN14" && (
                <Button
                  size="sm"
                  onClick={handleSaveReceipt}
                  disabled={submitting}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" /> F10 / Enter บันทึกเข้าระบบ
                </Button>
              )}
              {currentStep !== "SCRN14" && (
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
                <Plus className="h-3.5 w-3.5" /> F1 ออกใบรับสินค้าใหม่
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedReceipt}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-8 text-xs gap-1.5 font-mono text-indigo-600"
              >
                <Printer className="h-3.5 w-3.5" /> F2 พิมพ์ใบรับ R.V.
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedReceipt || selectedReceipt.status === "I"}
                onClick={() => setIsCancelModalOpen(true)}
                className="h-8 text-xs gap-1.5 font-mono text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" /> F21 ยกเลิกใบรับ
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchArchiveReceipts}
                className="h-8 text-xs gap-1.5 font-mono"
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
            className="h-8 text-xs gap-1 font-mono text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            F3 สิ้นสุดการทำงาน / ออก (Exit)
          </Button>
        </div>
      </div>

      {/* ── MODAL 1: PRINT R.V. VOUCHER (SCRN11) ─────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white text-slate-900">
          <DialogHeader className="p-4 border-b bg-slate-50 dark:bg-slate-800/40 flex justify-between items-center">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-indigo-600" />
              พิมพ์เอกสารใบรับสินค้า (Goods Receipt Voucher — R.V.)
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 overflow-y-auto flex-1 font-sans space-y-4 text-xs">
            <div className="border border-slate-300 p-6 rounded-md shadow-xs space-y-4 bg-white">
              {/* Company Header */}
              <div className="text-center border-b pb-3 space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  {companyDisplay}
                </h2>
                <p className="text-slate-600 text-xs">
                  ใบตรวจรับสินค้าจากใบสั่งซื้อ (DELIVERY NOTE & GOODS RECEIPT VOUCHER)
                </p>
                <div className="flex justify-between items-center text-[11px] text-slate-500 pt-2 font-mono">
                  <span>เลขที่ใบรับของ: <strong>#{selectedReceipt?.receipt_no || savedSuccessReceiptNo || receiptVoucherNo || "DRAFT"}</strong></span>
                  <span>วันที่ตรวจรับ: <strong>{selectedReceipt?.receipt_date_formatted || receiptDate}</strong></span>
                </div>
              </div>

              {/* Header Info */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย/เจ้าหนี้:</span>{" "}
                  <strong>{selectedReceipt?.vendor_name || vendorName}</strong> ({selectedReceipt?.vendor_code || vendorCode})
                </div>
                <div>
                  <span className="text-slate-500">อ้างถึงเลขที่ใบสั่งซื้อ (P/O):</span>{" "}
                  <strong className="font-mono">#{selectedReceipt?.po_no || selectedLines[0]?.po_no || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">เลขที่ใบส่งของ / ใบกำกับ:</span>{" "}
                  <strong className="font-mono">{selectedReceipt?.invoice_no || deliveryNoteNo || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">คลังสินค้าตรวจรับ:</span>{" "}
                  <strong className="font-mono">{selectedReceipt?.warehouse_code || targetWarehouse}</strong>
                </div>
              </div>

              {/* Items Table */}
              <Table className="text-xs border">
                <TableHeader className="bg-slate-100">
                  <TableRow>
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead className="w-28 font-mono">รหัสสินค้า</TableHead>
                    <TableHead>รายละเอียดสินค้า</TableHead>
                    <TableHead className="w-32 font-mono">เลขตัวถัง</TableHead>
                    <TableHead className="w-16 text-right">จำนวน</TableHead>
                    <TableHead className="w-24 text-right">ราคา/หน่วย</TableHead>
                    <TableHead className="w-28 text-right">จำนวนเงิน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedReceipt ? (
                    <TableRow>
                      <TableCell className="text-center font-mono py-2">1</TableCell>
                      <TableCell className="font-mono font-bold py-2">{selectedReceipt.item_code}</TableCell>
                      <TableCell className="py-2">{selectedReceipt.item_name}</TableCell>
                      <TableCell className="font-mono text-[11px] py-2">{selectedReceipt.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-2 font-bold">{selectedReceipt.received_qty}</TableCell>
                      <TableCell className="text-right font-mono py-2">{formatCurrency(selectedReceipt.unit_cost)}</TableCell>
                      <TableCell className="text-right font-mono font-bold py-2">{formatCurrency(selectedReceipt.received_amount)}</TableCell>
                    </TableRow>
                  ) : (
                    selectedLines.map((line, idx) => (
                      <TableRow key={`prn-l-${idx}`}>
                        <TableCell className="text-center font-mono py-2">{idx + 1}</TableCell>
                        <TableCell className="font-mono font-bold py-2">{line.item_code}</TableCell>
                        <TableCell className="py-2">{line.item_name}</TableCell>
                        <TableCell className="font-mono text-[11px] py-2">{line.chassis_no || "-"}</TableCell>
                        <TableCell className="text-right font-mono py-2 font-bold">{line.receive_qty}</TableCell>
                        <TableCell className="text-right font-mono py-2">{formatCurrency(line.unit_cost)}</TableCell>
                        <TableCell className="text-right font-mono font-bold py-2">
                          {formatCurrency(line.receive_qty * line.unit_cost)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>

              {/* Total & Baht Text */}
              <div className="flex justify-between items-start pt-2">
                <div className="text-xs text-slate-500">
                  จำนวนเงินตัวอักษร: ({thaiBahtText(selectedReceipt?.received_amount || calculatedNetAmount)})
                </div>
                <div className="text-right space-y-1 font-mono text-xs">
                  <div>
                    ยอดรวมทั้งสิ้น:{" "}
                    <strong>{formatCurrency(selectedReceipt?.received_amount || calculatedNetAmount)}</strong> บาท
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
                <div className="border-t pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ตรวจรับสินค้า (Storekeeper)</p>
                </div>
                <div className="border-t pt-2">
                  <p>ลงชื่อ ..............................................................</p>
                  <p className="text-slate-500 mt-1">ผู้ส่งมอบสินค้า / ผู้จำหน่าย (Carrier / Vendor)</p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 flex justify-between items-center">
            <span className="text-xs text-slate-500">รองรับการพิมพ์ออกเครื่องพิมพ์โดยตรงหรือบันทึกเป็น PDF</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 text-xs font-bold shadow-sm"
              >
                <Printer className="h-4 w-4" /> พิมพ์เอกสาร (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 2: CANCEL RECEIPT CONFIRMATION (SCRN12) ─────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              ยืนยันการยกเลิกใบรับสินค้า (F21 Cancel R.V.)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1">
              การยกเลิกจะปรับสถานะเอกสารเป็น Cancelled และคืนยอดค้างรับกลับเข้าสู่ใบสั่งซื้อเดิม (BIKOM3)
            </DialogDescription>
          </DialogHeader>

          <div className="py-3 space-y-2 text-xs">
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md">
              <span className="font-bold text-slate-900 dark:text-white block">
                เลขที่ใบรับสินค้าที่จะยกเลิก: #{selectedReceipt?.receipt_no || receiptVoucherNo}
              </span>
              <span className="text-slate-600 dark:text-slate-400 block mt-1">
                ผู้จำหน่าย: {selectedReceipt?.vendor_name || vendorName} ({selectedReceipt?.vendor_code || vendorCode})
              </span>
              <span className="text-rose-600 font-bold block mt-1">
                ยอดเงินที่จะทำการยกเลิก: {formatCurrency(selectedReceipt?.received_amount || calculatedNetAmount)} บาท
              </span>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsCancelModalOpen(false)}>
              ย้อนกลับ
            </Button>
            <Button
              size="sm"
              onClick={handleCancelReceipt}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
            >
              ยืนยันยกเลิกใบรับสินค้า
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 3: DISPLAY RECEIPT DETAILS (SCRN10) ─────────────────────────────── */}
      <Dialog open={isDisplayModalOpen} onOpenChange={setIsDisplayModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Eye className="h-5 w-5 text-blue-600" />
              ค้นหาและดูรายละเอียดใบรับสินค้า (Display R.V. Details — SCRN10)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="flex gap-2">
              <Input
                placeholder="ระบุเลขที่ใบรับของ (RVNO)"
                value={displaySearchNo}
                onChange={(e) => setDisplaySearchNo(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && handleLookupDisplayRV(displaySearchNo)}
                className="font-mono text-sm h-9 flex-1"
              />
              <Button
                size="sm"
                onClick={() => handleLookupDisplayRV(displaySearchNo)}
                disabled={loadingDisplay}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs gap-1"
              >
                <Search className="h-3.5 w-3.5" /> ค้นหา
              </Button>
            </div>

            {loadingDisplay ? (
              <div className="py-8 text-center text-slate-400">
                <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-500" />
                กำลังค้นหาข้อมูล...
              </div>
            ) : displayReceiptData ? (
              <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-800/40 rounded-lg border text-xs">
                <div className="flex justify-between items-center border-b pb-2">
                  <span className="font-bold text-slate-900 dark:text-white font-mono text-sm">
                    ใบรับสินค้า #{displayReceiptData.receipt_no}
                  </span>
                  <Badge
                    className={
                      displayReceiptData.status === "A"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }
                  >
                    {displayReceiptData.status === "A" ? "Active" : "Cancelled"}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                  <div>วันที่รับ: <strong className="font-mono">{displayReceiptData.receipt_date_formatted}</strong></div>
                  <div>อ้างอิง P/O: <strong className="font-mono">#{displayReceiptData.po_no}</strong></div>
                  <div>ผู้ขาย: <strong>{displayReceiptData.vendor_name}</strong></div>
                  <div>คลัง: <strong className="font-mono">{displayReceiptData.warehouse_code}</strong></div>
                  <div>เลขที่ใบส่งของ: <strong className="font-mono">{displayReceiptData.invoice_no || "-"}</strong></div>
                  <div>มูลค่ารับ: <strong className="font-mono text-rose-600">{formatCurrency(displayReceiptData.received_amount)} บาท</strong></div>
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsDisplayModalOpen(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 4: VENDOR SEARCH (CTLVNO / SCRVNM) ──────────────────────────────── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0">
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="h-4 w-4 text-rose-600" />
              ค้นหารหัสผู้จำหน่าย / เจ้าหนี้ (Search Vendor — CTLVNO)
            </DialogTitle>
          </DialogHeader>

          <div className="p-4 border-b bg-slate-50 dark:bg-slate-800/40 flex gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                placeholder="พิมพ์รหัส หรือชื่อผู้จำหน่ายเพื่อค้นหา..."
                value={vendorModalSearch}
                onChange={(e) => setVendorModalSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearchVendors()}
                className="pl-8 h-8 text-xs font-mono"
              />
            </div>
            <Button
              size="sm"
              onClick={handleSearchVendors}
              disabled={loadingVendors}
              className="h-8 bg-rose-600 hover:bg-rose-700 text-white text-xs gap-1"
            >
              ค้นหา
            </Button>
          </div>

          <div className="overflow-y-auto flex-1 p-2">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800/60 font-semibold">
                <TableRow>
                  <TableHead className="w-24 font-mono">รหัสเจ้าหนี้</TableHead>
                  <TableHead>ชื่อผู้จำหน่าย / บริษัท</TableHead>
                  <TableHead className="w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingVendors ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังโหลดรายชื่อผู้จำหน่าย...
                    </TableCell>
                  </TableRow>
                ) : vendorModalList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-slate-400">
                      ไม่พบรายชื่อผู้จำหน่าย
                    </TableCell>
                  </TableRow>
                ) : (
                  vendorModalList.map((v) => (
                    <TableRow
                      key={v.code}
                      onClick={() => {
                        setVendorCode(v.code)
                        setVendorName(v.name)
                        setVendorAddress(v.address || "")
                        setIsVendorModalOpen(false)
                      }}
                      className="cursor-pointer hover:bg-rose-50/60 dark:hover:bg-rose-950/30"
                    >
                      <TableCell className="font-mono font-bold text-rose-700 dark:text-rose-400">
                        {v.code}
                      </TableCell>
                      <TableCell>{v.name}</TableCell>
                      <TableCell className="text-center">
                        <Button size="sm" variant="ghost" className="h-6 text-xs text-rose-600">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <DialogFooter className="p-3 border-t">
            <Button variant="outline" size="sm" onClick={() => setIsVendorModalOpen(false)}>
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 5: COMPANY SEARCH (CTLCMP) ──────────────────────────────────────── */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-rose-600" />
              เลือกรหัสบริษัท (Company Code — CTLCMP)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {companies.map((c) => (
              <button
                key={c.code}
                onClick={() => {
                  setCompanyCode(c.code)
                  setIsCompanyModalOpen(false)
                }}
                className={`w-full p-3 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                  companyCode === c.code
                    ? "border-rose-500 bg-rose-50/50 dark:bg-rose-950/20 font-bold text-rose-700 dark:text-rose-400"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm">{c.code}</span>
                  <span>{c.name}</span>
                </div>
                {companyCode === c.code && <Check className="h-4 w-4 text-rose-600" />}
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsCompanyModalOpen(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── MODAL 6: BRANCH SEARCH (CTLBRN) ───────────────────────────────────────── */}
      <Dialog open={isBranchModalOpen} onOpenChange={setIsBranchModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-rose-600" />
              เลือกรหัสสาขา (Branch Code — CTLBRN)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {branches.map((b) => (
              <button
                key={b.code}
                onClick={() => {
                  setBranchCode(b.code)
                  setIsBranchModalOpen(false)
                }}
                className={`w-full p-3 rounded-lg border text-left flex items-center justify-between text-xs transition-colors ${
                  branchCode === b.code
                    ? "border-rose-500 bg-rose-50/50 dark:bg-rose-950/20 font-bold text-rose-700 dark:text-rose-400"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm">{b.code}</span>
                  <span>{b.name}</span>
                </div>
                {branchCode === b.code && <Check className="h-4 w-4 text-rose-600" />}
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsBranchModalOpen(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
