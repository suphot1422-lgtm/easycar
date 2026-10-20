"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  Truck, PackageCheck, FileText, Trash2, Building2, ShoppingCart, Layers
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
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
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

function calculateDueDate(receiptDateStr: string, days: number): string {
  if (!receiptDateStr || !days) return receiptDateStr || ""
  const parts = parseAS400Date(receiptDateStr)
  if (!parts) return ""
  const d = new Date(parts.year, parts.month - 1, parts.day)
  d.setDate(d.getDate() + Number(days))
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface NonPoReceiptItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  receipt_no: number
  seq_no: number
  item_count?: number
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
  doc_code_name?: string
  status_text?: string
  amount_before_vat?: number
  amount_after_vat?: number
}

interface FormLineItem {
  seq_no?: number
  item_code: string
  item_name: string
  color_code: string
  chassis_no: string
  engine_no: string
  received_qty: number
  received_qty2: number
  unit_cost: number
  unit_cost2: number
  warehouse_code: string
  notes: string
  status?: string
}

const createDefaultBlankLine = (warehouse: string = "W01"): FormLineItem => ({
  item_code: "",
  item_name: "",
  color_code: "",
  chassis_no: "",
  engine_no: "",
  received_qty: 1,
  received_qty2: 0,
  unit_cost: 0,
  unit_cost2: 0,
  warehouse_code: warehouse || "W01",
  notes: "",
  status: "ปกติ (A)",
})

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
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formDocCode, setFormDocCode] = useState("611")
  const [formReceiptNo, setFormReceiptNo] = useState<number | null>(null)
  const [formReceiptDate, setFormReceiptDate] = useState("")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formContactPerson, setFormContactPerson] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formTaxInvoiceNo, setFormTaxInvoiceNo] = useState("")
  const [formTaxInvoiceDate, setFormTaxInvoiceDate] = useState("")
  const [formNotes, setFormNotes] = useState("")
  const [formPaymentType, setFormPaymentType] = useState("C") // C=Credit, S=Cash
  const [formCreditTerm, setFormCreditTerm] = useState(30)
  const [formDueDate, setFormDueDate] = useState("")
  const [formVatIncluded, setFormVatIncluded] = useState("E") // E=Exclude, I=Include, N=No VAT
  const [formVatType, setFormVatType] = useState("1") // 1=Normal, 2=Undue, 3=Ban
  const [formVatFlag, setFormVatFlag] = useState("Y")
  const [formVatRate, setFormVatRate] = useState(7.0)
  const [formWarehouse, setFormWarehouse] = useState("W01")
  const [formCurrencyType, setFormCurrencyType] = useState("BHT")
  const [formExchangeRate, setFormExchangeRate] = useState(1.0000)

  // 2-Tab Workflow & GL Distribution (AS/400 GSKGT1 matching APM130 ภาพที่ 2-3)
  const [formTab, setFormTab] = useState<"items" | "gl">("items")
  const [glLines, setGlLines] = useState<GLLine[]>([])

  // Quick Table Search
  const [itemSearchText, setItemSearchText] = useState("")

  // Form Line Items: Initialize with 1 blank row per user request
  const [formLines, setFormLines] = useState<FormLineItem[]>([createDefaultBlankLine()])

  // Vendor Lookup Modal
  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [vendorSearch, setVendorSearch] = useState("")
  const [vendorList, setVendorList] = useState<any[]>([])
  const [loadingVendors, setLoadingVendors] = useState(false)

  // Item Lookup Modal
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [itemSearch, setItemSearch] = useState("")
  const [itemList, setItemList] = useState<any[]>([])
  const [loadingItems, setLoadingItems] = useState(false)
  const [activeLineIndex, setActiveLineIndex] = useState<number | null>(null)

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
      } else if (e.key === "F2" && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        if (viewMode === "detail") {
          handleOpenVendorModal()
        }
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
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "detail" && isEditMode) {
          setIsPrintModalOpen(true)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        }
      } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
        if (viewMode === "detail" && tag !== "textarea" && tag !== "button" && !vendorModalOpen && !itemModalOpen && !isCancelModalOpen && !isPrintModalOpen && !submitting) {
          e.preventDefault()
          handleSaveReceipt()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedReceiptNo, isEditMode, vendorModalOpen, itemModalOpen, isCancelModalOpen, isPrintModalOpen, formCompany, formBranch, formVendorCode, formLines, submitting])

  // ─── HANDLERS ───────────────────────────────────────────────────────
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setFormCompany(filterCompany !== "ALL" ? filterCompany : "99")
    setFormBranch(filterBranch !== "ALL" ? filterBranch : "00")
    setFormDocCode("611")
    setFormReceiptNo(null)
    const todayStr = getTodayAS400Date()
    setFormReceiptDate(todayStr)
    setFormVendorCode("")
    setFormVendorName("")
    setFormContactPerson("")
    setFormNotes("")
    setFormDeptCode("01")
    setFormTaxInvoiceNo("")
    setFormTaxInvoiceDate(todayStr)
    setFormPaymentType("C")
    setFormCreditTerm(30)
    setFormDueDate(calculateDueDate(todayStr, 30))
    setFormVatIncluded("E")
    setFormVatType("1")
    setFormVatFlag("Y")
    setFormVatRate(7.0)
    setFormWarehouse("W01")
    setFormCurrencyType("BHT")
    setFormExchangeRate(1.0000)
    setItemSearchText("")
    setFormLines([createDefaultBlankLine("W01")])
    setFormTab("items")
    setGlLines([])
    setViewMode("detail")
  }

  const handleOpenDetail = async (receipt: NonPoReceiptItem) => {
    setSelectedReceiptNo(receipt.receipt_no)
    setSelectedReceiptItem(receipt)
    setIsEditMode(true)
    setLoading(true)
    try {
      const docParam = receipt.doc_code ? `&doc_code=${encodeURIComponent(receipt.doc_code)}` : ""
      const brnParam = receipt.branch_code ? `&branch_code=${encodeURIComponent(receipt.branch_code)}` : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts/${receipt.receipt_no}?company_code=${receipt.company_code || "ALL"}${docParam}${brnParam}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success) {
          setDetailReceiptData(json.receipt)
          setFormCompany(json.receipt.company_code || receipt.company_code || "99")
          setFormBranch(json.receipt.branch_code || receipt.branch_code || "00")
          setFormDocCode(json.receipt.doc_code)
          setFormReceiptNo(json.receipt.receipt_no)
          setFormReceiptDate(json.receipt.receipt_date_formatted)
          setFormVendorCode(json.receipt.vendor_code)
          setFormVendorName(json.receipt.vendor_name)
          setFormContactPerson(json.receipt.contact_person || "")
          setFormNotes(json.receipt.notes || "")
          setFormDeptCode(json.receipt.department_code || "01")
          setFormTaxInvoiceNo(json.receipt.tax_invoice_no !== "-" ? json.receipt.tax_invoice_no : "")
          setFormTaxInvoiceDate(json.receipt.tax_invoice_date_formatted || "")
          setFormPaymentType(json.receipt.payment_type || "C")
          const term = json.receipt.credit_term || 0
          setFormCreditTerm(term)
          setFormDueDate(json.receipt.due_date_formatted || calculateDueDate(json.receipt.receipt_date_formatted, term))
          setFormCurrencyType(json.receipt.currency_type || "BHT")
          setFormExchangeRate(Number(json.receipt.exchange_rate) || 1.0000)
          setFormVatFlag(json.receipt.vat_flag || "Y")
          setFormVatType(json.receipt.vat_type || "1")
          setFormVatIncluded(json.receipt.vat_included || (json.receipt.vat_flag === "N" ? "N" : "E"))
          setFormVatRate(json.receipt.vat_rate || 7.0)
          setItemSearchText("")
          setFormLines((json.receipt.items || []).map((it: any) => ({
            seq_no: it.seq_no,
            item_code: it.item_code,
            item_name: it.item_name,
            color_code: it.color_code || "",
            chassis_no: it.chassis_no || "",
            engine_no: it.engine_no || "",
            received_qty: Number(it.received_qty) || 0,
            received_qty2: Number(it.received_qty2) || 0,
            unit_cost: Number(it.unit_cost) || 0,
            unit_cost2: Number(it.unit_cost2) || 0,
            warehouse_code: it.warehouse_code || "W01",
            notes: it.notes || "",
            status: it.status || "ปกติ (A)",
          })))
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
      setFormTab("items")
      setGlLines([])
      setViewMode("detail")
    }
  }

  const handleAddLine = () => {
    setFormLines(prev => [
      ...prev,
      createDefaultBlankLine(formWarehouse)
    ])
  }

  const handleRemoveLine = (index: number) => {
    setFormLines(prev => {
      const filtered = prev.filter((_, idx) => idx !== index)
      if (filtered.length === 0) {
        return [createDefaultBlankLine(formWarehouse)]
      }
      return filtered
    })
  }

  const handleLineChange = (index: number, field: keyof FormLineItem, val: any) => {
    setFormLines(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: val }
      return updated
    })
  }

  // ── Vendor Lookup Modal & Auto-fill ──
  const handleOpenVendorModal = async () => {
    setVendorModalOpen(true)
    setVendorSearch(formVendorCode || "")
    setLoadingVendors(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(formVendorCode || "")}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setVendorList(data || [])
      }
    } catch (e) {
      console.error("Failed to load vendors", e)
    } finally {
      setLoadingVendors(false)
    }
  }

  const handleSearchVendors = async () => {
    setLoadingVendors(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(vendorSearch)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setVendorList(data || [])
      }
    } catch (e) {
      console.error("Failed to load vendors", e)
    } finally {
      setLoadingVendors(false)
    }
  }

  const handleSelectVendor = (v: any) => {
    setFormVendorCode(v.vendor_code)
    setFormVendorName(v.vendor_name_th || v.vendor_name_en || "")
    if (v.contact_person) {
      setFormContactPerson(v.contact_person)
    }
    if (v.credit_term) {
      setFormCreditTerm(v.credit_term)
      setFormDueDate(calculateDueDate(formReceiptDate, v.credit_term))
    }
    setVendorModalOpen(false)
  }

  const handleVendorCodeBlur = async () => {
    const code = formVendorCode.trim()
    if (!code) {
      setFormVendorName("")
      return
    }
    try {
      // 1. Try vendor info endpoint
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm110/vendor-info?vendor_code=${encodeURIComponent(code)}&company_code=${formCompany}&dept_code=${formDeptCode}`
      )
      if (res.ok) {
        const vInfo = await res.json()
        if (vInfo && (vInfo.vendor_code || vInfo.vendor_name_th)) {
          setFormVendorCode(vInfo.vendor_code || code)
          setFormVendorName(vInfo.vendor_name_th || "")
          if (vInfo.contact_person) {
            setFormContactPerson(vInfo.contact_person)
          }
          if (vInfo.credit_term) {
            setFormCreditTerm(vInfo.credit_term)
            setFormDueDate(calculateDueDate(formReceiptDate, vInfo.credit_term))
          }
          return
        }
      }
      // 2. Fallback to vendor search endpoint
      const res2 = await fetch(`${API_BASE}/api/purchasing/apm110/vendors?search=${encodeURIComponent(code)}&limit=10`)
      if (res2.ok) {
        const list = await res2.json()
        const found = list?.find((v: any) => v.vendor_code?.trim() === code) || list?.[0]
        if (found) {
          setFormVendorCode(found.vendor_code)
          setFormVendorName(found.vendor_name_th || found.vendor_name_en || "")
          if (found.contact_person) {
            setFormContactPerson(found.contact_person)
          }
          if (found.credit_term) {
            setFormCreditTerm(found.credit_term)
            setFormDueDate(calculateDueDate(formReceiptDate, found.credit_term))
          }
          return
        }
      }
      setFormVendorName(`ผู้จำหน่าย ${code}`)
    } catch (e) {
      console.error("Failed to lookup vendor", e)
      setFormVendorName(`ผู้จำหน่าย ${code}`)
    }
  }

  // ── Item Lookup Modal & Auto-fill (For all doc codes: 611 car, 614 parts/expenses) ──
  const handleOpenItemModal = async (index: number) => {
    setActiveLineIndex(index)
    setItemModalOpen(true)
    setItemSearch(formLines[index]?.item_code || "")
    setLoadingItems(true)
    try {
      const poTypeParam = formDocCode === "611" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(formLines[index]?.item_code || "")}${poTypeParam}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setItemList(data || [])
      }
    } catch (e) {
      console.error("Failed to load products", e)
    } finally {
      setLoadingItems(false)
    }
  }

  const handleSearchItems = async () => {
    setLoadingItems(true)
    try {
      const poTypeParam = formDocCode === "611" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(itemSearch)}${poTypeParam}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setItemList(data || [])
      }
    } catch (e) {
      console.error("Failed to load products", e)
    } finally {
      setLoadingItems(false)
    }
  }

  const handleSelectItem = (item: any) => {
    let targetIdx = activeLineIndex
    if (targetIdx === null || targetIdx >= formLines.length) {
      const emptyIdx = formLines.findIndex(l => !l.item_code.trim())
      if (emptyIdx >= 0) {
        targetIdx = emptyIdx
      } else {
        targetIdx = formLines.length
      }
    }

    if (targetIdx < formLines.length) {
      handleLineChange(targetIdx, "item_code", item.product_code || "")
      handleLineChange(targetIdx, "item_name", item.name_th || item.name_en || item.product_code || "")
      if (item.cost1 && formLines[targetIdx].unit_cost === 0) {
        handleLineChange(targetIdx, "unit_cost", item.cost1)
      }
      if (item.default_warehouse) {
        handleLineChange(targetIdx, "warehouse_code", item.default_warehouse)
      }
    } else {
      setFormLines(prev => [
        ...prev,
        {
          item_code: item.product_code || "",
          item_name: item.name_th || item.name_en || item.product_code || "",
          color_code: "",
          chassis_no: "",
          engine_no: "",
          received_qty: 1,
          received_qty2: 0,
          unit_cost: item.cost1 || 0,
          unit_cost2: 0,
          warehouse_code: item.default_warehouse || formWarehouse || "W01",
          notes: "",
          status: "ปกติ (A)",
        }
      ])
    }
    setItemModalOpen(false)
  }

  const handleItemCodeBlur = async (index: number) => {
    const code = formLines[index]?.item_code?.trim()
    if (!code) {
      handleLineChange(index, "item_name", "")
      return
    }
    try {
      const poTypeParam = formDocCode === "611" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(code)}${poTypeParam}&limit=10`)
      if (res.ok) {
        const items = await res.json()
        const found = items?.find((i: any) => i.product_code?.trim().toLowerCase() === code.toLowerCase()) || items?.[0]
        if (found) {
          handleLineChange(index, "item_name", found.name_th || found.product_code)
          if (found.cost1 && formLines[index].unit_cost === 0) {
            handleLineChange(index, "unit_cost", found.cost1)
          }
          if (found.default_warehouse && !formLines[index].warehouse_code) {
            handleLineChange(index, "warehouse_code", found.default_warehouse)
          }
        }
      }
    } catch {
      // Keep existing name
    }
  }

  // Filter lines for quick search in table
  const displayedLines = useMemo(() => {
    if (!itemSearchText.trim()) {
      return formLines.map((line, idx) => ({ ...line, originalIndex: idx }))
    }
    const q = itemSearchText.trim().toLowerCase()
    return formLines
      .map((line, idx) => ({ ...line, originalIndex: idx }))
      .filter(line =>
        (line.item_code || "").toLowerCase().includes(q) ||
        (line.item_name || "").toLowerCase().includes(q) ||
        (line.chassis_no || "").toLowerCase().includes(q) ||
        (line.color_code || "").toLowerCase().includes(q) ||
        (line.engine_no || "").toLowerCase().includes(q) ||
        (line.notes || "").toLowerCase().includes(q)
      )
  }, [formLines, itemSearchText])

  // Calculations (APM130 Standard: Exclude, Include, No VAT)
  const lineItemsSum = useMemo(() => {
    return formLines.reduce((sum, ln) => sum + (Number(ln.received_qty) * Number(ln.unit_cost)), 0)
  }, [formLines])

  const { calculatedBeforeVat, calculatedVatAmount, calculatedNetAmount } = useMemo(() => {
    const gross = lineItemsSum
    if (gross <= 0) {
      return { calculatedBeforeVat: 0.00, calculatedVatAmount: 0.00, calculatedNetAmount: 0.00 }
    }

    if (formVatIncluded === "I") {
      // รวมใน (Include): gross คือยอดรวมสุทธิ -> ถอดภาษี 7/107
      const vat = Math.round((gross * 7 / 107) * 100) / 100
      const net = Math.round((gross - vat) * 100) / 100
      return { calculatedBeforeVat: net, calculatedVatAmount: vat, calculatedNetAmount: gross }
    } else if (formVatIncluded === "E") {
      // แยกนอก (Exclude): gross คือยอดก่อนภาษี -> คิด VAT 7% เพิ่ม
      const vat = Math.round((gross * 0.07) * 100) / 100
      const total = Math.round((gross + vat) * 100) / 100
      return { calculatedBeforeVat: gross, calculatedVatAmount: vat, calculatedNetAmount: total }
    } else {
      // ไม่มีภาษี (No VAT)
      return { calculatedBeforeVat: gross, calculatedVatAmount: 0.00, calculatedNetAmount: gross }
    }
  }, [lineItemsSum, formVatIncluded])

  const calculatedSubtotal = calculatedBeforeVat
  const calculatedTotalAmount = calculatedNetAmount

  // ── Auto-generate G/L Distribution (AS/400 GSKGT1 matching APM130 ภาพที่ 2-3) ──
  useEffect(() => {
    if (viewMode !== "detail") return

    const prefix = `${formBranch}-${formDeptCode}`
    const vendorShort = (formVendorName || "").split(" ")[0] || formVendorCode || ""
    const firstLine = formLines[0]
    const narrative = `INV.${formTaxInvoiceNo || "-"} ,${firstLine?.chassis_no || firstLine?.item_code || "-"},${vendorShort}`

    const beforeVat = calculatedBeforeVat
    const vat = calculatedVatAmount
    const net = calculatedNetAmount

    if (beforeVat <= 0 && net <= 0) {
      setGlLines([])
      return
    }

    if (formDocCode === "611") {
      // 🚗 AS/400 DCD 405 (รับรถยนต์ / Car)
      const lines: GLLine[] = [
        {
          rc_no: 1,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "0-7-21-01",
          account_name: "สินค้ารถยนต์ในสต็อก / สินค้าระหว่างทาง",
          description: narrative,
          debit: beforeVat,
          credit: 0,
          status: "ปกติ",
        },
        {
          rc_no: 2,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "9-1-21-01",
          account_name: "ต้นทุนส่งมอบรถยนต์",
          description: narrative,
          debit: 0,
          credit: beforeVat,
          status: "ปกติ",
        },
        {
          rc_no: 3,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "9-1-11-01",
          account_name: "สต็อกรถยนต์สำเร็จรูป",
          description: narrative,
          debit: beforeVat,
          credit: 0,
          status: "ปกติ",
        },
      ]

      if (vat > 0) {
        lines.push({
          rc_no: 4,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-4-10-00",
          account_name: "ภาษีซื้อ 7%",
          description: narrative,
          debit: vat,
          credit: 0,
          status: "ปกติ",
        })
        lines.push({
          rc_no: 5,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-3-01-00",
          account_name: `เจ้าหนี้การค้า ${vendorShort}`,
          description: narrative,
          debit: 0,
          credit: net,
          status: "ปกติ",
        })
      } else {
        lines.push({
          rc_no: 4,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "5-3-01-00",
          account_name: `เจ้าหนี้การค้า ${vendorShort}`,
          description: narrative,
          debit: 0,
          credit: net,
          status: "ปกติ",
        })
      }
      setGlLines(lines)
    } else {
      // 📦 AS/400 DCD 404 (ทั่วไป / อุปกรณ์ / Non-PO)
      const lines: GLLine[] = [
        {
          rc_no: 1,
          sq_no: 1,
          prefix_code: prefix,
          account_code: "1-1-20-00",
          account_name: "สินค้าคงคลังอะไหล่และอุปกรณ์",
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
    }
  }, [
    viewMode,
    formLines,
    formDocCode,
    formBranch,
    formDeptCode,
    formVendorCode,
    formVendorName,
    formTaxInvoiceNo,
    calculatedBeforeVat,
    calculatedVatAmount,
    calculatedNetAmount,
  ])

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
    const validLines = formLines.filter(l => l.item_code.trim() !== "" || l.item_name.trim() !== "" || l.chassis_no.trim() !== "")
    if (validLines.length === 0) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุข้อมูลสินค้าอย่างน้อย 1 รายการ" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        doc_code: formDocCode,
        receipt_date: formReceiptDate,
        vendor_code: formVendorCode.trim(),
        contact_person: formContactPerson.trim(),
        department_code: formDeptCode,
        tax_invoice_no: formTaxInvoiceNo.trim(),
        tax_invoice_date: formTaxInvoiceDate.trim(),
        payment_type: formPaymentType,
        credit_term: Number(formCreditTerm) || 0,
        due_date: formDueDate.trim(),
        warehouse_code: formWarehouse,
        currency_type: formCurrencyType.trim() || "BHT",
        exchange_rate: Number(formExchangeRate) || 1.0000,
        notes: formNotes.trim(),
        vat_flag: formVatIncluded === "N" ? "N" : "Y",
        vat_type: formVatIncluded === "N" ? "" : formVatType,
        vat_included: formVatIncluded,
        vat_rate: formVatIncluded === "N" ? 0.0 : 7.0,
        items: validLines.map(l => ({
          item_code: (l.item_code.trim() || "MISC"),
          item_name: (l.item_name.trim() || l.item_code.trim() || "รายการสินค้า"),
          color_code: l.color_code.trim(),
          chassis_no: l.chassis_no.trim(),
          engine_no: (l.engine_no || "").trim(),
          received_qty: Number(l.received_qty) || 1,
          received_qty2: Number(l.received_qty2) || 0,
          unit_cost: Number(l.unit_cost) || 0,
          unit_cost2: Number(l.unit_cost2) || 0,
          warehouse_code: l.warehouse_code || formWarehouse,
          notes: l.notes.trim(),
          status: l.status || "A",
        }))
      }

      const url = isEditMode
        ? `${API_BASE}/api/purchasing/apm140/receipts/${formReceiptNo}`
        : `${API_BASE}/api/purchasing/apm140/receipts`
      const method = isEditMode ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "เกิดข้อผิดพลาดในการบันทึกใบรับสินค้า")
      }

      setFeedbackMsg({
        type: "success",
        text: isEditMode
          ? `แก้ไขใบรับสินค้าไม่อ้างอิง PO เลขที่ #${formReceiptNo} เรียบร้อยแล้ว`
          : `บันทึกใบรับสินค้าไม่อ้างอิง PO เลขที่ #${json.receipt_no} เรียบร้อยแล้ว`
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
      const docParam = selectedReceiptItem?.doc_code ? `&doc_code=${encodeURIComponent(selectedReceiptItem.doc_code)}` : ""
      const brnParam = selectedReceiptItem?.branch_code ? `&branch_code=${encodeURIComponent(selectedReceiptItem.branch_code)}` : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm140/receipts/${selectedReceiptNo}/cancel?company_code=${selectedReceiptItem?.company_code || formCompany || "ALL"}${docParam}${brnParam}`, {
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
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบรับสินค้าไม่อ้างอิง PO (Bounded Viewport & Locked Footer per Rule 12)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ใบรับสินค้าทั่วไปไม่อ้างอิงใบสั่งซื้อ (APM140 — Non-PO Goods Receipt)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM140
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{receipts.length}</strong> รายการ · ยอดเงินรับรวมทั้งสิ้น <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* Filter Panel (shrink-0) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* ประเภทรับ */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ประเภทรับ</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="611">611 — รับรถยนต์ (Car)</option>
                  <option value="614">614 — รับอุปกรณ์/พิเศษ (Non-PO)</option>
                </select>
              </div>

              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — อีซูซุอันดามันเซลส์</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="ALL">ทุกสาขา (ALL)</option>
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
                  <option value="01">01 — แผนกทั่วไป</option>
                  <option value="10">10 — แผนกขาย</option>
                  <option value="20">20 — แผนกบริการ</option>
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
                    <option value="A">ปกติ (Active)</option>
                    <option value="I">ยกเลิก (Inactive)</option>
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
                    placeholder="เลขที่ใบรับ, ผู้ขาย, สินค้า, แชสซี..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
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
                  <TableHead className="w-28 text-center font-bold">ประเภทใบรับ</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">เลขที่ใบรับของ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่รับของ</TableHead>
                  <TableHead className="w-28 font-bold font-mono">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">ก่อนภาษี</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">หลังภาษี</TableHead>
                  <TableHead className="min-w-[140px] font-bold">หมายเหตุ</TableHead>
                  <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                        <span>กำลังดึงข้อมูลใบรับสินค้าทั่วไป...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedReceipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-12 text-muted-foreground">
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
                        className={`h-8 cursor-pointer transition-colors border-b border-border/50 ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        {/* 1. ลำดับ / ตัวชี้เลือก */}
                        <TableCell className="text-center text-muted-foreground font-mono py-1">
                          {isSelected ? <span className="text-blue-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                        </TableCell>

                        {/* 2. ประเภทใบรับ (แทนที่ช่องรายการ) */}
                        <TableCell className="text-center py-1">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-medium border ${
                              item.doc_code === "611"
                                ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300"
                                : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300"
                            }`}
                          >
                            {item.doc_code === "611" ? "รับรถยนต์" : "รับอุปกรณ์/พิเศษ"}
                          </span>
                        </TableCell>

                        {/* 3. เลขที่ใบรับของ */}
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                          {item.receipt_no}
                        </TableCell>

                        {/* 4. วันที่รับของ */}
                        <TableCell className="text-center font-mono py-1">
                          {item.receipt_date_formatted || "-"}
                        </TableCell>

                        {/* 5. เลขที่ใบกำกับ */}
                        <TableCell className="font-mono text-foreground py-1 truncate max-w-[130px]">
                          {item.tax_invoice_no}
                        </TableCell>

                        {/* 6. ผู้จำหน่าย / เจ้าหนี้ */}
                        <TableCell className="py-1 text-foreground truncate max-w-[200px]">
                          <span className="font-mono text-muted-foreground mr-1.5">{item.vendor_code}</span>
                          <span>{item.vendor_name}</span>
                        </TableCell>

                        {/* 7. ก่อนภาษี */}
                        <TableCell className="text-right font-mono py-1 text-slate-700 dark:text-slate-300">
                          {formatCurrency(item.amount_before_vat ?? item.received_amount ?? 0)}
                        </TableCell>

                        {/* 8. หลังภาษี */}
                        <TableCell className="text-right font-mono font-bold text-foreground py-1">
                          {formatCurrency(item.amount_after_vat ?? item.received_amount ?? 0)}
                        </TableCell>

                        {/* 9. หมายเหตุ */}
                        <TableCell className="py-1 text-muted-foreground truncate max-w-[160px] text-[11px]">
                          {item.notes || "-"}
                        </TableCell>

                        {/* 10. สถานะ (ย้ายไปหลังสุด ตามคำขอของผู้ใช้) */}
                        <TableCell className="text-center py-1">
                          <span
                            className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                              item.status === "A"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
                            }`}
                          >
                            {item.status === "A" ? "ปกติ" : "ยกเลิก"}
                          </span>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (shrink-0) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{receipts.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                  {totalAmountSum > 0 && (
                    <span className="ml-2 text-muted-foreground font-mono">
                      · ยอดเงินรับรวมทั้งสิ้น <strong className="text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                    </span>
                  )}
                </span>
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
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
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
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรายการ (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedReceiptItem}
                  onClick={() => selectedReceiptItem && handleOpenDetail(selectedReceiptItem)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Eye className="mr-1 h-3 w-3 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedReceiptItem}
                  onClick={() => setIsPrintModalOpen(true)}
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
                  onClick={fetchReceipts}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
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
          SCREEN 2: หน้าบันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ (Non-PO Goods Receipt)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Bar with Return Action (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 gap-1.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-rose-600" />
                  {isEditMode ? `แก้ไขใบรับสินค้า #${formReceiptNo}` : "บันทึกรับสินค้าไม่อ้างอิงใบสั่งซื้อ (APM140)"}
                  {isEditMode && (
                    <Badge
                      variant={selectedReceiptItem?.status === "I" ? "destructive" : "outline"}
                      className={cn(
                        "ml-2 text-xs font-normal",
                        selectedReceiptItem?.status !== "I" && "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
                      )}
                    >
                      {selectedReceiptItem?.status === "I" ? "สถานะ: ยกเลิก" : "สถานะ: ปกติ"}
                    </Badge>
                  )}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge className="bg-blue-600 text-white text-xs">
                {formDocCode === "611" ? "รับรถยนต์" : "รับอุปกรณ์/พิเศษ"}
              </Badge>
              <Badge variant="outline" className="text-xs font-mono">
                งวดบัญชี {formReceiptDate ? formReceiptDate.slice(3) : "10/26"}
              </Badge>
            </div>
          </div>

          {/* Main Body (flex-1 min-h-0 flex flex-col p-3 gap-2 overflow-hidden) */}
          <div className="flex-1 min-h-0 flex flex-col gap-2 p-3 overflow-hidden">
            {/* Form Header Box (AS/400 APM140 - BIKPT1 Header per ERP Compact Form Standard h-7) */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2 text-xs shrink-0">
              <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-rose-600" />
                  <span>1. ข้อมูลหัวเอกสารและใบส่งของ / ใบกำกับภาษี (AS/400 BIKPT1)</span>
                </div>
              </div>

            {/* Row 1: Document / Company / Branch / Dept / Receipt No / Date (6 columns in 1 line on desktop) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. ประเภทรับ / รหัสเอกสารรับ */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสเอกสารรับ <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={isEditMode}
                  value={formDocCode}
                  onChange={(e) => setFormDocCode(e.target.value)}
                  className={cn(
                    "w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500",
                    isEditMode && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                >
                  <option value="611">611 — รับรถยนต์ (Car)</option>
                  <option value="614">614 — รับอุปกรณ์/พิเศษ (Non-PO)</option>
                </select>
              </div>

              {/* 2. รหัสบริษัท */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสบริษัท <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={isEditMode}
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  className={cn(
                    "w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500",
                    isEditMode && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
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
                  disabled={isEditMode}
                  value={formBranch}
                  onChange={(e) => setFormBranch(e.target.value)}
                  className={cn(
                    "w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500",
                    isEditMode && "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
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
                  {!isEditMode && (
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-normal">
                      (ระบบรันอัตโนมัติ)
                    </span>
                  )}
                </div>
                <Input
                  disabled
                  value={formReceiptNo ? String(formReceiptNo) : "(ระบบรันอัตโนมัติ)"}
                  className={cn(
                    "h-7 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                    isEditMode ? "!text-red-700 dark:!text-red-400 [&:disabled]:!opacity-100 [&:disabled]:[-webkit-text-fill-color:#b91c1c]" : "text-blue-600 dark:text-blue-400"
                  )}
                />
              </div>

              {/* 6. วันที่รับของ */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  วันที่รับของ (DD/MM/YY)
                </label>
                <AS400DatePicker
                  value={formReceiptDate}
                  onChange={(v) => {
                    setFormReceiptDate(v)
                    if (formCreditTerm && formPaymentType !== "S") {
                      setFormDueDate(calculateDueDate(v, formCreditTerm))
                    }
                  }}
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
                    onClick={handleOpenVendorModal}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <Search className="w-3 h-3" /> ค้นหาผู้ขาย (F2)
                  </button>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={formVendorCode}
                    onChange={(e) => setFormVendorCode(e.target.value)}
                    onBlur={handleVendorCodeBlur}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleVendorCodeBlur()
                      } else if (e.key === "F2") {
                        e.preventDefault()
                        handleOpenVendorModal()
                      }
                    }}
                    maxLength={5}
                    placeholder="รหัส"
                    className="w-20 h-7 font-mono text-xs font-bold bg-white dark:bg-slate-800"
                  />
                  <Input
                    disabled
                    value={formVendorName}
                    placeholder="(แสดงอัตโนมัติ)"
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
              <div className="min-w-[105px]">
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">วันที่ใบส่งของ</label>
                <AS400DatePicker
                  value={formTaxInvoiceDate}
                  onChange={setFormTaxInvoiceDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* 11. คลังรับสินค้า */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">คลังรับสินค้า</label>
                <select
                  value={formWarehouse}
                  onChange={(e) => setFormWarehouse(e.target.value)}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="W01">W01 — สินค้าหลัก</option>
                  <option value="GD1">GD1 — ทั่วไป</option>
                  <option value="W02">W02 — อะไหล่</option>
                </select>
              </div>
            </div>

            {/* Row 3: ประเภทชำระ / เครดิต & ครบกำหนดจ่าย / สกุลเงิน & อัตราแลกเปลี่ยน / การคิดภาษี & ประเภท / หมายเหตุ (รวมเหลือ 3 แถวพอ) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* 12. ประเภทการชำระ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">ประเภทชำระ</label>
                <select
                  value={formPaymentType}
                  onChange={(e) => {
                    const pt = e.target.value
                    setFormPaymentType(pt)
                    if (pt === "S") {
                      setFormCreditTerm(0)
                      setFormDueDate(formReceiptDate)
                    } else if (formCreditTerm === 0) {
                      setFormCreditTerm(30)
                      setFormDueDate(calculateDueDate(formReceiptDate, 30))
                    }
                  }}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="C">C — เงินเชื่อ</option>
                  <option value="S">S — เงินสด</option>
                </select>
              </div>

              {/* 13. เครดิตเทอม & วันครบกำหนดจ่าย (ตาม AS/400 Credit Term 30 14/11/26) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-600 dark:text-slate-400 font-medium text-xs truncate">
                    เครดิต (วัน) / ครบกำหนด
                  </label>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
                    {formDueDate || "-"}
                  </span>
                </div>
                <div className="flex gap-1.5 items-center">
                  <Input
                    type="number"
                    disabled={formPaymentType === "S"}
                    value={formCreditTerm}
                    onChange={(e) => {
                      const days = Number(e.target.value) || 0
                      setFormCreditTerm(days)
                      setFormDueDate(calculateDueDate(formReceiptDate, days))
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-16 h-7 text-xs font-mono text-right"
                  />
                  <div className="flex-1 min-w-[95px]">
                    <AS400DatePicker
                      disabled={formPaymentType === "S"}
                      value={formDueDate}
                      onChange={setFormDueDate}
                      placeholder="DD/MM/YY"
                    />
                  </div>
                </div>
              </div>

              {/* 14. สกุลเงิน / อัตราแลกเปลี่ยน */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs truncate">
                  สกุลเงิน / อัตราแลกเปลี่ยน
                </label>
                <div className="flex gap-1.5 items-center">
                  <select
                    value={formCurrencyType}
                    onChange={(e) => {
                      const ct = e.target.value
                      setFormCurrencyType(ct)
                      if (ct === "BHT" || ct === "THB") {
                        setFormExchangeRate(1.0000)
                      }
                    }}
                    className="w-20 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <option value="BHT">BHT</option>
                    <option value="USD">USD</option>
                    <option value="JPY">JPY</option>
                    <option value="EUR">EUR</option>
                  </select>
                  <Input
                    type="number"
                    step="0.0001"
                    min={0}
                    value={formExchangeRate}
                    onChange={(e) => setFormExchangeRate(Number(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 min-w-0 h-7 text-xs font-mono text-right"
                  />
                </div>
              </div>

              {/* 15. การคิดภาษี (VAT) / ประเภท */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs truncate">
                  การคิดภาษี / ประเภท
                </label>
                <div className="flex gap-1.5 items-center">
                  <select
                    value={formVatIncluded}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormVatIncluded(val)
                      if (val === "N") {
                        setFormVatFlag("N")
                        setFormVatRate(0.0)
                      } else {
                        setFormVatFlag("Y")
                        setFormVatRate(7.0)
                      }
                    }}
                    className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <option value="E">แยกภาษี (Exclude)</option>
                    <option value="I">รวมภาษี (Include)</option>
                    <option value="N">ไม่มีภาษี (No VAT)</option>
                  </select>
                  {formVatIncluded !== "N" && (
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
                  )}
                </div>
              </div>

              {/* 16. หมายเหตุ (Note Description) - 2 คอลัมน์ เหมือน APM110 */}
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

          {/* CARD 2: 2-TAB WORKFLOW (1. รายการสินค้าในใบรับ / 2. การลงบัญชีแยกประเภท G/L) */}
          <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Tab Navigation Bar matching APM130 ภาพที่ 2-3 */}
            <div className="px-3 pt-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1">
                {/* Tab 1: รายการสินค้าในใบรับ */}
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
                  <span>รายการสินค้าในใบรับ</span>
                  {formLines.length > 0 && (
                    <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-semibold">
                      {formLines.length}
                    </span>
                  )}
                </button>

                {/* Tab 2: การลงบัญชีแยกประเภท (G/L) */}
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

              {/* Right: Quick Totals & Add Line Item button */}
              <div className="flex items-center gap-2 pb-1.5">
                <div className="flex items-center gap-2 px-3 py-1 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded-md">
                  <span className="text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                    ยอดรวมตัดรับสุทธิ:
                  </span>
                  <span className="font-mono font-bold text-xs text-fuchsia-700 dark:text-fuchsia-300">
                    {formatCurrency(calculatedNetAmount)} บาท
                  </span>
                </div>

                {formTab === "items" && selectedReceiptItem?.status !== "I" && (
                  <Button
                    size="sm"
                    type="button"
                    onClick={() => handleOpenItemModal(formLines.length)}
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> + เพิ่มรายการสินค้า
                  </Button>
                )}
              </div>
            </div>

            {/* TAB 1: รายการสินค้าในใบรับ */}
            {formTab === "items" && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* Quick search bar inside tab */}
                <div className="px-3 py-1.5 bg-slate-50/50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[11px] text-slate-500 font-medium">ตารางรายการสินค้า (AS/400 SCRCT1 & SCRDA1)</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500">ค้นหาในตาราง:</span>
                    <Input
                      value={itemSearchText}
                      onChange={(e) => setItemSearchText(e.target.value)}
                      placeholder="พิมพ์ค้นหา..."
                      className="h-6 text-xs w-44 bg-white dark:bg-slate-900 border-slate-300"
                    />
                  </div>
                </div>

                {/* Table */}
                <div className="flex-1 min-h-0 overflow-auto">
                  <Table className="w-full">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px]">ลำดับ</TableHead>
                    <TableHead className="w-20 text-center px-1 py-1.5 text-[11px]">รหัสสินค้า</TableHead>
                    <TableHead className="w-28 text-left px-1.5 py-1.5 text-[11px]">ชื่อสินค้า</TableHead>
                    <TableHead className="w-12 text-center px-0.5 py-1.5 text-[11px]">รหัสสี</TableHead>
                    <TableHead className="w-36 text-center px-1 py-1.5 text-[11px]">คัสซี / เลขตัวถัง</TableHead>
                    <TableHead className="w-24 text-center px-1 py-1.5 text-[11px]">เลขเครื่อง</TableHead>
                    <TableHead className="w-14 text-right px-0.5 py-1.5 text-[11px]">จำนวน (#1)</TableHead>
                    <TableHead className="w-12 text-right px-0.5 py-1.5 text-[11px]">จำนวน (#2)</TableHead>
                    <TableHead className="w-24 text-right px-1 py-1.5 text-[11px]">ราคา/หน่วย (#1)</TableHead>
                    <TableHead className="w-14 text-right px-0.5 py-1.5 text-[11px]">ราคา (#2)</TableHead>
                    <TableHead className="w-24 text-right px-1.5 py-1.5 text-[11px]">จำนวนเงิน (บาท)</TableHead>
                    <TableHead className="w-28 text-left px-1.5 py-1.5 text-[11px]">คำอธิบายรายการ</TableHead>
                    <TableHead className="w-20 text-center px-1 py-1.5 text-[11px]">สถานะ</TableHead>
                    <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px]">ลบ</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {displayedLines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={14} className="text-center py-8 text-slate-400">
                        ไม่พบรายการสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    displayedLines.map((line, index) => {
                      const originalIndex = line.originalIndex ?? index
                      const lineAmount = (Number(line.received_qty) || 0) * (Number(line.unit_cost) || 0)

                      return (
                        <TableRow key={`line-${originalIndex}`} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/50">
                          {/* 1. ลำดับ */}
                          <TableCell className="text-center font-mono font-medium text-slate-600 dark:text-slate-400 px-0.5 py-1 text-[11px]">
                            {originalIndex + 1}
                          </TableCell>

                          {/* 2. รหัสสินค้า */}
                          <TableCell className="text-center px-1 py-1">
                            <div className="relative flex items-center">
                              <Input
                                value={line.item_code}
                                onChange={(e) => handleLineChange(originalIndex, "item_code", e.target.value)}
                                onBlur={() => handleItemCodeBlur(originalIndex)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault()
                                    handleItemCodeBlur(originalIndex)
                                  } else if (e.key === "F4") {
                                    e.preventDefault()
                                    handleOpenItemModal(originalIndex)
                                  }
                                }}
                                className="h-7 text-xs font-mono font-bold text-center px-1 pr-6 w-full bg-white dark:bg-slate-800"
                              />
                              <button
                                type="button"
                                tabIndex={-1}
                                onClick={() => handleOpenItemModal(originalIndex)}
                                title="ค้นหารหัสสินค้า (F4)"
                                className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </TableCell>

                          {/* 3. ชื่อสินค้า (Readonly Dark Red font per Rule 5) */}
                          <TableCell className="text-left px-1 py-1">
                            <Input
                              readOnly
                              disabled
                              tabIndex={-1}
                              value={line.item_name || ""}
                              title={line.item_name || ""}
                              className="h-7 text-xs font-bold px-1.5 w-full bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-red-700 dark:text-red-400 truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            />
                          </TableCell>

                          {/* 4. รหัสสี */}
                          <TableCell className="text-center px-0.5 py-1">
                            <Input
                              value={line.color_code || ""}
                              maxLength={4}
                              onChange={(e) => handleLineChange(originalIndex, "color_code", e.target.value)}
                              className="h-7 text-xs font-mono text-center px-0.5 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 5. คัสซี / เลขตัวถัง */}
                          <TableCell className="text-center px-1 py-1">
                            <Input
                              value={line.chassis_no || ""}
                              maxLength={20}
                              onChange={(e) => handleLineChange(originalIndex, "chassis_no", e.target.value)}
                              className="h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 6. เลขเครื่อง */}
                          <TableCell className="text-center px-1 py-1">
                            <Input
                              value={line.engine_no || ""}
                              maxLength={20}
                              onChange={(e) => handleLineChange(originalIndex, "engine_no", e.target.value)}
                              className="h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 7. จำนวน (#1) */}
                          <TableCell className="text-right px-0.5 py-1">
                            <Input
                              type="number"
                              min={1}
                              value={line.received_qty}
                              onChange={(e) => handleLineChange(originalIndex, "received_qty", Number(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 8. จำนวน (#2) */}
                          <TableCell className="text-right px-0.5 py-1">
                            <Input
                              type="number"
                              min={0}
                              value={line.received_qty2 || 0}
                              onChange={(e) => handleLineChange(originalIndex, "received_qty2", Number(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 9. ราคา/หน่วย (#1) */}
                          <TableCell className="text-right px-1 py-1">
                            <Input
                              type="number"
                              step="0.01"
                              min={0}
                              value={line.unit_cost}
                              onChange={(e) => handleLineChange(originalIndex, "unit_cost", Number(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 10. ราคา (#2) */}
                          <TableCell className="text-right px-0.5 py-1">
                            <Input
                              type="number"
                              step="0.01"
                              min={0}
                              value={line.unit_cost2 || 0}
                              onChange={(e) => handleLineChange(originalIndex, "unit_cost2", Number(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 11. จำนวนเงิน (บาท) */}
                          <TableCell className="text-right px-1.5 py-1 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </TableCell>

                          {/* 12. คำอธิบายรายการ */}
                          <TableCell className="text-left px-1.5 py-1">
                            <Input
                              value={line.notes || ""}
                              maxLength={25}
                              onChange={(e) => handleLineChange(originalIndex, "notes", e.target.value)}
                              className="h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800"
                            />
                          </TableCell>

                          {/* 13. สถานะ */}
                          <TableCell className="text-center px-1 py-1">
                            <select
                              value={line.status || "A"}
                              onChange={(e) => handleLineChange(originalIndex, "status", e.target.value)}
                              className={cn(
                                "h-7 text-xs font-semibold rounded border px-1.5 py-0 w-full focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer transition-colors",
                                (line.status === "I" || line.status === "ยกเลิก")
                                  ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
                              )}
                            >
                              <option value="A" className="text-emerald-700 bg-white dark:bg-slate-900 font-medium">ปกติ</option>
                              <option value="I" className="text-rose-700 bg-white dark:bg-slate-900 font-medium">ยกเลิก</option>
                            </select>
                          </TableCell>

                          {/* 14. ลบ */}
                          <TableCell className="text-center px-0.5 py-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              type="button"
                              onClick={() => handleRemoveLine(originalIndex)}
                              className="h-6 w-6 p-0 mx-auto text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

                {/* Total Calculations Box (shrink-0) */}
                <div className="shrink-0 p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-end justify-between gap-4 text-xs">
                  <div className="text-slate-500">
                    {calculatedNetAmount > 0 && (
                      <div>
                        จำนวนเงินตัวอักษร: <strong className="text-slate-800 dark:text-slate-200">{thaiBahtText(calculatedNetAmount)}</strong>
                      </div>
                    )}
                  </div>
                  <div className="w-full md:w-80 space-y-1 font-mono">
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>มูลค่าสินค้าก่อนภาษี:</span>
                      <span>{formatCurrency(calculatedBeforeVat)} บาท</span>
                    </div>
                    {formVatIncluded !== "N" && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>ภาษีมูลค่าเพิ่ม ({formVatRate}%):</span>
                        <span>{formatCurrency(calculatedVatAmount)} บาท</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-300 dark:border-slate-700">
                      <span>ยอดเงินรับสุทธิ:</span>
                      <span className="text-blue-600 dark:text-blue-400">{formatCurrency(calculatedNetAmount)} บาท</span>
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
                      บันทึกเข้าผังบัญชีอัตโนมัติ (AS/400 ตาราง <strong>GSKGT1</strong> รหัสเอกสาร <strong>{formDocCode === "611" ? "405 (รถยนต์)" : "404 (ทั่วไป/อุปกรณ์)"}</strong>)
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="text-slate-500">รหัสเอกสาร G/L:</span>
                    <span className="font-bold text-blue-700 dark:text-blue-400">
                      {formDocCode === "611" ? "405" : "404"}
                    </span>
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
                            ยังไม่มีรายการลงบัญชี (ระบบจะคำนวณและแสดงอัตโนมัติเมื่อระบุรายการสินค้า)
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
                    {formDocCode === "611" 
                      ? "* ระบบผูกผังบัญชีรถยนต์อัตโนมัติ: เดบิตสต็อกรถยนต์ (0-7-21-01 / 9-1-11-01) • ภาษีซื้อ 7% (5-4-10-00) • เครดิตเจ้าหนี้การค้า (5-3-01-00)"
                      : "* ระบบผูกผังบัญชีสินค้าทั่วไป/อุปกรณ์อัตโนมัติ: เดบิตสินค้าคงคลัง (1-1-20-00) • ภาษีซื้อ 7% (0-9-30-00) • เครดิตเจ้าหนี้การค้าทั่วไป (5-3-55-00)"
                    }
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
            {selectedReceiptItem?.status !== "I" && (
              <Button
                size="sm"
                disabled={submitting || formLines.length === 0}
                onClick={handleSaveReceipt}
                className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-xs"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "กำลังบันทึก..." : (isEditMode ? "บันทึกการแก้ไข (Enter)" : "บันทึกรับสินค้า (Enter)")}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintModalOpen(true)}
              className="h-8 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
            >
              <Printer className="h-3.5 w-3.5 text-indigo-500" />
              พิมพ์ใบรับสินค้า (F2)
            </Button>

            {isEditMode && selectedReceiptItem?.status !== "I" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCancelModalOpen(true)}
                className="h-8 text-xs gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                ยกเลิกใบรับสินค้านี้ (F21)
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 text-xs text-slate-600"
            >
              ย้อนกลับ (F12)
            </Button>
          </div>

          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 px-3 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-300 font-medium"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบรับสินค้าไม่อ้างอิง PO (Print Voucher APM140P)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-indigo-600" />
              พิมพ์ใบรับสินค้าไม่อ้างอิงใบสั่งซื้อ — Receipt Voucher (APM140)
            </DialogTitle>
          </DialogHeader>

          {/* Printable Layout */}
          <div className="p-6 bg-white dark:bg-slate-900 border rounded-lg shadow-sm text-xs font-sans space-y-4 print:p-0 print:border-none">
            {/* Document Header */}
            <div className="border-b pb-3 flex justify-between items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  บริษัท ระยองอีซูซุเซลส์ จำกัด
                </h2>
                <p className="text-slate-500 text-[11px]">
                  99 หมู่ 1 ถ.สุขุมวิท ต.เนินพระ อ.เมืองระยอง จ.ระยอง 21000
                </p>
                <p className="text-slate-500 text-[11px]">เลขประจำตัวผู้เสียภาษี: 0105536000123</p>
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
        <DialogContent showClose={false} className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              ยืนยันการยกเลิกใบรับสินค้า #{selectedReceiptNo}
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบรับสินค้านี้? เมื่อยกเลิกแล้ว:
            <br />• สถานะเอกสารจะเปลี่ยนเป็น <strong>&apos;I&apos; (Inactive)</strong>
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

      {/* ─────────────────────────────────────────────────────────────
          MODAL: ค้นหาผู้แทนจำหน่าย / เจ้าหนี้ (Vendor Search Modal F2)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={vendorModalOpen} onOpenChange={setVendorModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>ค้นหาข้อมูลผู้แทนจำหน่าย / เจ้าหนี้ (BIKVM1)</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearchVendors() }}
                  placeholder="พิมพ์รหัสผู้ขาย หรือ ชื่อผู้จำหน่าย แล้วกดค้นหา..."
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchVendors}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                  <TableRow>
                    <TableHead className="w-24 text-center font-bold">รหัสผู้ขาย</TableHead>
                    <TableHead className="font-bold">ชื่อผู้แทนจำหน่าย / เจ้าหนี้</TableHead>
                    <TableHead className="w-28 text-center font-bold">เครดิตเทอม</TableHead>
                    <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingVendors ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-blue-600" />
                        กำลังค้นหาข้อมูล...
                      </TableCell>
                    </TableRow>
                  ) : vendorList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                        ไม่พบข้อมูลผู้แทนจำหน่าย
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendorList.map((v: any) => (
                      <TableRow
                        key={v.vendor_code}
                        onDoubleClick={() => handleSelectVendor(v)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                          {v.vendor_name_th || v.vendor_name_en || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono">{v.credit_term || 30} วัน</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectVendor(v)}
                            className="h-6 text-[10px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="text-[11px] text-slate-400 text-right">
              (ดับเบิลคลิกที่แถว หรือกดปุ่ม &quot;เลือก&quot; เพื่อดึงข้อมูลเข้าสู่ฟอร์ม)
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVendorModalOpen(false)}
              className="h-7 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: ค้นหาสินค้า / อะไหล่ (Item Search Modal F4)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-600" />
              <span>{formDocCode === "611" ? "ค้นหาข้อมูลรถยนต์ (BIKPM1)" : "ค้นหาข้อมูลสินค้า / อะไหล่ (BIKPM1)"}</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  autoFocus
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearchItems() }}
                  placeholder={formDocCode === "611" ? "พิมพ์รหัสรถยนต์ หรือ ชื่อรุ่น แล้วกดค้นหา..." : "พิมพ์รหัสสินค้า หรือ ชื่อสินค้า แล้วกดค้นหา..."}
                  className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchItems}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3"
              >
                ค้นหา
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                  <TableRow>
                    <TableHead className="w-28 text-center font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="font-bold">ชื่อสินค้า</TableHead>
                    <TableHead className="w-24 text-right font-bold">ราคาทุนมาตรฐาน</TableHead>
                    <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingItems ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-emerald-600" />
                        กำลังค้นหาข้อมูลสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : itemList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-slate-400">
                        ไม่พบข้อมูลสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    itemList.map((it: any) => (
                      <TableRow
                        key={it.product_code}
                        onDoubleClick={() => handleSelectItem(it)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                          {it.product_code}
                        </TableCell>
                        <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                          {it.name_th || it.name_en || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(it.cost1 || 0)}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            onClick={() => handleSelectItem(it)}
                            className="h-6 text-[10px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="text-[11px] text-slate-400 text-right">
              (ดับเบิลคลิกที่แถว หรือกดปุ่ม &quot;เลือก&quot; เพื่อดึงข้อมูลสินค้าเข้าสู่แถว)
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setItemModalOpen(false)}
              className="h-7 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
