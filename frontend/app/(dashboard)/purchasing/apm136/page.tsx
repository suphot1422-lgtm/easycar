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
  PackageCheck,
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
  DialogDescription,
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
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

interface GLLine {
  rc_no: number
  sq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  description: string
  cheque_no?: string
  debit: number
  credit: number
  status: string
}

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
  doc_code?: string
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

  // 2-Tab Workflow & GL Distribution (AS/400 GSKGT1 matching APM130 ภาพที่ 2-3)
  const [formTab, setFormTab] = useState<"items" | "gl">("items")
  const [glLines, setGlLines] = useState<GLLine[]>([])

  // Subfile Orders (SCRN03 / SFL03) — Starts completely empty on create per user requirement
  const [subfileOrders, setSubfileOrders] = useState<SubfileOrderItem[]>([])
  const [selectedRRNs, setSelectedRRNs] = useState<Record<number, boolean>>({}) // key: po_no
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false)
  const [itemSearchText, setItemSearchText] = useState<string>("")
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [formError, setFormError] = useState<string | null>(null)

  // ── Available Pending Orders Pool & Dialog (โหมดแก้ไข: คืนค่าเมื่อลบ & เพิ่มใหม่) ──
  const [availablePendingOrders, setAvailablePendingOrders] = useState<SubfileOrderItem[]>([])
  const [addOrderDialogOpen, setAddOrderDialogOpen] = useState<boolean>(false)
  const [dialogSelectedPoNos, setDialogSelectedPoNos] = useState<Set<number>>(new Set())
  const [dialogSearchText, setDialogSearchText] = useState<string>("")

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
  const [filterDateFrom, setFilterDateFrom] = useState<string>(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `01/${m}/${y}`
  })
  const [filterDateTo, setFilterDateTo] = useState<string>(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })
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

  // ── Fetch Subfile Pending POs (Only requires invoice no per new workflow) ──
  const fetchSubfileOrders = useCallback(async () => {
    if (!formTaxInvoiceNo.trim()) {
      setFormError("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษี ก่อนดึงรายการ")
      return
    }
    setFormError(null)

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
  }, [formCompany, formBranch, formDeptCode, formServiceType, formVendorCode, formTaxInvoiceNo])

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
    setFormTab("items")
    setGlLines([])
    setViewMode("detail")
  }

  // ── Return to List View (ภาพที่ 1) ──
  const handleReturnToList = () => {
    fetchOrdersList()
    setFormTab("items")
    setGlLines([])
    setViewMode("list")
  }

  // ── Calculations for Detail View (ยึดตามช่อง ราคารวมตัดจ่ายจากการคลิกเลือกเป็นหลัก) ──
  const costAmountSum = useMemo(() => {
    let sum = 0
    subfileOrders.forEach(o => {
      if (selectedRRNs[o.po_no]) {
        sum += o.unit_cost
      }
    })
    return sum
  }, [subfileOrders, selectedRRNs])

  const vatAmountSum = useMemo(() => {
    let vat = 0
    subfileOrders.forEach(o => {
      if (selectedRRNs[o.po_no]) {
        vat += Math.round(o.unit_cost * 0.07 * 100) / 100
      }
    })
    return vat
  }, [subfileOrders, selectedRRNs])

  // ยอดรวมเงินทั้งสิ้นยึดตามช่อง ราคารวมตัดจ่าย (Cost Amount) + VAT
  const totalNetAmount = useMemo(() => {
    return Math.round((costAmountSum + vatAmountSum) * 100) / 100
  }, [costAmountSum, vatAmountSum])

  // Sync formInvoiceAmount and formVatAmount with selected items
  useEffect(() => {
    setFormInvoiceAmount(costAmountSum)
    setFormVatAmount(vatAmountSum)
  }, [costAmountSum, vatAmountSum])

  const selectedCount = useMemo(() => {
    return Object.values(selectedRRNs).filter(Boolean).length
  }, [selectedRRNs])

  // ── Auto-generate G/L Distribution (AS/400 GSKGT1 matching APM130 ภาพที่ 2-3) ──
  useEffect(() => {
    if (viewMode !== "detail") return

    const prefix = `${formBranch}-${formDeptCode}`
    const vendorShort = (formVendorName || "").split(" ")[0] || formVendorCode || ""
    const firstSelected = subfileOrders.find(o => selectedRRNs[o.po_no]) || subfileOrders[0]
    const narrative = `INV.${formTaxInvoiceNo || "-"} ,${firstSelected?.chassis_no || firstSelected?.product_code || "-"},${vendorShort}`

    const beforeVat = isEditMode ? formInvoiceAmount : costAmountSum
    const vat = isEditMode ? formVatAmount : vatAmountSum
    const net = totalNetAmount

    if (beforeVat <= 0 && net <= 0) {
      setGlLines([])
      return
    }

    // APM136: Doc 614 (ค่าพ่นกันสนิม / ล้างรถ หรือรับอุปกรณ์พิเศษ)
    const accountCode = formServiceType === "2" ? "1-1-20-06" : "1-1-20-05"
    const accountName = formServiceType === "2"
      ? "ค่าบริการล้างรถและทำความสะอาด"
      : "ค่าพ่นกันสนิมและบริการตกแต่งรถ"

    const lines: GLLine[] = [
      {
        rc_no: 1,
        sq_no: 1,
        prefix_code: prefix,
        account_code: accountCode,
        account_name: accountName,
        description: narrative,
        debit: beforeVat,
        credit: 0,
        status: "ปกติ",
      },
    ]

    if (vat > 0) {
      lines.push({
        rc_no: 2,
        sq_no: 1,
        prefix_code: prefix,
        account_code: "0-9-30-00",
        account_name: "ภาษีซื้อ 7%",
        description: narrative,
        debit: vat,
        credit: 0,
        status: "ปกติ",
      })
      lines.push({
        rc_no: 3,
        sq_no: 1,
        prefix_code: prefix,
        account_code: "5-3-55-00",
        account_name: `เจ้าหนี้การค้าทั่วไป ${vendorShort}`,
        description: narrative,
        debit: 0,
        credit: net,
        status: "ปกติ",
      })
    } else {
      lines.push({
        rc_no: 2,
        sq_no: 1,
        prefix_code: prefix,
        account_code: "5-3-55-00",
        account_name: `เจ้าหนี้การค้าทั่วไป ${vendorShort}`,
        description: narrative,
        debit: 0,
        credit: net,
        status: "ปกติ",
      })
    }
    setGlLines(lines)
  }, [viewMode, formBranch, formDeptCode, formVendorName, formVendorCode, formTaxInvoiceNo, subfileOrders, selectedRRNs, isEditMode, formInvoiceAmount, costAmountSum, formVatAmount, vatAmountSum, totalNetAmount, formServiceType])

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

  const handleApplyQuickMatch = () => {}

  // ── Handle Delete Order Row in Edit Mode (คืนค่าเพื่อให้เพิ่มใหม่ได้) ──
  const handleDeleteOrderItem = (poNo: number) => {
    const targetOrder = subfileOrders.find(o => o.po_no === poNo)
    if (targetOrder) {
      setSubfileOrders(prev => prev.filter(o => o.po_no !== poNo))
      setSelectedRRNs(prev => {
        const next = { ...prev }
        delete next[poNo]
        return next
      })
      setAvailablePendingOrders(prev => {
        const filtered = prev.filter(p => p.po_no !== poNo)
        return [...filtered, { ...targetOrder, selected: false }].sort((a, b) => a.po_no - b.po_no)
      })
    }
  }

  // ── Filtered Available Orders for Add Dialog ──
  const filteredAvailableOrders = useMemo(() => {
    const currentPoNos = new Set(subfileOrders.map(s => s.po_no))
    const eligible = availablePendingOrders.filter(a => !currentPoNos.has(a.po_no))
    const sorted = [...eligible].sort((a, b) => a.po_no - b.po_no)
    if (!dialogSearchText.trim()) return sorted
    const q = dialogSearchText.trim().toLowerCase()
    return sorted.filter(ord =>
      String(ord.po_no).includes(q) ||
      (ord.po_no_display || "").toLowerCase().includes(q) ||
      (ord.chassis_no || "").toLowerCase().includes(q) ||
      (ord.product_code || "").toLowerCase().includes(q) ||
      (ord.engine_no || "").toLowerCase().includes(q)
    )
  }, [availablePendingOrders, subfileOrders, dialogSearchText])

  const handleOpenAddOrdersDialog = async () => {
    setDialogSelectedPoNos(new Set())
    setDialogSearchText("")

    const vendorCode = formVendorCode.trim()
    if (vendorCode && availablePendingOrders.length === 0) {
      try {
        const res = await fetch(`${API_BASE}/api/purchasing/apm136/subfile-orders?company_code=${formCompany}&branch_code=${formBranch}&dept_code=${formDeptCode}&vendor_code=${vendorCode}&service_type=${formServiceType}`)
        if (res.ok) {
          const data = await res.json()
          if (data && data.orders) {
            const currentPoNos = new Set(subfileOrders.map(s => s.po_no))
            const unlinked = (data.orders || []).filter((o: any) => !currentPoNos.has(o.po_no))
            setAvailablePendingOrders(unlinked.map((o: any) => ({
              ...o,
              selected: false
            })))
          }
        }
      } catch (err) {
        console.error("Error refreshing pending orders for add dialog:", err)
      }
    }
    setAddOrderDialogOpen(true)
  }

  const handleToggleDialogOrder = (poNo: number) => {
    setDialogSelectedPoNos(prev => {
      const next = new Set(prev)
      if (next.has(poNo)) {
        next.delete(poNo)
      } else {
        next.add(poNo)
      }
      return next
    })
  }

  const handleSelectAllDialogOrders = (list: SubfileOrderItem[]) => {
    setDialogSelectedPoNos(new Set(list.map(e => e.po_no)))
  }

  const handleDeselectAllDialogOrders = () => {
    setDialogSelectedPoNos(new Set())
  }

  const handleConfirmAddOrders = () => {
    if (dialogSelectedPoNos.size === 0) {
      alert("กรุณาเลือกรายการใบสั่งซื้ออย่างน้อย 1 รายการเพื่อเพิ่มในใบรับของ")
      return
    }

    const newlyAdded: SubfileOrderItem[] = []
    availablePendingOrders.forEach(ord => {
      if (dialogSelectedPoNos.has(ord.po_no)) {
        newlyAdded.push({
          ...ord,
          selected: true
        })
      }
    })

    setSubfileOrders(prev => {
      const combined = [...prev, ...newlyAdded]
      return combined.sort((a, b) => a.po_no - b.po_no)
    })
    setSelectedRRNs(prev => {
      const next = { ...prev }
      newlyAdded.forEach(ord => {
        next[ord.po_no] = true
      })
      return next
    })
    setAvailablePendingOrders(prev => prev.filter(p => !dialogSelectedPoNos.has(p.po_no)))
    setAddOrderDialogOpen(false)
  }

  // ── Save Issue R.V. / Update Receipt ──
  const handleSaveIssueRV = async () => {
    setFormError(null)
    if (!formTaxInvoiceNo.trim()) {
      setFormError("กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษีของผู้จำหน่าย")
      return
    }

    if (isEditMode) {
      const selectedInvs = subfileOrders.filter(o => selectedRRNs[o.po_no])
      if (selectedInvs.length === 0) {
        setFormError("กรุณาเลือกรายการใบสั่งซื้ออย่างน้อย 1 รายการ")
        return
      }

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
            receipt_date: formReceiptDate,
            items: selectedInvs.map((o, idx) => ({
              po_no: o.po_no,
              seq_no: o.seq_no || idx + 1,
              doc_code: o.doc_code || "502",
              po_date: o.po_date,
              unit_cost: o.unit_cost,
              product_code: o.product_code,
              chassis_no: o.chassis_no,
              engine_no: o.engine_no,
              whs: o.whs,
              vendor_code: o.vendor_code || formVendorCode
            }))
          })
        })
        if (res.ok) {
          const json = await res.json()
          if (json.success) {
            handleReturnToList()
            return
          } else {
            setFormError(json.detail || "ไม่สามารถบันทึกได้")
            return
          }
        } else {
          const errJson = await res.json()
          setFormError(errJson.detail || "ไม่สามารถบันทึกได้")
          return
        }
      } catch (err) {
        console.error("Error updating receipt:", err)
        setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (selectedCount === 0 || costAmountSum <= 0) {
      setFormError("กรุณาเลือกรายการใบสั่งซื้ออย่างน้อย 1 รายการเพื่อออกใบรับของ")
      return
    }

    setSubmitting(true)
    try {
      const selectedOrdersPayload = subfileOrders
        .filter(o => selectedRRNs[o.po_no])
        .map(o => ({
          po_no: o.po_no,
          seq_no: o.seq_no,
          doc_code: o.doc_code || "502",
          po_date: o.po_date,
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
            net_amount: totalNetAmount,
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
          setFormError(json.detail || "ไม่สามารถบันทึกได้")
        }
      } else {
        const errJson = await res.json()
        setFormError(errJson.detail || "ไม่สามารถบันทึกได้")
      }
    } catch (err) {
      console.error("Error issuing R.V.:", err)
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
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

            // โหลดรายการใบสั่งซื้อค้างตัดอื่นๆ ของผู้จำหน่ายรายนี้เข้ามาใน pool เพื่อพร้อมสำหรับการกด "+ เพิ่มใหม่"
            setAvailablePendingOrders([])
            const vCode = json.vendor_code || item.vendor_code
            if (vCode) {
              fetch(`${API_BASE}/api/purchasing/apm136/subfile-orders?company_code=${json.company_code || item.company_code || "99"}&branch_code=${json.branch_code || item.branch_code || "00"}&dept_code=${json.department_code || item.department_code || "01"}&vendor_code=${vCode}&service_type=${(json.vendor_code || item.vendor_code) === "74284" ? "2" : "1"}`)
                .then(r => r.ok ? r.json() : null)
                .then(d => {
                  if (d && d.orders) {
                    const currentPoNos = new Set(mappedItems.map(m => m.po_no))
                    const unlinked = (d.orders || []).filter((o: any) => !currentPoNos.has(o.po_no))
                    setAvailablePendingOrders(unlinked.map((o: any) => ({ ...o, selected: false })))
                  }
                })
                .catch(err => console.error("Error prefetching available orders pool:", err))
            }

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
            setFormTab("items")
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
    setFormTab("items")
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
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกตัดรับใบสั่งซื้อ (Detail / Issue R.V. Entry Form matching ภาพที่ 2-3)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Bar with Return Action (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-8 gap-1.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {isEditMode ? `ดู/แก้ไขใบรับสินค้า #${formatDocNo(formReceiptNo)}` : "บันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ / ตัดรับค่าพ่นกันสนิม-ล้างรถ (Non-PO Goods Receipt)"}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono text-rose-600 bg-rose-500/10 border-rose-500/30">
                  APM136
                </Badge>
                {isEditMode && (
                  <Badge variant="outline" className="text-[11px] font-semibold text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400">
                    โหมดดู/แก้ไขเอกสารเดิม #{formatDocNo(formReceiptNo)}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Main Detail Body (flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden) */}
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden">
            {/* Form Header Box 1: AS/400 BIKPT1 / BIKOM4 (shrink-0) */}
            <div className="shrink-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-rose-600" />
                  <span>1. ข้อมูลหัวเอกสารและใบส่งของ / ใบกำกับภาษี (AS/400 BIKPT1)</span>
                </div>
                <span className="text-slate-500 font-normal text-[11px]">
                  {isEditMode
                    ? "* ข้อมูลจากใบรับสินค้าเดิมที่บันทึกแล้ว สามารถแก้ไขเลขที่/วันที่ใบส่งของ หรือพิมพ์เอกสารได้"
                    : "* ระบุเลขที่ใบส่งของ / ใบกำกับ แล้วกด \"ดึงรายการที่จะตัด\" และคลิกเลือกรายการสั่งซื้อที่ต้องการตัดรับ"}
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
                    value={formReceiptNo ? formatDocNo(formReceiptNo) : "(ระบบรันอัตโนมัติ)"}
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

              {/* Row 2: ผู้จำหน่าย / เลขที่ใบส่งของ / วันที่ใบส่งของ / ประเภทบริการ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {/* 7. ผู้จำหน่าย / เจ้าหนี้ (ครอบคลุม 3 คอลัมน์) */}
                <div className="sm:col-span-2 md:col-span-2 lg:col-span-3">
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
                      onChange={(e) => {
                        setFormVendorCode(e.target.value)
                        if (formError && (formError.includes("ผู้จำหน่าย") || formError.includes("เจ้าหนี้"))) {
                          setFormError(null)
                        }
                      }}
                      maxLength={5}
                      className={cn(
                        "w-20 h-7 font-mono text-xs font-bold bg-white dark:bg-slate-800",
                        formError && (formError.includes("ผู้จำหน่าย") || formError.includes("เจ้าหนี้")) && !formError.includes("ใบส่งของ") && !formError.includes("ใบกำกับ") &&
                          "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                      )}
                    />
                    <Input
                      disabled
                      value={formVendorName}
                      className="flex-1 h-7 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>

                {/* 8. เลขที่ใบส่งของ / ใบกำกับ (1 คอลัมน์) */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                    เลขที่ใบส่งของ / ใบกำกับ <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    maxLength={15}
                    value={formTaxInvoiceNo}
                    onChange={(e) => {
                      setFormTaxInvoiceNo(e.target.value)
                      if (formError && (formError.includes("ใบส่งของ") || formError.includes("ใบกำกับ"))) {
                        setFormError(null)
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        fetchSubfileOrders()
                      }
                    }}
                    className={cn(
                      "h-7 font-mono text-xs font-bold bg-white dark:bg-slate-800",
                      formError && (formError.includes("ใบส่งของ") || formError.includes("ใบกำกับ")) &&
                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                </div>

                {/* 9. วันที่ใบส่งของ (1 คอลัมน์) */}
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

                {/* 10. ประเภทบริการ */}
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                    ประเภทบริการ <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formServiceType}
                    onChange={(e) => setFormServiceType(e.target.value as "1" | "2")}
                    className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <option value="1">1 — ค่าพ่นกันสนิม (Rustproof)</option>
                    <option value="2">2 — ค่าล้างรถ (Car Wash)</option>
                  </select>
                </div>
              </div>

              {formError && (
                <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>

            {/* CARD 2: 2-TAB WORKFLOW (1. รายการใบสั่งซื้อที่เลือกตัดรับ / 2. การลงบัญชีแยกประเภท G/L) */}
            <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
              {/* Tab Navigation Bar matching APM130 ภาพที่ 2-3 */}
              <div className="px-3 pt-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1">
                  {/* Tab 1 */}
                  <button
                    type="button"
                    onClick={() => setFormTab("items")}
                    className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "items"
                        ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <PackageCheck className="w-4 h-4" />
                    <span>รายการใบสั่งซื้อที่เลือกตัดรับ</span>
                    {subfileOrders.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-semibold">
                        {selectedCount}/{subfileOrders.length}
                      </span>
                    )}
                  </button>

                  {/* Tab 2 */}
                  <button
                    type="button"
                    onClick={() => setFormTab("gl")}
                    className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "gl"
                        ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>การลงบัญชีแยกประเภท (G/L)</span>
                    {glLines.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-mono font-semibold">
                        {glLines.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Right: Quick Totals & ดึงรายการที่จะตัด */}
                <div className="flex items-center gap-2 pb-1.5">
                  <div className="flex items-center gap-2 px-3 py-1 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded-md">
                    <span className="text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                      ยอดรวมตัดรับสุทธิ:
                    </span>
                    <span className="font-mono font-bold text-xs text-fuchsia-700 dark:text-fuchsia-300">
                      {formatCurrency(totalNetAmount)} บาท
                    </span>
                  </div>

                  {formTab === "items" && !isEditMode && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={fetchSubfileOrders}
                      disabled={loadingOrders}
                      className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
                    >
                      <Search className="w-3.5 h-3.5" /> ดึงรายการที่จะตัด (Enter)
                    </Button>
                  )}
                </div>
              </div>

              {/* TAB 1: รายการใบสั่งซื้อที่เลือกตัดรับ */}
              {formTab === "items" && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  {/* Toolbar inside Tab 1 */}
                  <div className="px-3 py-1.5 bg-slate-50/50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <ShoppingCart className="w-3.5 h-3.5 text-blue-600" />
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                        เลือกรายการใบสั่งซื้อเพื่อออกใบรับของ (AS/400 SFL03)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">ค้นหา:</span>
                        <Input
                          value={itemSearchText}
                          onChange={(e) => setItemSearchText(e.target.value)}
                          className="h-6 w-32 md:w-44 text-xs font-mono bg-white dark:bg-slate-900 border-slate-300"
                        />
                      </div>
                      {isEditMode && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleOpenAddOrdersDialog}
                          className="h-6 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1 shadow-xs"
                          title="เพิ่มรายการใบสั่งซื้อใหม่ / เรียกคืนรายการที่ลบ"
                        >
                          <Plus className="w-3.5 h-3.5" /> เพิ่มใหม่
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSelectAllSubfile}
                        className="h-6 text-[11px] px-2"
                      >
                        เลือกทั้งหมด
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDeselectAllSubfile}
                        className="h-6 text-[11px] px-2"
                      >
                        ยกเลิกการเลือก
                      </Button>
                    </div>
                  </div>

                  {/* Subfile Table */}
                  <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto bg-card shadow-inner">
                    <Table containerClassName="overflow-x-hidden overflow-y-visible">
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                          <TableHead className="w-10 text-center px-1 py-1.5 text-[11px]">ลำดับ</TableHead>
                          <TableHead className="w-12 text-center px-1 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800">เลือก</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px]">เลขที่ PO (P/O No.)</TableHead>
                          <TableHead className="w-20 text-center px-1.5 py-1.5 text-[11px]">วันที่สั่งซื้อ (Date)</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px]">รหัสสินค้า (Product)</TableHead>
                          <TableHead className="w-36 text-center px-2 py-1.5 text-[11px]">คัสซี / เลขตัวถัง (Chassis)</TableHead>
                          <TableHead className="w-24 text-center px-2 py-1.5 text-[11px]">เลขเครื่องยนต์ (Engine)</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px]">ราคา (Cost)</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px]">ภาษี VAT (7%)</TableHead>
                          <TableHead className="w-28 text-right px-2 py-1.5 text-[11px]">ราคารวม VAT</TableHead>
                          <TableHead className="w-16 text-center px-1 py-1.5 text-[11px]">คลัง (Whs)</TableHead>
                          {isEditMode && (
                            <TableHead className="w-10 text-center px-1 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800">ลบ</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {loadingOrders ? (
                          <TableRow>
                            <TableCell colSpan={isEditMode ? 12 : 11} className="text-center py-12 text-slate-400">
                              <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                              <span>กำลังโหลดรายการใบสั่งซื้อ...</span>
                            </TableCell>
                          </TableRow>
                        ) : subfileOrders.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={isEditMode ? 12 : 11} className="text-center py-12 text-slate-400">
                              <div className="flex flex-col items-center justify-center gap-2">
                                <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                                <span className="font-medium text-slate-500">
                                  ยังไม่มีรายการ — กรุณาระบุเลขที่ใบส่งของ / ใบกำกับ แล้วกดปุ่ม &quot;ดึงรายการที่จะตัด&quot;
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
                            <TableCell colSpan={isEditMode ? 12 : 11} className="text-center py-10 text-slate-400">
                              ไม่พบรายการใบสั่งซื้อที่ตรงกับคำค้นหา
                            </TableCell>
                          </TableRow>
                        ) : (
                          displayedSubfileOrders.map((line, idx) => {
                            const isChecked = !!selectedRRNs[line.po_no]
                            const itemVat = Math.round(line.unit_cost * 0.07 * 100) / 100
                            const itemTotal = Math.round((line.unit_cost + itemVat) * 100) / 100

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
                                  {formatDocNo(line.po_no_display || line.po_no)}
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

                                {/* 8. ราคา (Cost) */}
                                <TableCell className="text-right font-mono font-bold py-1 text-slate-900 dark:text-slate-100">
                                  {formatCurrency(line.unit_cost)}
                                </TableCell>

                                {/* 9. ภาษี VAT (7%) */}
                                <TableCell className="text-right font-mono py-1 text-muted-foreground">
                                  {formatCurrency(itemVat)}
                                </TableCell>

                                {/* 10. ราคารวม VAT */}
                                <TableCell className="text-right font-mono font-bold py-1 text-emerald-600 dark:text-emerald-400">
                                  {formatCurrency(itemTotal)}
                                </TableCell>

                                {/* 11. คลัง */}
                                <TableCell className="text-center font-mono py-1 text-muted-foreground">
                                  {line.whs || "W00"}
                                </TableCell>

                                {/* 12. ลบ (ในโหมดแก้ไข) */}
                                {isEditMode && (
                                  <TableCell className="text-center py-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDeleteOrderItem(line.po_no)
                                      }}
                                      className="h-6 w-6 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 mx-auto flex items-center justify-center font-bold"
                                      title="ลบรายการนี้ (สามารถกดปุ่มเพิ่มใหม่ด้านบนเพื่อเรียกคืนได้)"
                                    >
                                      ✕
                                    </Button>
                                  </TableCell>
                                )}
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Totals Summary Footer (shrink-0) */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 p-3 shrink-0">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                      {/* Thai Baht text on Left */}
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                        <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                          ( {thaiBahtText(totalNetAmount)} )
                        </span>
                      </div>

                      {/* 3 Summary Boxes on Right */}
                      <div className="grid grid-cols-3 gap-2.5 w-full md:w-auto text-xs">
                        {/* 1. Cost Amount */}
                        <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right min-w-[130px]">
                          <span className="text-[10px] text-slate-500 font-medium">ราคารวมตัดจ่าย (Cost Amount)</span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            {formatCurrency(costAmountSum)}
                          </span>
                        </div>

                        {/* 2. VAT Amount */}
                        <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right min-w-[120px]">
                          <span className="text-[10px] text-slate-500 font-medium">ภาษีมูลค่าเพิ่ม (7%)</span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            {formatCurrency(vatAmountSum)}
                          </span>
                        </div>

                        {/* 3. Total Net Amount */}
                        <div className="flex flex-col gap-0.5 p-2 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right min-w-[130px]">
                          <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                          <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                            {formatCurrency(totalNetAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: การลงบัญชีแยกประเภท (G/L - GSKGT1) */}
              {formTab === "gl" && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                        ✓ ยอดเดบิต/เครดิตสมดุล (Balanced Dr = Cr)
                      </Badge>
                      <span className="text-xs text-slate-500">
                        บันทึกเข้าผังบัญชีอัตโนมัติ (AS/400 ตาราง <strong>GSKGT1</strong> รหัสเอกสาร <strong>404 (ค่าพ่นกันสนิม/ล้างรถ/อุปกรณ์)</strong>)
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span className="text-slate-500">รหัสเอกสาร G/L:</span>
                      <span className="font-bold text-blue-700 dark:text-blue-400">404</span>
                      <span className="text-slate-500 ml-2">เลขที่ใบรับ:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {formReceiptNo || "(ระบบรันอัตโนมัติ)"}
                      </span>
                    </div>
                  </div>

                  {/* GL Distribution Table matching APM130 ภาพที่ 3 */}
                  <div className="flex-1 min-h-0 overflow-auto">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                          <TableHead className="w-14 text-center px-1 py-1.5 text-[11px]">ลำดับ (RC)</TableHead>
                          <TableHead className="w-14 text-center px-1 py-1.5 text-[11px]">ข้อ (SQ)</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px]">รหัสสาขา/แผนก</TableHead>
                          <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px]">รหัสบัญชี</TableHead>
                          <TableHead className="min-w-[220px] text-left px-2 py-1.5 text-[11px]">ชื่อบัญชี / คำอธิบาย (G/L Narrative)</TableHead>
                          <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">เดบิต (Dr)</TableHead>
                          <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">เครดิต (Cr)</TableHead>
                          <TableHead className="w-16 text-center px-1 py-1.5 text-[11px]">สถานะ</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {glLines.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                              ยังไม่มีรายการลงบัญชี (ระบบจะคำนวณและแสดงอัตโนมัติเมื่อระบุรายการสั่งซื้อ)
                            </TableCell>
                          </TableRow>
                        ) : (
                          glLines.map((g, idx) => (
                            <TableRow key={`gl-row-${idx}`} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                              <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.rc_no}</TableCell>
                              <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.sq_no}</TableCell>
                              <TableCell className="text-center font-mono font-semibold py-1.5">{g.prefix_code}</TableCell>
                              <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{g.account_code}</TableCell>
                              <TableCell className="py-1.5 px-2">
                                <div className="font-medium text-slate-800 dark:text-slate-200">{g.account_name}</div>
                                <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">{g.description}</div>
                              </TableCell>
                              <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                {g.debit > 0 ? formatCurrency(g.debit) : ""}
                              </TableCell>
                              <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                {g.credit > 0 ? formatCurrency(g.credit) : ""}
                              </TableCell>
                              <TableCell className="text-center py-1.5 px-1">
                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-1.5 py-0">
                                  ปกติ
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* GL Summary Footer */}
                  <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
                    <span className="text-slate-500 text-[11px]">
                      * ระบบผูกผังบัญชีอัตโนมัติ: เดบิตค่าใช้จ่ายบริการ ({formServiceType === "2" ? "1-1-20-06" : "1-1-20-05"}) • ภาษีซื้อ 7% (0-9-30-00) • เครดิตเจ้าหนี้การค้าทั่วไป (5-3-55-00)
                    </span>
                    <div className="flex items-center gap-4 font-mono font-bold text-xs">
                      <span>รวมเดบิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glLines.reduce((s, g) => s + g.debit, 0))}</strong></span>
                      <span>รวมเครดิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glLines.reduce((s, g) => s + g.credit, 0))}</strong></span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Detail Action Footer — PINNED AT BOTTOM */}
          <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                disabled={submitting || (!isEditMode && selectedCount === 0)}
                onClick={handleSaveIssueRV}
                className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-xs"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "กำลังบันทึก..." : isEditMode ? "บันทึกการแก้ไข (Enter)" : "บันทึกรับสินค้า (Enter)"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-8 text-xs gap-1.5"
              >
                ย้อนกลับ (F12)
              </Button>

              {isEditMode && activeVoucher && (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => setIsVoucherModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-700 border-indigo-300 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5 text-indigo-600" /> พิมพ์ใบรับสินค้า (F2)
                </Button>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleReturnToList}
              className="h-8 text-xs gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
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
                            <span className="hover:underline">{formatDocNo(item.receipt_no)}</span>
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
          <DialogHeader className="print:hidden border-b pb-2">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <Printer className="w-4 h-4 text-purple-600" />
                <span>ตัวอย่างเอกสาร / พิมพ์ซ้ำ (F8 Reprint Voucher)</span>
              </DialogTitle>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => window.print()}
                  className="h-7 px-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              </div>
            </div>
            <DialogDescription className="text-xs text-slate-500">
              แบบฟอร์มใบรับสินค้าค่าพ่นกันสนิม/ล้างรถ ตามมาตรฐาน AS/400 (APM136 / APM136P)
            </DialogDescription>
          </DialogHeader>

          {activeVoucher && (
            <div className="p-4 space-y-4 font-sans text-slate-800 dark:text-slate-200 print:text-black">
              {/* Voucher Header */}
              <div className="border-b pb-3 flex justify-between items-start">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
                    บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                  </h2>
                  <p className="text-[11px] text-slate-500 print:text-slate-700">
                    เลขประจำตัวผู้เสียภาษี 0215535000109 สาขาที่ 00000
                  </p>
                  <p className="text-[11px] text-slate-500 print:text-slate-700">
                    222 หมู่ 2 ถนนสุขุมวิท ตำบลเนินพระ อำเภอเมืองระยอง จังหวัดระยอง 21000
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-3 py-1 bg-purple-100 text-purple-800 border border-purple-300 font-bold rounded text-xs">
                    {formServiceType === "2" ? "ใบรับสินค้าค่าล้างรถ" : "ใบรับสินค้าค่าพ่นกันสนิม"}
                  </span>
                  <div className="mt-1 font-mono text-xs">
                    <span className="text-slate-500">เลขที่: </span>
                    <strong className="text-slate-900 dark:text-white print:text-black">
                      [614] #{formatDocNo(activeVoucher.receipt_no)}
                    </strong>
                  </div>
                  <div className="font-mono text-xs">
                    <span className="text-slate-500">วันที่: </span>
                    <span>{activeVoucher.receipt_date_formatted || "-"}</span>
                  </div>
                </div>
              </div>

              {/* Vendor & Ref Info */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-slate-500 block text-[10px]">ผู้จำหน่าย / เจ้าหนี้:</span>
                  <strong className="font-mono text-blue-700 dark:text-blue-400 font-bold">{activeVoucher.vendor_code}</strong>
                  <span className="ml-2 font-medium">{activeVoucher.vendor_name}</span>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 text-[10px]">เลขที่ใบกำกับภาษี:</span>
                    <strong className="font-mono font-bold text-rose-700 dark:text-rose-400">
                      {activeVoucher.invoice_no || "-"}
                    </strong>
                    <span className="ml-2 text-slate-500 text-[10px]">
                      ลงวันที่: {activeVoucher.invoice_date_formatted || activeVoucher.receipt_date_formatted || "-"}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    <span>ประเภทบริการ: </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {formServiceType === "2" ? "2 — ค่าล้างรถ (Car Wash)" : "1 — ค่าพ่นกันสนิม (Rustproof)"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 font-bold border-b">
                    <tr className="h-7 text-left">
                      <th className="p-1.5 text-center w-10">ลำดับ</th>
                      <th className="p-1.5 min-w-[140px]">เลขคัสซี / ตัวถัง</th>
                      <th className="p-1.5 min-w-[120px]">เลขเครื่องยนต์</th>
                      <th className="p-1.5">รหัสสินค้า / รายการ</th>
                      <th className="p-1.5 text-center w-16">จำนวน</th>
                      <th className="p-1.5 text-right w-28">ราคาต่อหน่วย</th>
                      <th className="p-1.5 text-right w-28">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {activeVoucher.items.map((it, idx) => (
                      <tr key={`voc-it-${idx}`} className="h-7">
                        <td className="p-1.5 text-center font-mono">{idx + 1}</td>
                        <td className="p-1.5 font-mono font-medium">{it.chassis_no || "-"}</td>
                        <td className="p-1.5 font-mono">{it.engine_no || "-"}</td>
                        <td className="p-1.5">{it.product_code || "-"} {it.product_name ? `(${it.product_name})` : ""}</td>
                        <td className="p-1.5 text-center font-mono">1</td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(it.unit_cost)}</td>
                        <td className="p-1.5 text-right font-mono font-bold">{formatCurrency(it.unit_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals Summary (จัดแบบภาพที่ 4) */}
              <div className="flex justify-between items-end pt-2 border-t">
                <div className="text-xs space-y-1">
                  <span className="text-slate-500 block text-[11px]">จำนวนเงินตัวอักษร:</span>
                  <strong className="text-blue-700 dark:text-blue-400">
                    ({activeVoucher.net_amount ? thaiBahtText(activeVoucher.net_amount) : "ศูนย์บาทถ้วน"})
                  </strong>
                </div>
                <div className="w-64 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">มูลค่ารวมก่อนภาษี:</span>
                    <span className="font-mono">{formatCurrency(activeVoucher.total_cost)} บาท</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (7%):</span>
                    <span className="font-mono">{formatCurrency(activeVoucher.vat_amount)} บาท</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    <span>ยอดเงินสุทธิ:</span>
                    <span className="font-mono">{formatCurrency(activeVoucher.net_amount)} บาท</span>
                  </div>
                </div>
              </div>

              {/* Signatures (3 คอลัมน์ ลายเซ็นแบบภาพที่ 4) */}
              <div className="grid grid-cols-3 gap-4 pt-6 text-center text-xs">
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  <p className="font-medium text-slate-700 dark:text-slate-300">ผู้จัดทำ</p>
                  <p className="text-slate-400 text-[11px] mt-6">(..............................)</p>
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  <p className="font-medium text-slate-700 dark:text-slate-300">ผู้ตรวจสอบ</p>
                  <p className="text-slate-400 text-[11px] mt-6">(..............................)</p>
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  <p className="font-medium text-slate-700 dark:text-slate-300">ผู้มีอำนาจอนุมัติ</p>
                  <p className="text-slate-400 text-[11px] mt-6">(..............................)</p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="print:hidden border-t pt-3 flex justify-between items-center sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsVoucherModalOpen(false)}
              className="h-8 text-xs"
            >
              ปิดหน้าต่าง (F12)
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              className="h-8 px-4 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์เอกสาร</span>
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

      {/* Dialog เลือกใบสั่งซื้อเพื่อเพิ่มในใบรับของ (โหมดแก้ไข - Matching APM260 ภาพที่ 4) */}
      <Dialog open={addOrderDialogOpen} onOpenChange={setAddOrderDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Plus className="w-5 h-5 text-emerald-600" />
              เลือกรายการใบสั่งซื้อเพื่อเพิ่มในใบรับของ
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              รายการใบสั่งซื้อที่ยังไม่ได้ตัดรับของผู้จำหน่าย <span className="font-bold text-slate-700 dark:text-slate-200">{formVendorCode}</span> ({formVendorName})
            </DialogDescription>
          </DialogHeader>

          {/* Search & Actions bar */}
          <div className="px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="ค้นหาเลขที่ PO, แชสซี, หรือสินค้า..."
                value={dialogSearchText}
                onChange={(e) => setDialogSearchText(e.target.value)}
                className="pl-8 h-8 text-xs bg-slate-50 dark:bg-slate-800/50"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectAllDialogOrders(filteredAvailableOrders)}
                className="h-7 text-xs"
              >
                เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDeselectAllDialogOrders}
                className="h-7 text-xs"
              >
                ยกเลิกการเลือก
              </Button>
            </div>
          </div>

          {/* Table Container */}
          <div className="flex-1 overflow-auto p-4 min-h-[250px] max-h-[420px]">
            {filteredAvailableOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <ShoppingCart className="w-8 h-8 mb-2 text-slate-300 dark:text-slate-600" />
                <span className="text-sm font-medium">ไม่พบรายการใบสั่งซื้อที่สามารถเพิ่มได้</span>
                <span className="text-xs text-slate-400 mt-0.5">รายการทั้งหมดอาจถูกเลือกอยู่ในใบรับนี้แล้ว หรือไม่มีใบสั่งซื้อค้างตัดเพิ่มเติม</span>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-12 text-center py-1.5 font-bold">เลือก</TableHead>
                    <TableHead className="w-24 text-center py-1.5 font-bold">เลขที่ PO</TableHead>
                    <TableHead className="w-20 text-center py-1.5">วันที่สั่งซื้อ</TableHead>
                    <TableHead className="w-24 text-center py-1.5">รหัสสินค้า</TableHead>
                    <TableHead className="w-36 text-center py-1.5">คัสซี / เลขตัวถัง</TableHead>
                    <TableHead className="w-24 text-center py-1.5">เลขเครื่องยนต์</TableHead>
                    <TableHead className="w-24 text-right py-1.5">ราคา (Cost)</TableHead>
                    <TableHead className="w-24 text-right py-1.5">ภาษี VAT (7%)</TableHead>
                    <TableHead className="w-28 text-right py-1.5 font-bold text-emerald-600">ราคารวม VAT</TableHead>
                    <TableHead className="w-16 text-center py-1.5">คลัง</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {filteredAvailableOrders.map((ord) => {
                    const isChecked = dialogSelectedPoNos.has(ord.po_no)
                    const itemVat = Math.round(ord.unit_cost * 0.07 * 100) / 100
                    const itemTotal = Math.round((ord.unit_cost + itemVat) * 100) / 100
                    return (
                      <TableRow
                        key={`dlg-po-${ord.po_no}`}
                        onClick={() => handleToggleDialogOrder(ord.po_no)}
                        className={cn(
                          "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800",
                          isChecked
                            ? "bg-blue-50/80 dark:bg-blue-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        )}
                      >
                        <TableCell className="text-center py-1.5 px-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleDialogOrder(ord.po_no)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                          />
                        </TableCell>
                        <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400 py-1.5">
                          {formatDocNo(ord.po_no_display || ord.po_no)}
                        </TableCell>
                        <TableCell className="text-center text-slate-600 dark:text-slate-300 py-1.5">
                          {ord.po_date_formatted}
                        </TableCell>
                        <TableCell className="text-center font-semibold py-1.5">
                          {ord.product_code}
                        </TableCell>
                        <TableCell className="text-center font-medium py-1.5">
                          {ord.chassis_no || "-"}
                        </TableCell>
                        <TableCell className="text-center text-slate-600 dark:text-slate-400 py-1.5">
                          {ord.engine_no || "-"}
                        </TableCell>
                        <TableCell className="text-right font-bold text-slate-900 dark:text-slate-100 py-1.5">
                          {formatCurrency(ord.unit_cost)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground py-1.5">
                          {formatCurrency(itemVat)}
                        </TableCell>
                        <TableCell className="text-right font-bold text-emerald-600 dark:text-emerald-400 py-1.5">
                          {formatCurrency(itemTotal)}
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground py-1.5">
                          {ord.whs || "W00"}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {/* Footer */}
          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex sm:justify-between items-center w-full">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              เลือกแล้ว <span className="font-bold text-blue-600 dark:text-blue-400">{dialogSelectedPoNos.size}</span> รายการ
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddOrderDialogOpen(false)}
                className="h-8 text-xs"
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={dialogSelectedPoNos.size === 0}
                onClick={handleConfirmAddOrders}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มเข้ารายการ ({dialogSelectedPoNos.size})
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
