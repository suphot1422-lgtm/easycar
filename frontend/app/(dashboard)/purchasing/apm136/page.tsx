"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Wrench,
  Search,
  RefreshCw,
  Printer,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  ArrowLeft,
  ShoppingCart,
  Building2,
  Calendar,
  Layers,
  Clock,
  Eye,
  Plus,
  Trash2,
  AlertCircle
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
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getCurrentPeriodGL(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

// ── Types ─────────────────────────────────────────────────────────────

interface APM136OrderRow {
  status: string
  company_code: string
  branch_code: string
  department_code: string
  po_doc_code: string
  po_no: number
  seq_no: number
  po_date: number
  po_date_formatted: string
  vendor_code: string
  vendor_name: string
  chassis_no: string
  product_code: string
  product_name: string
  engine_no: string
  warehouse_code: string
  ordered_qty: number
  received_qty: number
  unit_cost: number
  total_amount: number
  receipt_flag: string
  receipt_no: number | null
  actual_receipt_date: number | null
  receipt_date_formatted: string
  invoice_no: string
  expense_category: string
  is_received: boolean
  item_count?: number
}

interface SubfileOrderItem {
  po_no: number
  seq_no: number
  po_no_display: string
  po_date: number
  po_date_formatted: string
  product_code: string
  chassis_no: string
  engine_no: string
  unit_cost: number
  whs: string
  vendor_code: string
  vendor_name: string
  selected?: boolean
}

interface VoucherDetail {
  receipt_no: number
  receipt_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  vendor_code: string
  vendor_name: string
  invoice_no: string
  invoice_date_formatted: string
  total_cost: number
  vat_amount: number
  net_amount: number
  items: Array<{
    seq_no: number
    po_no: number
    po_no_display: string
    po_date_formatted: string
    product_code: string
    product_name?: string
    chassis_no: string
    engine_no: string
    unit_cost: number
    whs: string
  }>
}

export default function APM136Page() {
  const router = useRouter()

  // ── Mode: Default to "list" as the first screen (ภาพที่ 1) ──
  const [viewMode, setViewMode] = useState<"detail" | "list">("list")
  const [isEditMode, setIsEditMode] = useState<boolean>(false)

  // ── Detail / Issue R.V. Form State (ภาพที่ 2) ──
  const [periodGL, setPeriodGL] = useState<string>(getCurrentPeriodGL())
  const [formCompany, setFormCompany] = useState<string>("99")
  const [formBranch, setFormBranch] = useState<string>("00")
  const [formDeptCode, setFormDeptCode] = useState<string>("01")
  const [formServiceType, setFormServiceType] = useState<"1" | "2">("1") // 1: พ่นกันสนิม, 2: ล้างรถ
  const [formReceiptNo, setFormReceiptNo] = useState<number>(100001)
  const [formReceiptDate, setFormReceiptDate] = useState<string>(getTodayAS400Date())
  const [formVendorCode, setFormVendorCode] = useState<string>("74194")
  const [formVendorName, setFormVendorName] = useState<string>("พัฒน์ยศ อินเตอร์เทรด บจก.")
  const [formContactPerson, setFormContactPerson] = useState<string>("")
  const [formTaxInvoiceNo, setFormTaxInvoiceNo] = useState<string>("")
  const [formTaxInvoiceDate, setFormTaxInvoiceDate] = useState<string>(getTodayAS400Date())
  const [formWarehouse, setFormWarehouse] = useState<string>("W01")
  const [formInvoiceAmount, setFormInvoiceAmount] = useState<number>(0.0)
  const [formVatIncluded, setFormVatIncluded] = useState<string>("E") // E: Exclude, I: Include, N: No VAT
  const [formVatType, setFormVatType] = useState<string>("1") // 1: ปกติ, 2: ไม่ถึงกำหนด, 3: ต้องห้าม
  const [formVatRate, setFormVatRate] = useState<number>(7.0)
  const [formVatAmount, setFormVatAmount] = useState<number>(0.0)
  const [formNotes, setFormNotes] = useState<string>("")
  const [isVatAutoCalculated, setIsVatAutoCalculated] = useState<boolean>(true)

  // Subfile Orders (SCRN03 / SFL03) — Starts completely empty on create per user requirement
  const [subfileOrders, setSubfileOrders] = useState<SubfileOrderItem[]>([])
  const [selectedRRNs, setSelectedRRNs] = useState<Record<number, boolean>>({}) // key: po_no
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false)
  const [itemSearchText, setItemSearchText] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)

  // ── List View States (ภาพที่ 1) ──
  const [loadingList, setLoadingList] = useState(false)
  const [ordersList, setOrdersList] = useState<APM136OrderRow[]>([])
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedOrderItem, setSelectedOrderItem] = useState<APM136OrderRow | null>(null)
  const [listSummary, setListSummary] = useState({
    total_orders: 0,
    pending_count: 0,
    received_count: 0,
    total_amount: 0,
    pending_amount: 0,
    received_amount: 0,
  })

  // List Filters (Standard OpSoft)
  const [filterExpenseType, setFilterExpenseType] = useState<string>("ALL")
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDepartment, setFilterDepartment] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // List Pagination (10 rows per page per Rule 12)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Modals
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState<boolean>(false)
  const [activeVoucher, setActiveVoucher] = useState<VoucherDetail | null>(null)
  const [isVendorModalOpen, setIsVendorModalOpen] = useState<boolean>(false)
  const [vendorSearch, setVendorSearch] = useState<string>("")
  const [vendorList, setVendorList] = useState<Array<{ vendor_code: string; vendor_name_th: string }>>([
    { vendor_code: "74194", vendor_name_th: "พัฒน์ยศ อินเตอร์เทรด บจก." },
    { vendor_code: "74284", vendor_name_th: "สหชัย คาร์แคร์ บจก." },
    { vendor_code: "40003", vendor_name_th: "วิริยะประกันภัย บมจ." },
    { vendor_code: "74326", vendor_name_th: "เอ็น.เอ.ที.ที. โฮลดิ้ง บจก." },
    { vendor_code: "84077", vendor_name_th: "อีซูซุระยอง บจก." }
  ])

  // ── Auto-Vendor defaulting according to Service Type (AS/400 logic) ──
  useEffect(() => {
    if (!isEditMode) {
      if (formServiceType === "1") {
        setFormVendorCode("74194")
        setFormVendorName("พัฒน์ยศ อินเตอร์เทรด บจก.")
      } else {
        setFormVendorCode("74284")
        setFormVendorName("สหชัย คาร์แคร์ บจก.")
      }
    }
  }, [formServiceType, isEditMode])

  // ── Auto-Calculate VAT 7% when Invoice Amount changes ──
  useEffect(() => {
    if (isVatAutoCalculated) {
      if (formVatIncluded === "N") {
        setFormVatAmount(0.0)
      } else if (formVatIncluded === "I") {
        const vat = Math.round((formInvoiceAmount * 7 / 107) * 100) / 100
        setFormVatAmount(vat)
      } else {
        const vat = Math.round((formInvoiceAmount * 0.07) * 100) / 100
        setFormVatAmount(vat)
      }
    }
  }, [formInvoiceAmount, formVatIncluded, isVatAutoCalculated])

  // ── Fetch Next Receipt No for Create Mode ──
  const fetchNextReceiptNo = useCallback(async () => {
    try {
      const parts = periodGL.split("/")
      const m = parts.length === 2 ? parseInt(parts[0], 10) : 10
      const y = parts.length === 2 ? parseInt(parts[1], 10) : 26
      const res = await fetch(`${API_BASE}/api/purchasing/apm136/next-receipt-no?company_code=${formCompany}&branch_code=${formBranch}&month=${m}&year=${y}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.next_receipt_no) {
          setFormReceiptNo(json.next_receipt_no)
        }
      }
    } catch (err) {
      console.error("Error fetching next receipt no:", err)
    }
  }, [formCompany, formBranch, periodGL])

  // ── Fetch Subfile Pending POs (Only called when user enters invoice/amount and clicks search) ──
  const fetchSubfileOrders = useCallback(async () => {
    if (!formTaxInvoiceNo.trim()) {
      alert("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษี ก่อนดึงรายการ")
      return
    }
    if (formInvoiceAmount <= 0) {
      alert("กรุณาระบุมูลค่าใบส่งของ (Amount) ที่จะตัดให้มากกว่า 0.00")
      return
    }

    setLoadingOrders(true)
    try {
      const params = new URLSearchParams()
      params.append("company_code", formCompany)
      params.append("branch_code", formBranch)
      params.append("dept_code", formDeptCode)
      params.append("service_type", formServiceType)
      if (formVendorCode) params.append("vendor_code", formVendorCode)

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/subfile-orders?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.orders)) {
          setSubfileOrders(json.orders)
          // Do NOT auto select all! User chooses which cars are on this invoice per AS/400 SFL03
          setSelectedRRNs({})
        }
      }
    } catch (err) {
      console.error("Error fetching subfile orders:", err)
    } finally {
      setLoadingOrders(false)
    }
  }, [formCompany, formBranch, formDeptCode, formServiceType, formVendorCode, formTaxInvoiceNo, formInvoiceAmount])

  // ── Fetch List of Orders / Receipts ──
  const fetchOrdersList = useCallback(async () => {
    setLoadingList(true)
    try {
      const params = new URLSearchParams()
      params.append("expense_type", filterExpenseType)
      params.append("receipt_status", filterStatus)
      params.append("company_code", filterCompany)
      params.append("branch_code", filterBranch)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/orders?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.orders)) {
          setOrdersList(json.orders)
          if (json.summary) {
            setListSummary(json.summary)
          }
        }
      }
    } catch (err) {
      console.error("Error fetching APM136 orders list:", err)
    } finally {
      setLoadingList(false)
    }
  }, [filterExpenseType, filterStatus, filterCompany, filterBranch, filterDateFrom, filterDateTo, filterSearch])

  // Initial Load on Component Mount: Load List View first (ภาพที่ 1)
  useEffect(() => {
    fetchOrdersList()
  }, [fetchOrdersList])

  // ── Open Create Form (F1): Clean blank form, NO items preloaded in bottom section ──
  const handleOpenCreate = () => {
    setIsEditMode(false)
    fetchNextReceiptNo()
    setFormTaxInvoiceNo("")
    setFormTaxInvoiceDate(getTodayAS400Date())
    setFormInvoiceAmount(0.0)
    setFormVatAmount(0.0)
    setFormContactPerson("")
    setFormNotes("")
    setSelectedRRNs({})
    setSubfileOrders([]) // CRITICAL: Table starts completely empty per user requirement
    setViewMode("detail")
  }

  // ── Return to List View (ภาพที่ 1) ──
  const handleReturnToList = () => {
    fetchOrdersList()
    setViewMode("list")
  }

  // ── Calculations for Detail View ──
  const costAmountSum = useMemo(() => {
    let sum = 0
    subfileOrders.forEach(o => {
      if (selectedRRNs[o.po_no]) {
        sum += o.unit_cost
      }
    })
    return sum
  }, [subfileOrders, selectedRRNs])

  const balanceLeft = useMemo(() => {
    return Math.round((formInvoiceAmount - costAmountSum) * 100) / 100
  }, [formInvoiceAmount, costAmountSum])

  const selectedCount = useMemo(() => {
    return Object.values(selectedRRNs).filter(Boolean).length
  }, [selectedRRNs])

  const displayedSubfileOrders = useMemo(() => {
    if (!itemSearchText.trim()) return subfileOrders
    const q = itemSearchText.toLowerCase()
    return subfileOrders.filter(o =>
      String(o.po_no).includes(q) ||
      o.po_no_display.toLowerCase().includes(q) ||
      o.chassis_no.toLowerCase().includes(q) ||
      o.product_code.toLowerCase().includes(q) ||
      o.engine_no.toLowerCase().includes(q)
    )
  }, [subfileOrders, itemSearchText])

  const toggleSelectOrder = (poNo: number) => {
    setSelectedRRNs(prev => ({
      ...prev,
      [poNo]: !prev[poNo]
    }))
  }

  const handleSelectAllSubfile = () => {
    const next: Record<number, boolean> = {}
    displayedSubfileOrders.forEach(o => {
      next[o.po_no] = true
    })
    setSelectedRRNs(next)
  }

  const handleDeselectAllSubfile = () => {
    setSelectedRRNs({})
  }

  // Quick adjust: sets formInvoiceAmount = costAmountSum (F09 Adjust Amount)
  const handleApplyQuickMatch = () => {
    if (costAmountSum > 0) {
      setFormInvoiceAmount(costAmountSum)
    }
  }

  // ── Save Issue R.V. / Update Receipt ──
  const handleSaveIssueRV = async () => {
    if (!formTaxInvoiceNo.trim()) {
      alert("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษี")
      return
    }

    if (isEditMode) {
      setSubmitting(true)
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm136/receipts/${formReceiptNo}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company_code: formCompany,
            branch_code: formBranch,
            invoice_no: formTaxInvoiceNo,
            invoice_date: formTaxInvoiceDate,
            receipt_date: formReceiptDate
          })
        })
        if (res.ok) {
          const json = await res.json()
          if (json.success) {
            alert(`บันทึกการแก้ไขใบรับของ #${formReceiptNo} เรียบร้อยแล้ว`)
            handleReturnToList()
            return
          } else {
            alert(`เกิดข้อผิดพลาด: ${json.detail || "ไม่สามารถบันทึกได้"}`)
            return
          }
        } else {
          const errJson = await res.json()
          alert(`เกิดข้อผิดพลาด: ${errJson.detail || "ไม่สามารถบันทึกได้"}`)
          return
        }
      } catch (err) {
        console.error("Error updating receipt:", err)
        alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (formInvoiceAmount <= 0) {
      alert("กรุณาระบุมูลค่าใบกำกับภาษี (Amount) มากกว่า 0.00")
      return
    }
    if (selectedCount === 0) {
      alert("กรุณาเลือกรายการใบสั่งซื้ออย่างน้อย 1 รายการเพื่อออกใบรับของ")
      return
    }
    if (balanceLeft !== 0) {
      const confirmProceed = confirm(
        `คำเตือน: ยอดเงินไม่ตรงกัน มีส่วนต่าง ${formatCurrency(balanceLeft)} บาท!\nต้องการบันทึกออกใบรับของหรือไม่?`
      )
      if (!confirmProceed) return
    }

    setSubmitting(true)
    try {
      const selectedOrdersPayload = subfileOrders
        .filter(o => selectedRRNs[o.po_no])
        .map(o => ({
          po_no: o.po_no,
          seq_no: o.seq_no,
          unit_cost: o.unit_cost,
          product_code: o.product_code,
          chassis_no: o.chassis_no,
          engine_no: o.engine_no,
          whs: o.whs
        }))

      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        dept_code: formDeptCode,
        department_code: formDeptCode,
        service_type: formServiceType,
        receipt_no: formReceiptNo,
        receipt_date: formReceiptDate,
        vendor_code: formVendorCode,
        invoice_no: formTaxInvoiceNo,
        invoice_date: formTaxInvoiceDate,
        invoice_amount: formInvoiceAmount,
        vat_amount: formVatAmount,
        period_gl: periodGL,
        items: selectedOrdersPayload,
        selected_orders: selectedOrdersPayload
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/issue-rv`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        const json = await res.json()
        if (json.success) {
          const voucher: VoucherDetail = {
            receipt_no: json.receipt_no,
            receipt_date_formatted: formReceiptDate,
            company_code: formCompany,
            branch_code: formBranch,
            department_code: formDeptCode,
            vendor_code: formVendorCode,
            vendor_name: formVendorName,
            invoice_no: formTaxInvoiceNo,
            invoice_date_formatted: formTaxInvoiceDate,
            total_cost: costAmountSum,
            vat_amount: formVatAmount,
            net_amount: formInvoiceAmount + formVatAmount,
            items: selectedOrdersPayload.map((o, idx) => ({
              seq_no: idx + 1,
              po_no: o.po_no,
              po_no_display: `502-${String(o.po_no).padStart(5, "0")}`,
              po_date_formatted: formReceiptDate,
              product_code: o.product_code,
              product_name: formServiceType === "1" ? "ค่าพ่นกันสนิม" : "ค่าล้างรถ",
              chassis_no: o.chassis_no,
              engine_no: o.engine_no,
              unit_cost: o.unit_cost,
              whs: o.whs
            }))
          }
          setActiveVoucher(voucher)
          setIsVoucherModalOpen(true)
          handleReturnToList()
        } else {
          alert(`เกิดข้อผิดพลาด: ${json.detail || "ไม่สามารถบันทึกได้"}`)
        }
      } else {
        const errJson = await res.json()
        alert(`เกิดข้อผิดพลาด: ${errJson.detail || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (err) {
      console.error("Error issuing R.V.:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Open Detail / Edit on Row Double-Click or F5 ──
  const handleOpenDetail = async (item: APM136OrderRow) => {
    if (item.receipt_no) {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm136/reprint?company_code=${item.company_code}&branch_code=${item.branch_code}&receipt_no=${item.receipt_no}`)
        if (res.ok) {
          const json = await res.json()
          if (json.success) {
            setIsEditMode(true)
            setFormCompany(json.company_code || item.company_code || "99")
            setFormBranch(json.branch_code || item.branch_code || "00")
            setFormDeptCode(json.department_code || item.department_code || "01")
            setFormReceiptNo(json.receipt_no || item.receipt_no)
            setFormReceiptDate(json.receipt_date_formatted || item.receipt_date_formatted || getTodayAS400Date())
            setFormVendorCode(json.vendor_code || item.vendor_code)
            setFormVendorName(json.vendor_name || item.vendor_name)
            setFormTaxInvoiceNo(json.invoice_no || item.invoice_no || "")
            setFormTaxInvoiceDate(json.invoice_date_formatted || getTodayAS400Date())
            setFormInvoiceAmount(json.total_cost ?? item.unit_cost ?? 0.0)
            setFormVatAmount(json.vat_amount ?? (Math.round((item.unit_cost || 0) * 0.07 * 100) / 100))
            setFormServiceType(item.vendor_code === "74284" ? "2" : "1")

            const mappedItems: SubfileOrderItem[] = (json.items || []).map((it: any, idx: number) => ({
              rrn: idx + 1,
              po_no: it.po_no,
              seq_no: it.seq_no || idx + 1,
              po_no_display: it.po_no_display || String(it.po_no),
              po_date: 0,
              po_date_formatted: it.po_date_formatted || "-",
              product_code: it.product_code || "",
              chassis_no: it.chassis_no || "",
              engine_no: it.engine_no || "",
              unit_cost: it.unit_cost || 0,
              whs: it.whs || "W01",
              vendor_code: json.vendor_code || item.vendor_code,
              vendor_name: json.vendor_name || item.vendor_name,
              selected: true
            }))

            const sel: Record<number, boolean> = {}
            mappedItems.forEach(mi => {
              sel[mi.po_no] = true
            })
            setSelectedRRNs(sel)
            setSubfileOrders(mappedItems)

            setActiveVoucher({
              receipt_no: json.receipt_no,
              receipt_date_formatted: json.receipt_date_formatted,
              company_code: json.company_code,
              branch_code: json.branch_code,
              department_code: json.department_code,
              vendor_code: json.vendor_code,
              vendor_name: json.vendor_name,
              invoice_no: json.invoice_no,
              invoice_date_formatted: json.invoice_date_formatted,
              total_cost: json.total_cost,
              vat_amount: json.vat_amount,
              net_amount: json.net_amount,
              items: json.items || []
            })
            setViewMode("detail")
            return
          }
        }
      } catch (err) {
        console.error("Error loading receipt details:", err)
      }
    }

    // If pending, load form pre-filtered
    setIsEditMode(false)
    setFormCompany(item.company_code || "99")
    setFormBranch(item.branch_code || "00")
    setFormDeptCode(item.department_code || "01")
    setFormServiceType(item.vendor_code === "74284" ? "2" : "1")
    setFormVendorCode(item.vendor_code)
    setFormVendorName(item.vendor_name)
    setFormTaxInvoiceNo(item.invoice_no || "")
    setFormInvoiceAmount(item.unit_cost || 0.0)
    fetchNextReceiptNo()
    setSubfileOrders([])
    setSelectedRRNs({})
    setViewMode("detail")
  }

  // ── Export List to Excel (.csv) ──
  const handleExportCsv = () => {
    const headers = [
      "ลำดับ",
      "สถานะ",
      "ประเภทใบรับ",
      "เลขที่ใบรับของ",
      "วันที่รับของ",
      "เลขที่ใบสั่งซื้อ/กำกับ",
      "รหัสผู้จำหน่าย",
      "ชื่อผู้จำหน่าย / เจ้าหนี้",
      "แชสซี / ตัวถัง",
      "มูลค่าก่อนภาษี",
      "ภาษีมูลค่าเพิ่ม (7%)",
      "ยอดรวมสุทธิ"
    ]

    const rows = ordersList.map((item, idx) => [
      idx + 1,
      item.status === "A" ? "ปกติ" : "ยกเลิก",
      item.expense_category,
      item.receipt_no ? String(item.receipt_no) : "-",
      item.receipt_date_formatted || "-",
      item.invoice_no || `502-${String(item.po_no).padStart(5, "0")}`,
      item.vendor_code,
      item.vendor_name,
      item.chassis_no || "-",
      item.unit_cost,
      Math.round(item.unit_cost * 0.07 * 100) / 100,
      Math.round(item.unit_cost * 1.07 * 100) / 100
    ])

    exportReportToExcel({
      reportCode: "APM136",
      reportTitle: "รายงานใบรับสินค้าค่าพ่นกันสนิมและค่าล้างรถ (Rustproofing & Car Wash Receipt)",
      params: {
        "ประเภทบริการ": filterExpenseType === "1" ? "ค่าพ่นกันสนิม" : filterExpenseType === "2" ? "ค่าล้างรถ" : "ทั้งหมด",
        "บริษัท": filterCompany === "99" ? "99 — บ.ระยองอีซูซุเซลส์ จก." : filterCompany,
        "สาขา": filterBranch === "00" ? "00 — สำนักงานใหญ่" : filterBranch,
        "สถานะ": filterStatus === "PENDING" ? "รอออกใบรับ" : filterStatus === "RECEIVED" ? "ออกใบรับแล้ว" : "ทั้งหมด",
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${ordersList.length} รายการ`,
        "ยอดเงินรับรวมทั้งสิ้น": `${formatCurrency(listSummary.received_amount || 0)} บาท`
      }
    })
  }

  // Keyboard Shortcuts: F1, F2, F3, F5, F9, F12, Enter
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F2") {
        if (viewMode === "detail") {
          e.preventDefault()
          setIsVendorModalOpen(true)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        // CRITICAL: If in detail mode, F3 MUST return to List Screen (ภาพที่ 1) per user instruction!
        if (viewMode === "detail") {
          handleReturnToList()
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F5") {
        if (viewMode === "list") {
          e.preventDefault()
          if (selectedOrderItem) {
            handleOpenDetail(selectedOrderItem)
          } else {
            fetchOrdersList()
          }
        }
      } else if (e.key === "F9") {
        if (viewMode === "detail") {
          e.preventDefault()
          handleApplyQuickMatch()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          handleReturnToList()
        } else {
          fetchOrdersList()
        }
      } else if (e.key === "Enter" && !e.shiftKey) {
        if (viewMode === "detail") {
          if (subfileOrders.length === 0) {
            e.preventDefault()
            fetchSubfileOrders()
          } else if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleSaveIssueRV()
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedOrderItem, costAmountSum, formTaxInvoiceNo, formInvoiceAmount, subfileOrders.length, fetchOrdersList, fetchSubfileOrders, router])

  // Pagination Slice
  const totalPages = Math.max(1, Math.ceil(ordersList.length / pageSize))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return ordersList.slice(start, start + pageSize)
  }, [ordersList, page, pageSize])

  return (
    <div className={`flex flex-col ${viewMode === "list" ? "h-full overflow-hidden" : "min-h-screen pb-24"} bg-slate-50 dark:bg-slate-950 font-sans`}>
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกตัดรับใบสั่งซื้อ (Detail / Issue R.V. Entry Form matching ภาพที่ 2)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-4">
          
          {/* Top Bar with Return Action (Zero-Action Header per Rule 10) */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                ย้อนกลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {isEditMode ? `ดู/แก้ไขใบรับสินค้า #${formReceiptNo}` : "บันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ / ตัดรับค่าพ่นกันสนิม-ล้างรถ (Non-PO Goods Receipt)"}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono text-rose-600 bg-rose-500/10 border-rose-500/30">
                  APM136
                </Badge>
                {isEditMode && (
                  <Badge variant="outline" className="text-[11px] font-semibold text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400">
                    โหมดดูเอกสารเดิม #{formReceiptNo}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Form Header Box 1: AS/400 BIKPT1 / BIKOM4 matching ภาพที่ 2 */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-rose-600" />
                <span>1. ข้อมูลหัวเอกสารและใบส่งของ / ใบกำกับภาษี (AS/400 BIKPT1)</span>
              </div>
              <span className="text-slate-500 font-normal text-[11px]">
                {isEditMode
                  ? "* ข้อมูลจากใบรับสินค้าเดิมที่บันทึกแล้ว สามารถแก้ไขเลขที่/วันที่ใบส่งของ หรือพิมพ์เอกสารได้"
                  : "* ระบุเลขที่ใบส่งของและยอดเงินที่จะตัด แล้วกด \"ดึงรายการที่จะตัด\""}
              </span>
            </div>

            {/* Row 1: Document / Company / Branch / Dept / Receipt No / Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. รหัสเอกสารรับ */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสเอกสารรับ <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled
                  value="614"
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none"
                >
                  <option value="614">614 — รับอุปกรณ์/พิเศษ (Non-PO)</option>
                </select>
              </div>

              {/* 2. รหัสบริษัท */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสบริษัท <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — บ.อีซูซุอันดามันเซลส์ จก.</option>
                </select>
              </div>

              {/* 3. รหัสสาขา */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสสาขา <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formBranch}
                  onChange={(e) => setFormBranch(e.target.value)}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                </select>
              </div>

              {/* 4. แผนก */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  แผนก <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formDeptCode}
                  onChange={(e) => setFormDeptCode(e.target.value)}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="01">01 — แผนกจัดซื้อ/คลัง</option>
                  <option value="10">10 — แผนกขาย</option>
                  <option value="20">20 — แผนกบริการ</option>
                </select>
              </div>

              {/* 5. เลขที่ใบรับของ */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                    เลขที่ใบรับของ
                  </label>
                  <span className={`text-[10px] font-normal ${isEditMode ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-blue-600 dark:text-blue-400"}`}>
                    {isEditMode ? "(เอกสารเดิม)" : "(ระบบรันอัตโนมัติ)"}
                  </span>
                </div>
                <Input
                  disabled
                  value={formReceiptNo ? String(formReceiptNo) : "(ระบบรันอัตโนมัติ)"}
                  className={`h-7 text-xs font-mono font-bold ${
                    isEditMode
                      ? "text-red-700 dark:text-red-400 bg-red-50/40 border-red-300 dark:border-red-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : "bg-slate-50 dark:bg-slate-800/60 text-blue-600 dark:text-blue-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  }`}
                />
              </div>

              {/* 6. วันที่รับของ */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  วันที่รับของ (DD/MM/YY)
                </label>
                <AS400DatePicker
                  value={formReceiptDate}
                  onChange={(v) => setFormReceiptDate(v)}
                  placeholder="DD/MM/YY"
                />
              </div>
            </div>

            {/* Row 2: ผู้จำหน่าย / บุคคลติดต่อ / เลขที่ใบส่งของ / วันที่ใบส่งของ / คลังรับสินค้า */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* 7. ผู้จำหน่าย / เจ้าหนี้ */}
              <div className="sm:col-span-2 md:col-span-2 lg:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                    ผู้จำหน่าย / เจ้าหนี้ <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsVendorModalOpen(true)}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <Search className="w-3 h-3" /> ค้นหาผู้ขาย (F2)
                  </button>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={formVendorCode}
                    onChange={(e) => setFormVendorCode(e.target.value)}
                    maxLength={5}
                    className="w-20 h-7 font-mono text-xs font-bold bg-white dark:bg-slate-800"
                  />
                  <Input
                    disabled
                    value={formVendorName}
                    className="flex-1 h-7 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              {/* 8. บุคคลติดต่อ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">บุคคลติดต่อ</label>
                <Input
                  maxLength={20}
                  value={formContactPerson}
                  onChange={(e) => setFormContactPerson(e.target.value)}
                  className="h-7 text-xs bg-white dark:bg-slate-800"
                />
              </div>

              {/* 9. เลขที่ใบส่งของ / ใบกำกับ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  เลขที่ใบส่งของ / ใบกำกับ <span className="text-rose-500">*</span>
                </label>
                <Input
                  maxLength={15}
                  value={formTaxInvoiceNo}
                  onChange={(e) => setFormTaxInvoiceNo(e.target.value)}
                  className="h-7 font-mono text-xs"
                />
              </div>

              {/* 10. วันที่ใบส่งของ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  วันที่ใบส่งของ
                </label>
                <AS400DatePicker
                  value={formTaxInvoiceDate}
                  onChange={(v) => setFormTaxInvoiceDate(v)}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* 11. คลังรับสินค้า */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  คลังรับสินค้า
                </label>
                <select
                  value={formWarehouse}
                  onChange={(e) => setFormWarehouse(e.target.value)}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="W01">W01 — สินค้าหลัก</option>
                  <option value="W00">W00 — คลังหลัก</option>
                  <option value="GD1">GD1 — อู่บริการ</option>
                </select>
              </div>
            </div>

            {/* Row 3: ประเภทบริการ / มูลค่าใบส่งของ / การคิดภาษี / ภาษีมูลค่าเพิ่ม / หมายเหตุ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* 12. ประเภทบริการ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  ประเภทบริการ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formServiceType}
                  onChange={(e) => {
                    const val = e.target.value as "1" | "2"
                    setFormServiceType(val)
                  }}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="1">1 — ค่าพ่นกันสนิม (Rustproofing)</option>
                  <option value="2">2 — ค่าล้างรถ (Car Wash)</option>
                </select>
              </div>

              {/* 13. มูลค่าใบส่งของ (Amount) ที่จะตัด */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  มูลค่าใบส่งของ (Amount) <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={formInvoiceAmount}
                  onChange={(e) => setFormInvoiceAmount(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-7 font-mono text-xs text-right font-bold"
                />
              </div>

              {/* 14. การคิดภาษี / ประเภท */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs truncate">
                  การคิดภาษี / ประเภท
                </label>
                <div className="flex gap-1.5 items-center">
                  <select
                    value={formVatIncluded}
                    onChange={(e) => {
                      setFormVatIncluded(e.target.value)
                      if (e.target.value === "N") {
                        setFormVatRate(0)
                        setFormVatAmount(0)
                      } else {
                        setFormVatRate(7)
                      }
                    }}
                    className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <option value="E">แยกภาษี (Exclude)</option>
                    <option value="I">รวมภาษี (Include)</option>
                    <option value="N">ไม่มีภาษี (No VAT)</option>
                  </select>
                  <select
                    value={formVatType}
                    onChange={(e) => setFormVatType(e.target.value)}
                    className="w-20 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                    title="ประเภทภาษี: 1-ปกติ, 2-ไม่ถึงกำหนด, 3-ต้องห้าม"
                  >
                    <option value="1">1 — ปกติ</option>
                    <option value="2">2 — ไม่ถึงกำหนด</option>
                    <option value="3">3 — ต้องห้าม</option>
                  </select>
                </div>
              </div>

              {/* 15. ภาษีมูลค่าเพิ่ม (7%) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                    ภาษีมูลค่าเพิ่ม ({formVatRate}%)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsVatAutoCalculated(!isVatAutoCalculated)}
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {isVatAutoCalculated ? "แก้ไขเอง" : "ออโต้"}
                  </button>
                </div>
                <Input
                  type="number"
                  step="0.01"
                  disabled={isVatAutoCalculated}
                  value={formVatAmount}
                  onChange={(e) => setFormVatAmount(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-7 font-mono text-xs text-right font-bold bg-white dark:bg-slate-800"
                />
              </div>

              {/* 16. หมายเหตุ */}
              <div className="sm:col-span-2 md:col-span-2 lg:col-span-2">
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  หมายเหตุ (Note Description)
                </label>
                <Input
                  maxLength={50}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="h-7 text-xs bg-white dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Section 2: รายการสินค้าในใบรับ / รายการใบสั่งซื้อที่เลือกตัดรับ matching ภาพที่ 2 */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden flex flex-col">
            {/* Action & Search Bar above Table */}
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  2. รายการสินค้าในใบรับ (Items in Goods Receipt)
                </span>
                <Badge variant="outline" className="font-mono text-xs">
                  {subfileOrders.length} รายการ (เลือกแล้ว {selectedCount} รายการ)
                </Badge>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Search / Fetch Trigger */}
                <Button
                  size="sm"
                  type="button"
                  onClick={fetchSubfileOrders}
                  disabled={loadingOrders}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-7 px-3 flex items-center gap-1.5 font-medium shadow-xs"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{loadingOrders ? "กำลังดึงรายการ..." : "ดึงรายการที่จะตัด (Enter)"}</span>
                </Button>

                {subfileOrders.length > 0 && (
                  <>
                    <div className="flex items-center gap-1.5 ml-2">
                      <span className="text-slate-600 dark:text-slate-400">ค้นหา:</span>
                      <Input
                        value={itemSearchText}
                        onChange={(e) => setItemSearchText(e.target.value)}
                        className="h-7 text-xs w-40 bg-white dark:bg-slate-900 border-slate-300"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={handleSelectAllSubfile}
                      className="text-xs h-7 px-2.5"
                    >
                      เลือกทั้งหมด
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={handleDeselectAllSubfile}
                      className="text-xs h-7 px-2.5"
                    >
                      ยกเลิกการเลือก
                    </Button>
                    <Button
                      size="sm"
                      type="button"
                      onClick={handleApplyQuickMatch}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium"
                    >
                      <span>+ ปรับยอดเงิน (F09)</span>
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Subfile Line Items Table matching ภาพที่ 2 layout */}
            <div className="overflow-x-auto">
              <Table className="w-full">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-10 text-center px-1 py-1.5 text-[11px]">ลำดับ</TableHead>
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">เลือก (S)</TableHead>
                    <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px]">เลขที่ PO (P/O No.)</TableHead>
                    <TableHead className="w-24 text-center px-1 py-1.5 text-[11px]">วันที่สั่งซื้อ (Date)</TableHead>
                    <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px]">รหัสสินค้า (Product)</TableHead>
                    <TableHead className="w-40 text-center px-2 py-1.5 text-[11px]">คัสซี / เลขตัวถัง (Chassis)</TableHead>
                    <TableHead className="w-36 text-center px-2 py-1.5 text-[11px]">เลขเครื่องยนต์ (Engine)</TableHead>
                    <TableHead className="w-28 text-right px-2 py-1.5 text-[11px]">ราคาต่อหน่วย (Unit Cost)</TableHead>
                    <TableHead className="w-16 text-center px-1 py-1.5 text-[11px]">คลัง (Whs)</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {loadingOrders ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                        <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                        <span>กำลังโหลดรายการใบสั่งซื้อ...</span>
                      </TableCell>
                    </TableRow>
                  ) : subfileOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                          <span className="font-medium text-slate-500">
                            ยังไม่มีรายการ — กรุณาระบุเลขที่ใบส่งของและจำนวนเงินที่จะตัด แล้วกดปุ่ม &quot;ดึงรายการที่จะตัด&quot;
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            onClick={fetchSubfileOrders}
                            className="mt-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                          >
                            <Search className="w-3.5 h-3.5" /> ดึงรายการใบสั่งซื้อที่จะตัด
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : displayedSubfileOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-10 text-slate-400">
                        ไม่พบรายการใบสั่งซื้อที่ตรงกับคำค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    displayedSubfileOrders.map((line, idx) => {
                      const isChecked = !!selectedRRNs[line.po_no]

                      return (
                        <TableRow
                          key={`sfl-${line.po_no}`}
                          onClick={() => toggleSelectOrder(line.po_no)}
                          className={`cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                            isChecked
                              ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                              : "hover:bg-slate-50/70"
                          }`}
                        >
                          {/* 1. ลำดับ */}
                          <TableCell className="text-center font-mono text-slate-500 py-1 px-1">
                            {idx + 1}
                          </TableCell>

                          {/* 2. S (Selection indicator) */}
                          <TableCell className="text-center py-1 px-1">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOrder(line.po_no)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </TableCell>

                          {/* 3. เลขที่ PO */}
                          <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                            {line.po_no_display}
                          </TableCell>

                          {/* 4. วันที่สั่งซื้อ */}
                          <TableCell className="text-center font-mono py-1">
                            {line.po_date_formatted}
                          </TableCell>

                          {/* 5. รหัสสินค้า */}
                          <TableCell className="text-center font-mono py-1 font-semibold">
                            {line.product_code}
                          </TableCell>

                          {/* 6. คัสซี / เลขตัวถัง */}
                          <TableCell className="text-center font-mono py-1 font-medium text-slate-800 dark:text-slate-200">
                            {line.chassis_no || "-"}
                          </TableCell>

                          {/* 7. เลขเครื่องยนต์ */}
                          <TableCell className="text-center font-mono py-1 text-slate-600 dark:text-slate-400">
                            {line.engine_no || "-"}
                          </TableCell>

                          {/* 8. ราคาต่อหน่วย */}
                          <TableCell className="text-right font-mono font-bold py-1 text-slate-900 dark:text-slate-100">
                            {formatCurrency(line.unit_cost)}
                          </TableCell>

                          {/* 9. คลัง */}
                          <TableCell className="text-center font-mono py-1 text-muted-foreground">
                            {line.whs || "W00"}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Totals Summary Footer matching ภาพที่ 2 */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 p-4">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                {/* Thai Baht text on Left */}
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                  <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                    ( {thaiBahtText(formInvoiceAmount + formVatAmount)} )
                  </span>
                </div>

                {/* 4 Summary Boxes on Right matching ภาพที่ 2 */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full md:w-auto text-xs">
                  {/* 1. R.V. Amount */}
                  <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] text-slate-500">
                      มูลค่าใบส่งของ (R.V. Amount)
                    </span>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                      {formatCurrency(formInvoiceAmount)}
                    </span>
                  </div>

                  {/* 2. Cost Amount */}
                  <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] text-slate-500">ราคารวมตัดจ่าย (Cost Amount)</span>
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                      {formatCurrency(costAmountSum)}
                    </span>
                  </div>

                  {/* 3. Balance Left */}
                  <div className={`flex flex-col gap-0.5 p-2 rounded border text-right ${
                    formInvoiceAmount === 0 && selectedCount === 0
                      ? "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300"
                      : balanceLeft !== 0
                      ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300"
                      : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300"
                  }`}>
                    <span className={`text-[10px] font-bold ${
                      formInvoiceAmount === 0 && selectedCount === 0
                        ? "text-slate-500"
                        : balanceLeft !== 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}>
                      ส่วนต่าง (Balance Left)
                    </span>
                    <span className="font-mono font-black text-xs">
                      {formInvoiceAmount === 0 && selectedCount === 0
                        ? "ระบุยอดเงินใบส่งของ"
                        : balanceLeft === 0 && formInvoiceAmount > 0
                        ? "ตรงกันพอดี ( 0.00 )"
                        : balanceLeft > 0
                        ? `ขาดอีก ${formatCurrency(balanceLeft)}`
                        : `เกิน ${formatCurrency(Math.abs(balanceLeft))}`}
                    </span>
                  </div>

                  {/* 4. Total Net Amount */}
                  <div className="flex flex-col gap-0.5 p-2 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                    <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                    <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                      {formatCurrency(formInvoiceAmount + formVatAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STICKY FOOTER BAR FOR DETAIL MODE (ภาพที่ 2)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-4 text-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={handleReturnToList}
              className="h-8 text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              กลับหน้าเดิม
            </Button>
            <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
              Entry User : Admin : {formReceiptDate || "15/10/26"} | Edit User : - - : -
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isEditMode && activeVoucher && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setIsVoucherModalOpen(true)}
                className="h-8 text-xs gap-1.5 text-indigo-700 border-indigo-300 hover:bg-indigo-50 shrink-0"
              >
                <Printer className="h-3.5 w-3.5 text-indigo-600" /> พิมพ์เอกสาร (PDF)
              </Button>
            )}

            {!isEditMode && (
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={handleApplyQuickMatch}
                className="h-8 text-xs gap-1.5 text-purple-700 border-purple-300 hover:bg-purple-50"
              >
                F09 - ปรับยอดเงิน
              </Button>
            )}

            <Button
              size="sm"
              disabled={submitting || (!isEditMode && selectedCount === 0)}
              onClick={handleSaveIssueRV}
              className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-sm"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? "กำลังบันทึก..." : isEditMode ? "บันทึกการแก้ไข (Enter)" : "บันทึก (Enter)"}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleReturnToList}
              className="h-8 text-xs gap-1.5"
            >
              ยกเลิก
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleReturnToList}
              className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
            >
              ออก (F3)
            </Button>
          </div>
        </footer>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: หน้ารายการใบรับสินค้าค่าพ่นกันสนิม/ล้างรถ (List View matching ภาพที่ 1)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col flex-1 h-full overflow-hidden">
          {/* Header Bar */}
          <div className="bg-card border-b border-border px-4 py-2.5 flex items-center justify-between shadow-xs shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <Wrench className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm md:text-base font-bold text-foreground">
                    ใบรับสินค้าค่าพ่นกันสนิม/ล้างรถ (APM136 — Rustproofing & Car Wash Receipt)
                  </h1>
                  <Badge variant="outline" className="text-[11px] font-mono text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM136
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>ทั้งหมด {listSummary.total_orders || ordersList.length} รายการ</span>
                  <span>•</span>
                  <span>ยอดเงินรับรวมทั้งสิ้น <strong className="font-mono text-foreground">{formatCurrency(listSummary.received_amount || 0)}</strong> บาท</span>
                </div>
              </div>
            </div>
          </div>

          {/* Filter Bar (Standard OpSoft 2-Row Layout) */}
          <div className="bg-card border-b border-border p-3 px-4 shadow-xs space-y-2.5 text-xs shrink-0">
            {/* Row 1: ประเภทรับ, บริษัท, สาขา, แผนก */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              {/* ประเภทรับ */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภทรับ</span>
                <select
                  value={filterExpenseType}
                  onChange={(e) => { setFilterExpenseType(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="1">1 — ค่าพ่นกันสนิม (Rustproofing)</option>
                  <option value="2">2 — ค่าล้างรถ (Car Wash)</option>
                </select>
              </div>

              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — บ.อีซูซุอันดามันเซลส์ จก.</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={filterDepartment}
                  onChange={(e) => { setFilterDepartment(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  <option value="01">01 — แผนกรถยนต์</option>
                  <option value="02">02 — แผนกอะไหล่</option>
                  <option value="03">03 — แผนกบริการ</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงวันที่, สถานะ, และ ค้นหา */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่รับ</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                    placeholder="จาก วันที่"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                    placeholder="ถึง วันที่"
                  />
                </div>
                <div className="flex items-center gap-1.5 ml-2">
                  <span className="font-medium text-muted-foreground shrink-0">สถานะ</span>
                  <select
                    value={filterStatus}
                    onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
                    className="bg-background border border-border rounded px-2 py-1 text-xs text-foreground"
                  >
                    <option value="ALL">ทั้งหมด</option>
                    <option value="PENDING">รอออกใบรับ (Pending)</option>
                    <option value="RECEIVED">ออกใบรับแล้ว (Received)</option>
                  </select>
                </div>
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-28 font-medium text-muted-foreground text-right shrink-0">ค้นหาในตาราง</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => { setFilterSearch(e.target.value); setPage(1) }}
                    placeholder="เลขที่ PO, เลขที่ใบรับ, ผู้ขาย, สินค้า, แชสซี..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                {(filterExpenseType !== "ALL" || filterStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFilterExpenseType("ALL")
                      setFilterStatus("ALL")
                      setFilterDateFrom("")
                      setFilterDateTo("")
                      setFilterSearch("")
                      setPage(1)
                    }}
                    className="h-7 text-xs text-rose-600 hover:text-rose-700 px-2"
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Main Data Table (flex-1 overflow-auto) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-bold">ประเภทใบรับ</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">เลขที่ใบรับของ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่รับของ</TableHead>
                  <TableHead className="w-28 font-bold font-mono">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">หลังภาษี</TableHead>
                  <TableHead className="min-w-[140px] font-bold">หมายเหตุ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                        <span>กำลังดึงข้อมูลใบสั่งซื้อ/ใบรับของ APM136...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
                      ไม่พบข้อมูลใบรับสินค้าตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOrders.map((item, idx) => {
                    const isSelected = selectedOrderItem
                      ? (item.receipt_no && selectedOrderItem.receipt_no
                          ? item.receipt_no === selectedOrderItem.receipt_no && item.branch_code === selectedOrderItem.branch_code
                          : item.po_no === selectedOrderItem.po_no && item.seq_no === selectedOrderItem.seq_no)
                      : selectedOrderNo === item.po_no
                    const beforeVat = item.unit_cost
                    const afterVat = Math.round(item.unit_cost * 1.07 * 100) / 100

                    return (
                      <TableRow
                        key={`order-${item.receipt_no ? `rec-${item.company_code}-${item.branch_code}-${item.receipt_no}` : `po-${item.po_no}-${item.seq_no}`}-${idx}`}
                        onClick={() => {
                          setSelectedOrderNo(item.po_no)
                          setSelectedOrderItem(item)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
                        className={`h-7 cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-rose-500/10 hover:bg-rose-500/15"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        {/* 1. ลำดับ */}
                        <TableCell className="text-center font-mono text-[11px] text-muted-foreground">
                          {(page - 1) * pageSize + idx + 1}
                        </TableCell>

                        {/* 2. สถานะ (Column 2 per Rule 5 & Rule 39) */}
                        <TableCell className="text-center py-1">
                          {item.status === "A" ? (
                            <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ปกติ
                            </span>
                          ) : (
                            <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                              ยกเลิก
                            </span>
                          )}
                        </TableCell>

                        {/* 3. ประเภทใบรับ */}
                        <TableCell className="text-center">
                          <span className={cn(
                            "px-1.5 py-0.5 rounded text-[11px] font-semibold",
                            item.expense_category === "ค่าพ่นกันสนิม"
                              ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                              : "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                          )}>
                            {item.expense_category}
                          </span>
                        </TableCell>

                        {/* 4. เลขที่ใบรับของ */}
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {item.receipt_no ? (
                            <span className="hover:underline">{item.receipt_no}</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-medium text-[11px]">
                              รอออกใบรับ
                            </span>
                          )}
                        </TableCell>

                        {/* 5. วันที่รับของ */}
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {item.receipt_date_formatted || "-"}
                        </TableCell>

                        {/* 6. เลขที่ใบกำกับ */}
                        <TableCell className="font-mono text-muted-foreground">
                          {item.invoice_no || `502-${String(item.po_no).padStart(5, "0")}`}
                        </TableCell>

                        {/* 7. ผู้จำหน่าย / เจ้าหนี้ */}
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground truncate max-w-[240px]">
                              {item.vendor_name || `ผู้จำหน่าย ${item.vendor_code}`}
                            </span>
                            <span className="text-[10px] font-mono text-muted-foreground">
                              รหัส: {item.vendor_code}
                            </span>
                          </div>
                        </TableCell>

                        {/* 8. ก่อนภาษี */}
                        <TableCell className="text-right font-mono font-bold text-foreground">
                          {formatCurrency(beforeVat)}
                        </TableCell>

                        {/* 9. หลังภาษี */}
                        <TableCell className="text-right font-mono font-bold text-foreground">
                          {formatCurrency(afterVat)}
                        </TableCell>

                        {/* 10. หมายเหตุ */}
                        <TableCell className="text-muted-foreground text-[11px]">
                          {item.chassis_no ? (
                            <span>
                              คัสซี: {item.chassis_no}
                              {item.item_count && item.item_count > 1 ? (
                                <span className="ml-1 text-blue-600 dark:text-blue-400 font-medium">
                                  ({item.item_count} รายการ)
                                </span>
                              ) : null}
                            </span>
                          ) : item.item_count && item.item_count > 1 ? (
                            <span className="text-blue-600 dark:text-blue-400 font-medium">
                              ({item.item_count} รายการ)
                            </span>
                          ) : "-"}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* List Footer Bar matching Image 1 (APM140) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Controls Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-muted/20 text-xs">
              <div className="text-muted-foreground text-[11px]">
                ทั้งหมด <strong className="font-mono text-foreground">{ordersList.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Function Keys Row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenCreate}
                  className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> ออกใบรับของใหม่ (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedOrderItem}
                  onClick={() => selectedOrderItem && handleOpenDetail(selectedOrderItem)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Eye className="mr-1 h-3 w-3 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedOrderItem?.receipt_no}
                  onClick={() => selectedOrderItem && handleOpenDetail(selectedOrderItem)}
                  className="h-7 text-[11px] px-2.5 text-indigo-700 dark:text-indigo-400 border-indigo-200 hover:bg-indigo-50 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-indigo-500" /> พิมพ์เอกสาร (PDF)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCsv}
                  className="h-7 text-[11px] px-2.5 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50 shrink-0"
                >
                  <Download className="mr-1 h-3 w-3" /> ส่งออก Excel (.csv)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchOrdersList}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <RefreshCw className={`mr-1 h-3 w-3 ${loadingList ? "animate-spin" : ""}`} /> รีเฟรช (F12)
                </Button>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300"
                onClick={() => router.push("/purchasing")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL: Official Receipt Voucher (APM136P Doc 614 Preview / Print)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVoucherModalOpen} onOpenChange={setIsVoucherModalOpen}>
        <DialogContent className="max-w-4xl p-6 bg-white dark:bg-slate-900 border text-slate-800 dark:text-slate-100">
          <DialogHeader className="border-b pb-3">
            <DialogTitle className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Printer className="h-5 w-5 text-blue-600" />
                <span className="text-base font-bold">ใบรับสินค้าค่าพ่นกันสนิม/ล้างรถ (APM136P Receipt Voucher)</span>
              </div>
              <Badge variant="outline" className="font-mono text-xs">DOC-614</Badge>
            </DialogTitle>
          </DialogHeader>

          {activeVoucher && (
            <div className="space-y-4 my-2 text-xs">
              {/* Official Voucher Header */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg border border-slate-200 dark:border-slate-700 grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบรับของ:</span>
                  <span className="font-mono font-bold text-sm text-blue-600">{activeVoucher.receipt_no}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่รับของ:</span>
                  <span className="font-mono font-semibold">{activeVoucher.receipt_date_formatted}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบกำกับภาษี:</span>
                  <span className="font-mono font-semibold">{activeVoucher.invoice_no}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ใบกำกับ:</span>
                  <span className="font-mono font-semibold">{activeVoucher.invoice_date_formatted}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block text-[11px]">ผู้จำหน่าย / เจ้าหนี้:</span>
                  <span className="font-semibold">{activeVoucher.vendor_code} — {activeVoucher.vendor_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">บริษัท / สาขา:</span>
                  <span>{activeVoucher.company_code} / {activeVoucher.branch_code} ({activeVoucher.department_code})</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">ยอดรวมสุทธิ:</span>
                  <span className="font-mono font-bold text-blue-600">{formatCurrency(activeVoucher.net_amount)} บาท</span>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100 dark:bg-slate-800">
                    <TableRow className="text-[11px]">
                      <TableHead className="w-10 text-center">#</TableHead>
                      <TableHead className="w-28 text-center font-mono">เลขที่ PO</TableHead>
                      <TableHead className="w-28 text-center font-mono">รหัสสินค้า</TableHead>
                      <TableHead className="text-left">ชื่อรายการ</TableHead>
                      <TableHead className="w-36 text-center font-mono">คัสซี / ตัวถัง</TableHead>
                      <TableHead className="w-24 text-right font-mono">จำนวนเงิน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs">
                    {activeVoucher.items.map((item, idx) => (
                      <TableRow key={`voc-item-${idx}`}>
                        <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-600">{item.po_no_display}</TableCell>
                        <TableCell className="text-center font-mono">{item.product_code}</TableCell>
                        <TableCell>{item.product_name || "ค่าบริการพ่นกันสนิม/ล้างรถ"}</TableCell>
                        <TableCell className="text-center font-mono">{item.chassis_no}</TableCell>
                        <TableCell className="text-right font-mono font-bold">{formatCurrency(item.unit_cost)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Summary box */}
              <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/60 p-3 rounded border">
                <div>
                  <span className="text-slate-500 mr-2">จำนวนเงินตัวอักษร:</span>
                  <span className="font-bold text-blue-700 dark:text-blue-300">
                    ( {thaiBahtText(activeVoucher.net_amount)} )
                  </span>
                </div>
                <div className="flex gap-4 text-right font-mono text-xs">
                  <div>
                    <span className="text-slate-500 block text-[10px]">ราคาก่อนภาษี</span>
                    <span className="font-bold">{formatCurrency(activeVoucher.total_cost)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">ภาษี 7%</span>
                    <span className="font-bold">{formatCurrency(activeVoucher.vat_amount)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">รวมสุทธิ</span>
                    <span className="font-bold text-sm text-blue-600">{formatCurrency(activeVoucher.net_amount)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="border-t pt-3 flex justify-between items-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="text-xs gap-1.5"
            >
              <Printer className="h-4 w-4" /> พิมพ์เอกสาร (Print)
            </Button>
            <Button
              size="sm"
              onClick={() => setIsVoucherModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: F2 Vendor Lookup (Search Vendor Modal)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-md p-5 bg-white dark:bg-slate-900 border text-slate-800 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold">
              <Search className="h-4 w-4 text-blue-600" />
              ค้นหาผู้จำหน่าย / เจ้าหนี้ (F2)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 my-2 text-xs">
            <Input
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              placeholder="พิมพ์รหัส หรือชื่อผู้จำหน่าย..."
              className="h-8 text-xs"
            />

            <div className="border rounded max-h-60 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800">
                  <TableRow className="text-[11px]">
                    <TableHead className="w-20 font-mono text-center">รหัส</TableHead>
                    <TableHead>ชื่อผู้จำหน่าย</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorList
                    .filter(v =>
                      v.vendor_code.includes(vendorSearch) ||
                      v.vendor_name_th.includes(vendorSearch)
                    )
                    .map((v) => (
                      <TableRow
                        key={`v-${v.vendor_code}`}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                        onClick={() => {
                          setFormVendorCode(v.vendor_code)
                          setFormVendorName(v.vendor_name_th)
                          setIsVendorModalOpen(false)
                        }}
                      >
                        <TableCell className="font-mono font-bold text-center">{v.vendor_code}</TableCell>
                        <TableCell>{v.vendor_name_th}</TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-blue-600">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setIsVendorModalOpen(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
