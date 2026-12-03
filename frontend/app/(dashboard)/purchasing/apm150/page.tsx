"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  RotateCcw, FileText, Trash2, Calendar, Car, Package,
  CheckCircle2, Layers, FileCheck, ArrowRight,
  Pencil, ShoppingCart, PackageCheck, Zap, AlertCircle, Edit3
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { calcLevel1FromLevel2, calcLevel2FromLevel1, effectiveCvt, normalizeDualQty } from "@/lib/unit-conversion"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

// ─── INTERFACES ────────────────────────────────────────────────────────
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
  tax_inv_no?: string
  ref_doc_no: string
  ref_doc_date?: number
  ref_doc_date_formatted?: string
  narrative: string
  item_count?: number
  is_tax_filed?: boolean
  can_edit?: boolean
  is_editable?: boolean
  lock_reason?: string
}

interface WorkflowItem {
  seq_no: number
  product_code: string
  product_name?: string
  chassis_no: string
  engine_no: string
  color_code: string
  qty1: number
  qty2: number
  unit_cost1: number
  unit_cost2: number
  conv_qty?: number
  unit1?: string
  unit2?: string
  amount: number
  notes?: string
  status: string
}

interface GLLine {
  rc_no: number
  prefix_code: string
  account_code: string
  account_name: string
  description: string
  debit: number
  credit: number
  status?: string
}

interface VoucherItem {
  rc_no: number
  company_code: string
  branch_code: string
  dept_code: string
  fiscal_year: number
  doc_code: string
  voucher_no: string
  doc_date: number
  doc_date_formatted: string
  due_date: number
  due_date_formatted: string
  amount: number
  balance: number
  allocated_amt: number
  previous_cut_amount?: number
}

interface ReceivedVehicle {
  chassis_no: string
  engine_no: string
  product_code: string
  product_name: string
  color_code: string
  unit_cost1: number
  unit_cost2: number
  receipt_doc_no: number
  receipt_date_formatted: string
}

interface VendorLookupItem {
  vendor_code: string
  vendor_name_th: string
  vendor_name_en?: string
  address1?: string
  address2?: string
}

const createDefaultBlankLine = (): WorkflowItem => ({
  seq_no: 1,
  product_code: "",
  product_name: "",
  chassis_no: "",
  engine_no: "",
  color_code: "",
  qty1: 1,
  qty2: 0,
  unit_cost1: 0,
  unit_cost2: 0,
  conv_qty: 1,
  unit1: "",
  unit2: "",
  amount: 0,
  notes: "",
  status: "A"
})

export default function APM150Page() {
  const router = useRouter()

  // ─── STATE MANAGEMENT ───────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<"list" | "wizard" | "detail">("list")
  const [wizardStep, setWizardStep] = useState<1 | 2>(1)
  const [loading, setLoading] = useState(false)
  const [notes, setNotes] = useState<DebitCreditNoteItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [selectedDocNo, setSelectedDocNo] = useState<number | null>(null)
  const [selectedNoteItem, setSelectedNoteItem] = useState<DebitCreditNoteItem | null>(null)

  // Filters (List Screen)
  const [filterNoteType, setFilterNoteType] = useState<string>("ALL")
  const [filterDocCode, setFilterDocCode] = useState<string>("ALL")
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDepartment, setFilterDepartment] = useState<string>("ALL")
  const [filterDocStatus, setFilterDocStatus] = useState<"ALL" | "A" | "I">("ALL")
  const [filterStatus, setFilterStatus] = useState<"ALL" | "EDITABLE" | "LOCKED">("ALL")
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

  // Pagination (10 rows per page per Rule 12)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // ─── WIZARD STEP 1: HEADER & VAT SETTINGS (AS/400 SCRN02) ────────────
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formPeriod, setFormPeriod] = useState("10/26")
  const [formProcessDate, setFormProcessDate] = useState("12/10/26")
  const [formDocNo, setFormDocNo] = useState<number>(0)
  const [isEditMode, setIsEditMode] = useState(false)
  const [previewDocNo, setPreviewDocNo] = useState<number | null>(null)
  const [previewBookCode, setPreviewBookCode] = useState<string>("611")

  // Doc Type & Action
  const [formDocType, setFormDocType] = useState<"25" | "23">("25") // 25=Credit Note, 23=Debit Note
  const isDebitNote = formDocType === "23"
  const [formActionType, setFormActionType] = useState<"1" | "3" | "4">("3") // 1=Adj.Cost, 3=Goods Ret, 4=Cancel RV

  // Computed Document Code (e.g. 253, 251, 231...)
  const computedDocCode = useMemo(() => {
    return `${formDocType}${formActionType}`
  }, [formDocType, formActionType])

  const docCodeLabel = useMemo(() => {
    if (computedDocCode === "253") return "253 — ลดหนี้-ส่งคืนสินค้าผู้ขาย"
    if (computedDocCode === "251") return "251 — ลดหนี้-ปรับราคาซื้อ"
    if (computedDocCode === "254") return "254 — ลดหนี้-ยกเลิกใบรับสินค้า"
    if (computedDocCode === "231") return "231 — เพิ่มหนี้-ปรับราคาซื้อ"
    if (computedDocCode === "233") return "233 — ปรับเพิ่ม-คืนซื้อสินค้า"
    if (computedDocCode === "234") return "234 — เพิ่มหนี้-ยกเลิกใบรับสินค้า"
    return `${computedDocCode} — ปรับปรุงหนี้`
  }, [computedDocCode])

  // Vendor & Dept
  const [formProductType, setFormProductType] = useState<"CAR" | "OTHER">("CAR")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formVendorAddress, setFormVendorAddress] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("GD1")
  const [formWarehouseName, setFormWarehouseName] = useState("")

  // Tax Invoice / Adjust Amount
  const [formTaxInvNo, setFormTaxInvNo] = useState("")
  const [duplicateTaxInvError, setDuplicateTaxInvError] = useState<string | null>(null)
  const [checkingTaxInvDuplicate, setCheckingTaxInvDuplicate] = useState(false)
  const [formTaxInvDate, setFormTaxInvDate] = useState("")
  const [formTaxInvAmt, setFormTaxInvAmt] = useState<number>(0)
  const [formVatFlag, setFormVatFlag] = useState<"I" | "E" | "N">("I")
  const [formVatRate, setFormVatRate] = useState<number>(7)
  const [formVatAmount, setFormVatAmount] = useState<number>(0)
  const [formTotalAdjustAmount, setFormTotalAdjustAmount] = useState<number>(0)
  const [formNarrative, setFormNarrative] = useState("")

  // ─── WIZARD STEP 2: ITEMS / RETURNED VEHICLES (AS/400 SCRN04) ────────
  const [items, setItems] = useState<WorkflowItem[]>([createDefaultBlankLine()])

  // Item lookup modal & inline table search (APM140 format)
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [activeLineIndex, setActiveLineIndex] = useState<number | null>(null)
  const [itemSearch, setItemSearch] = useState("")
  const [itemList, setItemList] = useState<any[]>([])
  const [loadingItems, setLoadingItems] = useState(false)
  const [itemSearchText, setItemSearchText] = useState("")

  // Chassis lookup modal (iszdta.BIKSTY)
  const [chassisModalOpen, setChassisModalOpen] = useState(false)
  const [chassisSearch, setChassisSearch] = useState("")
  const [chassisList, setChassisList] = useState<any[]>([])
  const [loadingChassis, setLoadingChassis] = useState(false)

  // Calculated totals from items (in APM150, unit_cost1 & amount in table are always pre-VAT stock value per ICQ110C / AS/400 APM150)
  const lineItemsSum = useMemo(() => {
    return items
      .filter((it) => it.status !== "I")
      .reduce((sum, it) => sum + (Number(it.amount) || 0), 0)
  }, [items])

  const { calculatedSubtotal, calculatedVatAmount, calculatedGrandTotal } = useMemo(() => {
    const beforeVat = Math.round(lineItemsSum * 100) / 100
    if (beforeVat <= 0) {
      return { calculatedSubtotal: 0, calculatedVatAmount: 0, calculatedGrandTotal: 0 }
    }
    if (formVatFlag === "I" || formVatFlag === "E") {
      const vat = Math.round(beforeVat * (formVatRate / 100) * 100) / 100
      const total = Math.round((beforeVat + vat) * 100) / 100
      return { calculatedSubtotal: beforeVat, calculatedVatAmount: vat, calculatedGrandTotal: total }
    } else {
      return { calculatedSubtotal: beforeVat, calculatedVatAmount: 0, calculatedGrandTotal: beforeVat }
    }
  }, [lineItemsSum, formVatFlag, formVatRate])

  // Synchronize totals with form states automatically
  useEffect(() => {
    setFormTaxInvAmt(calculatedSubtotal)
    setFormVatAmount(calculatedVatAmount)
    setFormTotalAdjustAmount(calculatedGrandTotal)
    setBalanceLeft(calculatedGrandTotal)
  }, [calculatedSubtotal, calculatedVatAmount, calculatedGrandTotal])

  const [formTab, setFormTab] = useState<"items" | "gl">("items")
  const [glLines, setGlLines] = useState<GLLine[]>([])

  // Automatically compute balanced G/L lines (GSKGT1 Book 405 for CAR / Book 404 for GENERAL)
  useEffect(() => {
    if (calculatedGrandTotal <= 0) {
      setGlLines([])
      return
    }
    const pfx = `${formBranch || "00"}-${formDeptCode || "01"}`
    const firstChassis = items.find((l) => l.chassis_no)?.chassis_no || ""
    const firstProd = items.find((l) => l.product_code)?.product_code || ""
    const vendorShort = (formVendorName || formVendorCode || "").slice(0, 18)
    const invRef = formTaxInvNo ? `INV.${formTaxInvNo}` : (formDocType === "25" ? "CN" : "DN")
    const isCreditNote = formDocType === "25"

    if (formProductType === "CAR") {
      // Book 405 (สมุดรายวันซื้อรถยนต์): 5 lines matching APM130 (reversed for Credit Note 25)
      const descLine = `${invRef} ,${firstChassis || firstProd},${vendorShort}`
      const generated: GLLine[] = [
        {
          rc_no: 1,
          prefix_code: pfx,
          account_code: "0-7-21-01",
          account_name: "สินค้ารถยนต์ในสต็อก / สินค้าระหว่างทาง",
          description: descLine,
          debit: isCreditNote ? 0 : calculatedSubtotal,
          credit: isCreditNote ? calculatedSubtotal : 0,
          status: "A",
        },
        {
          rc_no: 2,
          prefix_code: pfx,
          account_code: "9-1-21-01",
          account_name: "ต้นทุนส่งมอบรถยนต์",
          description: descLine,
          debit: isCreditNote ? calculatedSubtotal : 0,
          credit: isCreditNote ? 0 : calculatedSubtotal,
          status: "A",
        },
        {
          rc_no: 3,
          prefix_code: pfx,
          account_code: "9-1-11-01",
          account_name: "สต็อกรถยนต์สำเร็จรูป",
          description: descLine,
          debit: isCreditNote ? 0 : calculatedSubtotal,
          credit: isCreditNote ? calculatedSubtotal : 0,
          status: "A",
        },
      ]
      if (calculatedVatAmount > 0) {
        generated.push({
          rc_no: generated.length + 1,
          prefix_code: pfx,
          account_code: "5-4-10-00",
          account_name: `ภาษีซื้อ ${formVatRate}%`,
          description: descLine,
          debit: isCreditNote ? 0 : calculatedVatAmount,
          credit: isCreditNote ? calculatedVatAmount : 0,
          status: "A",
        })
      }
      generated.push({
        rc_no: generated.length + 1,
        prefix_code: pfx,
        account_code: "5-3-01-00",
        account_name: `เจ้าหนี้การค้า ${vendorShort}`,
        description: descLine,
        debit: isCreditNote ? calculatedGrandTotal : 0,
        credit: isCreditNote ? 0 : calculatedGrandTotal,
        status: "A",
      })
      setGlLines(generated)
    } else {
      // Book 404 (สมุดรายวันซื้อทั่วไป/อะไหล่): 3 lines matching APM130 (reversed for Credit Note 25)
      const descLine = `${invRef} ,${firstProd},${vendorShort}`
      const generated: GLLine[] = [
        {
          rc_no: 1,
          prefix_code: pfx,
          account_code: "1-1-20-00",
          account_name: "สินค้าคงคลังอะไหล่และอุปกรณ์",
          description: descLine,
          debit: isCreditNote ? 0 : calculatedSubtotal,
          credit: isCreditNote ? calculatedSubtotal : 0,
          status: "A",
        },
      ]
      if (calculatedVatAmount > 0) {
        generated.push({
          rc_no: generated.length + 1,
          prefix_code: pfx,
          account_code: "0-9-30-00",
          account_name: `ภาษีซื้อรอนำส่ง / ภาษีซื้อ ${formVatRate}%`,
          description: descLine,
          debit: isCreditNote ? 0 : calculatedVatAmount,
          credit: isCreditNote ? calculatedVatAmount : 0,
          status: "A",
        })
      }
      generated.push({
        rc_no: generated.length + 1,
        prefix_code: pfx,
        account_code: "5-3-55-00",
        account_name: `เจ้าหนี้การค้า ${vendorShort}`,
        description: descLine,
        debit: isCreditNote ? calculatedGrandTotal : 0,
        credit: isCreditNote ? 0 : calculatedGrandTotal,
        status: "A",
      })
      setGlLines(generated)
    }
  }, [
    items,
    calculatedSubtotal,
    calculatedVatAmount,
    calculatedGrandTotal,
    formProductType,
    formDocType,
    formBranch,
    formDeptCode,
    formVendorCode,
    formVendorName,
    formTaxInvNo,
    formVatRate,
  ])

  const displayedItems = useMemo(() => {
    const enriched = items.map((it, idx) => ({ ...it, originalIndex: idx }))
    if (!itemSearchText.trim()) return enriched
    const q = itemSearchText.toLowerCase().trim()
    return enriched.filter(
      (it) =>
        it.product_code.toLowerCase().includes(q) ||
        (it.product_name || "").toLowerCase().includes(q) ||
        it.chassis_no.toLowerCase().includes(q) ||
        it.engine_no.toLowerCase().includes(q) ||
        (it.notes || "").toLowerCase().includes(q)
    )
  }, [items, itemSearchText])

  // ─── WIZARD STEP 3: VOUCHERS SETTLEMENT (AS/400 SCRDA2 / SCRN08) ─────
  const [vouchers, setVouchers] = useState<VoucherItem[]>([])
  const [vouchersLoading, setVouchersLoading] = useState(false)
  const [referRcNo, setReferRcNo] = useState<number>(1)
  const [adjustInputAmt, setAdjustInputAmt] = useState<number>(0)
  const [adjustInputStr, setAdjustInputStr] = useState<string>("0.00")
  const [balanceLeft, setBalanceLeft] = useState<number>(0)
  const [runningNo, setRunningNo] = useState<number>(1)
  const [branchDeptPayment, setBranchDeptPayment] = useState<string>("00 / 01")

  const updateAdjustAmount = useCallback((val: number) => {
    setAdjustInputAmt(val)
    setAdjustInputStr(val > 0 ? formatCurrency(val) : "0.00")
  }, [])

  const selectedVoucher = useMemo(() => {
    return vouchers.find(v => Number(v.rc_no) === Number(referRcNo)) || (vouchers.length > 0 ? vouchers[0] : null)
  }, [vouchers, referRcNo])

  // Modals
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false)
  const [vendorList, setVendorList] = useState<VendorLookupItem[]>([])
  const [vendorSearchQuery, setVendorSearchQuery] = useState("")

  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false)
  const [vehicleList, setVehicleList] = useState<ReceivedVehicle[]>([])
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState("")
  const [vehicleLoading, setVehicleLoading] = useState(false)

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const [printVoucherData, setPrintVoucherData] = useState<any | null>(null)
  const [printLoading, setPrintLoading] = useState(false)

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [cancelNoteTarget, setCancelNoteTarget] = useState<DebitCreditNoteItem | null>(null)
  const [isListCancelModalOpen, setIsListCancelModalOpen] = useState(false)

  const [isCorrectModalOpen, setIsCorrectModalOpen] = useState(false)
  const [correctDocInput, setCorrectDocInput] = useState("")

  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [errorField, setErrorField] = useState<"vendor" | "warehouse" | "tax_inv_no" | null>(null)
  const [errorRow, setErrorRow] = useState<{ index: number; field: string } | null>(null)
  const [warehouseOptions, setWarehouseOptions] = useState<{ code: string; name: string }[]>([
    { code: "GD1", name: "บจก.ยานสยามขนส่ง" },
    { code: "W00", name: "ระยอง" },
    { code: "C01", name: "คลังรถใหม่" },
    { code: "001", name: "คลังสินค้าหลัก" },
  ])

  useEffect(() => {
    const fetchWarehouses = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/inv/warehouses`)
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data) && data.length > 0) {
            const seen = new Set<string>()
            const list: { code: string; name: string }[] = []
            const defaults = [
              { code: "GD1", name: "บจก.ยานสยามขนส่ง" },
              { code: "W00", name: "ระยอง" },
              { code: "C01", name: "คลังรถใหม่" },
              { code: "001", name: "คลังสินค้าหลัก" },
            ]
            for (const w of data) {
              const code = String(w.code || "").trim()
              if (code && !seen.has(code)) {
                seen.add(code)
                list.push({ code, name: String(w.name_th || w.name_en || code).trim() })
              }
            }
            for (const d of defaults) {
              if (!seen.has(d.code)) {
                seen.add(d.code)
                list.push(d)
              }
            }
            setWarehouseOptions(list)
          }
        }
      } catch (err) {
        console.error("Failed to fetch warehouses:", err)
      }
    }
    fetchWarehouses()
  }, [])

  // ─── DATA FETCHING: LIST OF NOTES ──────────────────────────────────
  const fetchNotes = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterNoteType !== "ALL") params.append("note_type", filterNoteType)
      if (filterDocCode !== "ALL") params.append("doc_code", filterDocCode)
      if (filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDepartment !== "ALL") params.append("department", filterDepartment)
      if (filterStatus !== "ALL") {
        params.append("status", filterStatus)
        params.append("rv_status", filterStatus)
      }
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000")

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.notes)) {
          setNotes(json.notes)
          setTotalCount(json.total_count || json.notes.length)
          setTotalAmountSum(json.total_amount_sum || json.notes.reduce((s: number, r: any) => s + (r.amount || 0), 0))
          if (json.notes.length > 0 && !selectedDocNo) {
            setSelectedDocNo(json.notes[0].doc_no)
            setSelectedNoteItem(json.notes[0])
          }
        }
      }
    } catch (err) {
      console.error("Error fetching APM150 notes:", err)
    } finally {
      setLoading(false)
    }
  }, [
    filterNoteType, filterDocCode, filterCompany, filterBranch,
    filterDepartment, filterStatus, filterDateFrom, filterDateTo, filterSearch, selectedDocNo
  ])

  useEffect(() => {
    fetchNotes()
  }, [fetchNotes])

  // Pagination calculation
  const filteredNotes = useMemo(() => {
    if (filterDocStatus === "ALL") return notes
    return notes.filter((n) => (n.status || "A") === filterDocStatus)
  }, [notes, filterDocStatus])

  const paginatedNotes = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredNotes.slice(start, start + pageSize)
  }, [filteredNotes, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(filteredNotes.length / pageSize))

  // ─── STEP 1 HANDLERS ────────────────────────────────────────────────
  // Next Doc No Preview (AS/400 GENVOU logic: 611 car vs 614 non-car from BIKNB1)
  useEffect(() => {
    if (viewMode === "wizard" && !isEditMode) {
      const fetchPreview = async () => {
        try {
          const params = new URLSearchParams({
            company_code: formCompany,
            branch_code: formBranch,
            process_date: formProcessDate,
            department_code: formDeptCode,
            product_type: formProductType,
          })
          const res = await fetch(`${API_BASE}/api/purchasing/apm150/next-doc-no?${params.toString()}`)
          if (res.ok) {
            const data = await res.json()
            if (data.success) {
              setPreviewDocNo(data.next_doc_no)
              setPreviewBookCode(data.book_code)
            }
          }
        } catch (err) {
          console.error("Error fetching preview doc no:", err)
        }
      }
      fetchPreview()
    }
  }, [viewMode, isEditMode, formCompany, formBranch, formProcessDate, formDeptCode, formProductType])

  // Open Create Wizard
  const handleOpenCreateWizard = () => {
    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    const todayStr = `${dd}/${mm}/${yy}`
    const periodStr = `${mm}/${yy}`

    setFormCompany("99")
    setFormBranch("00")
    setIsEditMode(false)
    setFormDocNo(0)
    setFormPeriod(periodStr)
    setFormProcessDate(todayStr)
    setFormDocType("25") // Credit Note
    setFormActionType("3") // Goods Return
    setFormVendorCode("")
    setFormVendorName("")
    setFormVendorAddress("")
    setFormProductType("CAR")
    setFormDeptCode("01")
    setFormWarehouse("GD1")
    setFormWarehouseName("")
    setFormTaxInvNo("")
    setFormTaxInvDate(todayStr)
    setFormTaxInvAmt(0)
    setFormVatFlag("I")
    setFormVatRate(7)
    setFormVatAmount(0)
    setFormTotalAdjustAmount(0)
    setBalanceLeft(0)
    setFormNarrative("")

    // Initialize with 1 clean blank row per Rule 38
    setItems([createDefaultBlankLine()])
    setFormTab("items")
    setFeedbackMsg(null)
    setErrorField(null)
    setErrorRow(null)
    setDuplicateTaxInvError(null)

    setWizardStep(1)
    setViewMode("wizard")
  }

  // Duplicate Tax Invoice Check (AS/400 APM150 line 1285: KPV156 CHAIN RPV156)
  const checkDuplicateTaxInv = useCallback(async (
    vno: string,
    taxInv: string,
    companyCode: string,
    taxDate: string,
    editMode?: boolean,
    currentDocNo?: number | null,
  ): Promise<string | null> => {
    if (!vno?.trim() || !taxInv?.trim()) {
      setDuplicateTaxInvError(null)
      return null
    }
    setCheckingTaxInvDuplicate(true)
    try {
      const params = new URLSearchParams({
        company_code: companyCode || "99",
        vendor_code: vno.trim(),
        tax_inv_no: taxInv.trim(),
        tax_inv_date: taxDate || "",
      })
      if (editMode && currentDocNo && Number(currentDocNo) > 0) {
        params.set("current_doc_no", String(Number(currentDocNo)))
      }
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/check-tax-inv?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        if (data.is_duplicate) {
          const msg = data.message || `เลขที่ใบกำกับภาษี ${taxInv} ของผู้จำหน่ายรหัส ${vno} ซ้ำกับข้อมูลภาษีซื้อในระบบ (BIKPV1) ไม่สามารถบันทึกซ้ำได้`
          setDuplicateTaxInvError(msg)
          setFeedbackMsg({ type: "error", text: msg })
          setErrorField("tax_inv_no")
          return msg
        }
      }
      setDuplicateTaxInvError(null)
      return null
    } catch {
      return null
    } finally {
      setCheckingTaxInvDuplicate(false)
    }
  }, [])

  // Search Vendors (F2) — Live Server Search (AGENTS.md #60)
  const handleOpenVendorModal = async () => {
    setVendorSearchQuery("")
    setIsVendorModalOpen(true)
  }

  useEffect(() => {
    if (!isVendorModalOpen) return
    const q = vendorSearchQuery.trim()
    const timer = setTimeout(async () => {
      try {
        const url = q
          ? `${API_BASE}/api/purchasing/apm150/vendors?search=${encodeURIComponent(q)}&limit=200`
          : `${API_BASE}/api/purchasing/apm150/vendors?limit=200`
        const res = await fetch(url)
        if (res.ok) {
          const data = await res.json()
          setVendorList(data || [])
        }
      } catch (err) {
        console.error(err)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [isVendorModalOpen, vendorSearchQuery])

  const handleSelectVendor = (v: VendorLookupItem) => {
    setFormVendorCode(v.vendor_code)
    setFormVendorName(v.vendor_name_th)
    const addr = [v.vendor_name_en, v.address1, v.address2].filter(Boolean).join(" ")
    setFormVendorAddress(addr || `บจก. ${v.vendor_name_th}`)
    if (errorField === "vendor") {
      setErrorField(null)
      setFeedbackMsg(null)
    }
    if (formTaxInvNo.trim()) {
      checkDuplicateTaxInv(v.vendor_code, formTaxInvNo, formCompany, formTaxInvDate, isEditMode, formDocNo)
    }
    setIsVendorModalOpen(false)
  }

  // Move Step 1 -> Step 2 (Voucher Allocation & Settlement)
  const handleProceedToStep2 = async () => {
    setFeedbackMsg(null)
    setErrorField(null)
    setErrorRow(null)

    if (!formVendorCode.trim()) {
      setErrorField("vendor")
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสผู้จำหน่าย / เจ้าหนี้" })
      return
    }
    if (items.length === 0 && (formActionType === "3" || formActionType === "4")) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรายการรถหรือสินค้าที่ต้องการทำรายการอย่างน้อย 1 รายการ" })
      return
    }

    // Check duplicate tax invoice in BIKPV1 before advancing (AS/400 APM150 line 1285: KPV156 CHAIN RPV156)
    if (formTaxInvNo.trim()) {
      const dupMsg = await checkDuplicateTaxInv(
        formVendorCode,
        formTaxInvNo,
        formCompany,
        formTaxInvDate || formProcessDate,
        isEditMode,
        formDocNo
      )
      if (dupMsg) {
        setErrorField("tax_inv_no")
        setFeedbackMsg({ type: "error", text: dupMsg })
        return
      }
    }

    // Validate Product Existence & Warehouse Stock On-Hand (Credit Note 253 / 254 only)
    try {
      const valRes = await fetch(`${API_BASE}/api/purchasing/apm150/validate-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: formCompany,
          warehouse_code: formWarehouse,
          doc_type: formDocType,
          action_type: formActionType,
          product_type: formProductType,
          edit_doc_no: isEditMode ? formDocNo : null,
          vendor_code: formVendorCode,
          tax_inv_no: formTaxInvNo,
          tax_inv_date: formTaxInvDate || formProcessDate,
          items: items.map((it) => ({
            seq_no: it.seq_no,
            product_code: it.product_code,
            chassis_no: it.chassis_no,
            engine_no: it.engine_no,
            color_code: it.color_code,
            qty1: it.qty1,
            qty2: it.qty2,
            unit_cost1: it.unit_cost1,
            unit_cost2: it.unit_cost2,
            amount: it.amount,
            status: it.status,
          })),
        }),
      })
      if (!valRes.ok) {
        const errJson = await valRes.json().catch(() => ({}))
        const detail = errJson?.detail
        const msg =
          typeof detail === "object" && detail !== null
            ? detail.message || "ข้อมูลรายการสินค้าหรือสต๊อกไม่ถูกต้อง"
            : typeof detail === "string"
            ? detail
            : "ข้อมูลรายการสินค้าหรือสต๊อกไม่ถูกต้อง"
        setFeedbackMsg({ type: "error", text: msg })
        if (typeof detail === "object" && detail !== null) {
          if (detail.field === "warehouse") {
            setErrorField("warehouse")
          }
          if (detail.field === "tax_inv_no") {
            setErrorField("tax_inv_no")
            setDuplicateTaxInvError(msg)
          }
          if (typeof detail.row_index === "number") {
            setErrorRow({
              index: detail.row_index,
              field: detail.row_field || "product_code",
            })
          }
        }
        return
      }
    } catch (err) {
      console.error("Error validating APM150 items:", err)
    }

    setWizardStep(2)
    setVouchersLoading(true)
    try {
      const editDocParam = isEditMode && formDocNo ? `&edit_doc_no=${formDocNo}` : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/vendor-vouchers?vendor_code=${formVendorCode}&company_code=${formCompany}${editDocParam}`)
      if (res.ok) {
        const data = await res.json()
        const totalToAdjust = formTotalAdjustAmount || 0
        let totalPreAllocated = 0

        const fetched: VoucherItem[] = (data.vouchers || []).map((v: any) => {
          const prevCut = Number(v.previous_cut_amount) || 0
          if (isEditMode && prevCut > 0) {
            const alloc = Math.min(prevCut, totalToAdjust)
            totalPreAllocated += alloc
            return {
              ...v,
              allocated_amt: alloc,
              balance: isDebitNote
                ? Math.round((Number(v.balance) + alloc) * 100) / 100
                : Math.max(0, Math.round((Number(v.balance) - alloc) * 100) / 100),
              previous_cut_amount: prevCut,
            }
          }
          return {
            ...v,
            allocated_amt: 0,
            previous_cut_amount: 0,
          }
        })
        setVouchers(fetched)

        // Set initial balance left & default refer
        const remainingLeft = Math.max(0, Math.round((totalToAdjust - totalPreAllocated) * 100) / 100)
        setBalanceLeft(remainingLeft)

        const prevCutVoucher = fetched.find(v => (v.previous_cut_amount || 0) > 0)
        if (prevCutVoucher) {
          setReferRcNo(prevCutVoucher.rc_no)
          setAdjustInputAmt(prevCutVoucher.allocated_amt || 0)
          setAdjustInputStr(formatCurrency(prevCutVoucher.allocated_amt || 0))
        } else if (fetched.length > 0) {
          setReferRcNo(fetched[0].rc_no)
          const initialAlloc = isDebitNote
            ? remainingLeft
            : Math.min(remainingLeft, fetched[0].balance)
          setAdjustInputAmt(initialAlloc)
          setAdjustInputStr(formatCurrency(initialAlloc))
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setVouchersLoading(false)
    }
  }

  // Alias for compatibility
  const handleProceedToStep3 = handleProceedToStep2


  // ─── STEP 2 HANDLERS: PRODUCTS / VEHICLES ────────────────────────────
  // Open Vehicle Pick Modal (F2 in Step 2)
  const handleOpenVehicleModal = async () => {
    setIsVehicleModalOpen(true)
    setVehicleLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/vehicles?vendor_code=${formVendorCode}&company_code=${formCompany}`)
      if (res.ok) {
        const data = await res.json()
        setVehicleList(data.vehicles || [])
      }
    } catch (err) {
      console.error(err)
    } finally {
      setVehicleLoading(false)
    }
  }

  const handleSelectVehicle = (v: ReceivedVehicle) => {
    let targetIdx = activeLineIndex
    if (targetIdx === null || targetIdx >= items.length) {
      const emptyIdx = items.findIndex((l) => !l.product_code.trim() && !l.chassis_no.trim())
      targetIdx = emptyIdx >= 0 ? emptyIdx : items.length
    }

    const newItem: WorkflowItem = {
      seq_no: targetIdx + 1,
      product_code: v.product_code,
      product_name: v.product_name || "รถยนต์",
      chassis_no: v.chassis_no,
      engine_no: v.engine_no || "",
      color_code: v.color_code || "",
      qty1: 1,
      qty2: 0,
      unit_cost1: v.unit_cost1 || 0,
      unit_cost2: v.unit_cost2 || 0,
      amount: v.unit_cost1 || 0,
      notes: "",
      status: "A",
    }

    if (targetIdx < items.length) {
      const updated = [...items]
      updated[targetIdx] = newItem
      setItems(updated)
    } else {
      setItems([...items, newItem])
    }
    setErrorRow(null)
    setFeedbackMsg(null)
    setIsVehicleModalOpen(false)
  }

  // ── Item Lookup Modal & Auto-fill (For all products / parts — pre-VAT cost) ──
  const handleOpenItemModal = async (index: number) => {
    setActiveLineIndex(index)
    setItemModalOpen(true)
    setItemSearch(items[index]?.product_code || "")
    setLoadingItems(true)
    try {
      const poTypeParam = formProductType === "CAR" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(items[index]?.product_code || "")}${poTypeParam}&pre_vat=true&limit=100`)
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

  // Live Search (1st character, 150ms debounce) for Item Modal
  useEffect(() => {
    if (!itemModalOpen) return
    const timer = setTimeout(() => { handleSearchItems() }, 150)
    return () => clearTimeout(timer)
  }, [itemModalOpen, itemSearch])

  const handleSearchItems = async () => {
    setLoadingItems(true)
    try {
      const poTypeParam = formProductType === "CAR" ? "&po_type=Y" : ""
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(itemSearch)}${poTypeParam}&pre_vat=true&limit=100`)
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

  const handleSelectItem = (prod: any) => {
    let targetIdx = activeLineIndex
    if (targetIdx === null || targetIdx >= items.length) {
      const emptyIdx = items.findIndex((l) => !l.product_code.trim() && !l.chassis_no.trim())
      targetIdx = emptyIdx >= 0 ? emptyIdx : items.length
    }

    const cvt = effectiveCvt(prod.conv_qty)
    const cost = Math.round((Number(prod.cost1_before_vat ?? prod.cost1) || 0) * 100) / 100
    const cost2Default = cvt > 1
      ? ((prod.cost2 && Number(prod.cost2) > 0) ? Math.round(Number(prod.cost2) * 1000) / 1000 : calcLevel2FromLevel1(cost, cvt))
      : 0
    if (targetIdx < items.length) {
      const updated = [...items]
      const current = updated[targetIdx]
      const norm = normalizeDualQty(current.qty1 || 1, current.qty2 || 0, cvt)
      const unit_cost1 = cost > 0 ? cost : (current.unit_cost1 || 0)
      const unit_cost2 = cvt > 1 ? ((current.unit_cost2 > 0 && cost === 0) ? current.unit_cost2 : calcLevel2FromLevel1(unit_cost1, cvt)) : 0
      updated[targetIdx] = {
        ...current,
        product_code: prod.product_code || "",
        product_name: prod.name_th || prod.name_en || prod.product_code || "",
        conv_qty: cvt,
        unit1: prod.unit1 || "",
        unit2: prod.unit2 || "",
        qty1: norm.qty1,
        qty2: norm.qty2,
        unit_cost1: unit_cost1,
        unit_cost2: unit_cost2,
        amount: Math.round(((norm.qty1 * unit_cost1) + (norm.qty2 * unit_cost2)) * 100) / 100,
      }
      setItems(updated)
    } else {
      setItems([
        ...items,
        {
          seq_no: items.length + 1,
          product_code: prod.product_code || "",
          product_name: prod.name_th || prod.name_en || prod.product_code || "",
          color_code: "",
          chassis_no: "",
          engine_no: "",
          conv_qty: cvt,
          unit1: prod.unit1 || "",
          unit2: prod.unit2 || "",
          qty1: 1,
          qty2: 0,
          unit_cost1: cost,
          unit_cost2: cost2Default,
          amount: cost,
          notes: "",
          status: "A",
        },
      ])
    }
    setErrorRow(null)
    setFeedbackMsg(null)
    setItemModalOpen(false)
  }

  const handleAddNewItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        ...createDefaultBlankLine(),
        seq_no: prev.length + 1,
      },
    ])
  }

  const handleLineChange = (index: number, field: keyof WorkflowItem, value: any) => {
    if (errorRow && errorRow.index === index) {
      setErrorRow(null)
      setFeedbackMsg(null)
    }
    setItems((prev) => {
      const updated = [...prev]
      const row = { ...updated[index], [field]: value }
      const cvt = effectiveCvt(row.conv_qty)
      if (field === "qty1" || field === "qty2") {
        row.qty1 = Math.max(0, Math.round(Number(row.qty1) || 0))
        row.qty2 = cvt > 1 ? Math.max(0, Math.round(Number(row.qty2) || 0)) : 0
      } else if (field === "unit_cost1") {
        const c1 = Math.max(0, Math.round((Number(value) || 0) * 100) / 100)
        row.unit_cost1 = c1
        row.unit_cost2 = calcLevel2FromLevel1(c1, cvt)
      } else if (field === "unit_cost2") {
        const c2 = cvt > 1 ? Math.max(0, Math.round((Number(value) || 0) * 1000) / 1000) : 0
        row.unit_cost2 = c2
        if (cvt > 1) {
          row.unit_cost1 = calcLevel1FromLevel2(c2, cvt)
        }
      }
      if (field === "qty1" || field === "qty2" || field === "unit_cost1" || field === "unit_cost2") {
        const q1 = Number(row.qty1) || 0
        const q2 = Number(row.qty2) || 0
        const c1 = Number(row.unit_cost1) || 0
        const c2 = Number(row.unit_cost2) || 0
        row.amount = Math.round(((q1 * c1) + (q2 * c2)) * 100) / 100
      }
      updated[index] = row
      return updated
    })
  }

  const handleNormalizeLineQty = (index: number) => {
    setItems((prev) => {
      const row = prev[index]
      if (!row) return prev
      const cvt = effectiveCvt(row.conv_qty)
      const norm = normalizeDualQty(row.qty1, row.qty2, cvt)
      if (norm.qty1 === Number(row.qty1 || 0) && norm.qty2 === Number(row.qty2 || 0)) return prev
      const updated = [...prev]
      const c1 = Number(row.unit_cost1) || 0
      const c2 = Number(row.unit_cost2) || 0
      updated[index] = {
        ...row,
        qty1: norm.qty1,
        qty2: norm.qty2,
        amount: Math.round(((norm.qty1 * c1) + (norm.qty2 * c2)) * 100) / 100,
      }
      return updated
    })
  }

  const handleProductCodeBlur = async (index: number) => {
    const code = items[index]?.product_code?.trim()
    if (!code) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm110/products?search=${encodeURIComponent(code)}&pre_vat=true&limit=10`)
      if (res.ok) {
        const data = await res.json()
        const found = data?.find((p: any) => p.product_code?.toUpperCase() === code.toUpperCase()) || data?.[0]
        if (found) {
          const cvt = effectiveCvt(found.conv_qty)
          const preVatCost = Math.round((Number(found.cost1_before_vat ?? found.cost1) || 0) * 100) / 100
          setItems((prev) => prev.map((row, idx) => {
            if (idx !== index) return row
            const norm = normalizeDualQty(row.qty1 || 1, row.qty2 || 0, cvt)
            const c1 = preVatCost > 0 ? preVatCost : (row.unit_cost1 || 0)
            const c2 = calcLevel2FromLevel1(c1, cvt)
            return {
              ...row,
              product_code: found.product_code,
              product_name: found.name_th || found.name_en || found.product_code,
              conv_qty: cvt,
              unit1: found.unit1 || "",
              unit2: found.unit2 || "",
              qty1: norm.qty1,
              qty2: norm.qty2,
              unit_cost1: c1,
              unit_cost2: c2,
              amount: Math.round(((norm.qty1 * c1) + (norm.qty2 * c2)) * 100) / 100,
            }
          }))
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // ── Chassis Lookup Modal & Auto-fill (From iszdta.BIKSTY) ──
  const handleOpenChassisModal = async (index: number) => {
    setActiveLineIndex(index)
    setChassisModalOpen(true)
    const currentVal = items[index]?.chassis_no || ""
    setChassisSearch(currentVal)
    setLoadingChassis(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/chassis-lookup?search=${encodeURIComponent(currentVal)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setChassisList(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load chassis from BIKSTY", e)
    } finally {
      setLoadingChassis(false)
    }
  }

  const handleSearchChassis = async () => {
    setLoadingChassis(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/chassis-lookup?search=${encodeURIComponent(chassisSearch)}&limit=100`)
      if (res.ok) {
        const data = await res.json()
        setChassisList(data.items || [])
      }
    } catch (e) {
      console.error("Failed to load chassis from BIKSTY", e)
    } finally {
      setLoadingChassis(false)
    }
  }

  const handleSelectChassis = (veh: any) => {
    let targetIdx = activeLineIndex
    if (targetIdx === null || targetIdx >= items.length) {
      const emptyIdx = items.findIndex((l) => !l.chassis_no.trim() && !l.product_code.trim())
      targetIdx = emptyIdx >= 0 ? emptyIdx : items.length
    }

    if (targetIdx < items.length) {
      const updated = [...items]
      const current = updated[targetIdx]
      const qty1 = current.qty1 || 1
      const qty2 = current.qty2 || 0
      const unit_cost1 = veh.unit_cost1 > 0 ? veh.unit_cost1 : (current.unit_cost1 || 0)
      const unit_cost2 = current.unit_cost2 || 0

      updated[targetIdx] = {
        ...current,
        chassis_no: veh.chassis_no || "",
        engine_no: veh.engine_no || current.engine_no || "",
        product_code: veh.product_code || current.product_code || "",
        product_name: veh.product_name || current.product_name || "",
        color_code: veh.color_code || current.color_code || "",
        unit_cost1: unit_cost1,
        amount: Math.round(((qty1 * unit_cost1) + (qty2 * unit_cost2)) * 100) / 100,
      }
      setItems(updated)
    } else {
      const cost = Number(veh.unit_cost1) || 0
      setItems([
        ...items,
        {
          ...createDefaultBlankLine(),
          seq_no: items.length + 1,
          chassis_no: veh.chassis_no || "",
          engine_no: veh.engine_no || "",
          product_code: veh.product_code || "",
          product_name: veh.product_name || "",
          color_code: veh.color_code || "",
          unit_cost1: cost,
          amount: cost,
        }
      ])
    }
    setErrorRow(null)
    setFeedbackMsg(null)
    setChassisModalOpen(false)
  }

  const handleChassisBlur = async (index: number) => {
    const rawVal = items[index]?.chassis_no?.trim()
    if (!rawVal) return

    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/chassis-lookup?search=${encodeURIComponent(rawVal)}&limit=1`)
      if (res.ok) {
        const data = await res.json()
        const matched = data.items?.[0]
        if (matched && matched.chassis_no.toUpperCase() === rawVal.toUpperCase()) {
          const updated = [...items]
          const current = updated[index]
          const qty1 = current.qty1 || 1
          const qty2 = current.qty2 || 0
          const unit_cost1 = matched.unit_cost1 > 0 ? matched.unit_cost1 : (current.unit_cost1 || 0)
          const unit_cost2 = current.unit_cost2 || 0

          updated[index] = {
            ...current,
            chassis_no: matched.chassis_no,
            engine_no: matched.engine_no || current.engine_no || "",
            product_code: matched.product_code || current.product_code || "",
            product_name: matched.product_name || current.product_name || "",
            color_code: matched.color_code || current.color_code || "",
            unit_cost1: unit_cost1,
            amount: Math.round(((qty1 * unit_cost1) + (qty2 * unit_cost2)) * 100) / 100,
          }
          setItems(updated)
        }
      }
    } catch (e) {
      console.error("Failed to auto-lookup chassis", e)
    }
  }

  const handleDeleteItem = (index: number) => {
    setItems((prev) => {
      const filtered = prev.filter((_, idx) => idx !== index).map((item, idx) => ({ ...item, seq_no: idx + 1 }))
      if (filtered.length === 0) {
        return [createDefaultBlankLine()]
      }
      return filtered
    })
  }

  // ─── STEP 2 HANDLERS: VOUCHER ALLOCATION & SETTLEMENT ────────────────
  // Enter: Allocate to selected voucher (SCRN08 Edit Inputs)
  const handleAllocateVoucher = (targetRcNo?: number, customAmt?: number) => {
    const rcToUse = targetRcNo !== undefined ? targetRcNo : referRcNo
    const targetIdx = vouchers.findIndex(v => Number(v.rc_no) === Number(rcToUse))
    if (targetIdx === -1) {
      setFeedbackMsg({ type: "error", text: "ไม่พบลำดับใบรับของที่ระบุ (Refer Record Number)" })
      return
    }

    const v = vouchers[targetIdx]
    let amtToApply = customAmt !== undefined ? customAmt : Number(adjustInputAmt)
    if (targetRcNo !== undefined && customAmt === undefined) {
      if (Number(referRcNo) !== Number(targetRcNo) || amtToApply <= 0) {
        amtToApply = isDebitNote ? balanceLeft : Math.min(balanceLeft, v.balance)
      }
    }

    if (amtToApply <= 0) {
      if (balanceLeft <= 0) {
        setFeedbackMsg({
          type: "error",
          text: isDebitNote
            ? "ยอดเงินใบเพิ่มหนี้ถูกจัดสรรครบถ้วนแล้ว ไม่มียอดคงค้างเหลือให้จัดสรร"
            : "ยอดเงินใบลดหนี้ถูกตัดครบถ้วนแล้ว ไม่มียอดคงค้างเหลือให้ตัด"
        })
      } else {
        setFeedbackMsg({
          type: "error",
          text: isDebitNote
            ? "กรุณาระบุจำนวนเงินที่ต้องการเพิ่มหนี้มากกว่า 0"
            : "ใบรับของนี้ถูกตัดยอดเต็มจำนวนแล้ว หรือกรุณาระบุจำนวนเงินที่ต้องการตัดยอดมากกว่า 0"
        })
      }
      return
    }

    if (amtToApply > balanceLeft) {
      setFeedbackMsg({
        type: "error",
        text: isDebitNote
          ? `ยอดเงินเพิ่มหนี้ (${formatCurrency(amtToApply)}) เกินยอดคงเหลือที่ต้องจัดสรร (คงเหลือ ${formatCurrency(balanceLeft)} บาท)`
          : `ยอดเงินตัด (${formatCurrency(amtToApply)}) เกินยอดคงเหลือที่ต้องตัด (คงเหลือ ${formatCurrency(balanceLeft)} บาท)`
      })
      return
    }

    // Only validate against existing voucher balance for Credit Note (ใบลดหนี้ ห้ามตัดเกินยอดหนี้เดิม)
    if (!isDebitNote && amtToApply > v.balance) {
      setFeedbackMsg({
        type: "error",
        text: `ยอดเงินตัด (${formatCurrency(amtToApply)}) เกินยอดคงเหลือของใบรับของ (คงเหลือ ${formatCurrency(v.balance)} บาท)`
      })
      return
    }

    const updated = [...vouchers]
    updated[targetIdx] = {
      ...v,
      allocated_amt: (v.allocated_amt || 0) + amtToApply,
      balance: isDebitNote
        ? Math.round((v.balance + amtToApply) * 100) / 100
        : Math.max(0, Math.round((v.balance - amtToApply) * 100) / 100)
    }
    setVouchers(updated)

    const newLeft = Math.max(0, Math.round((balanceLeft - amtToApply) * 100) / 100)
    setBalanceLeft(newLeft)
    setRunningNo(r => r + 1)
    setFeedbackMsg(null)

    // Keep selection on the current voucher that was just adjusted (Do NOT advance to next row)
    setReferRcNo(v.rc_no)
    updateAdjustAmount(updated[targetIdx].allocated_amt)
  }

  // Cancel allocation for a specific voucher
  const handleCancelSpecificVoucher = (rcNo: number) => {
    const targetIdx = vouchers.findIndex(v => Number(v.rc_no) === Number(rcNo))
    if (targetIdx === -1) return
    const v = vouchers[targetIdx]
    const allocated = v.allocated_amt || 0
    if (allocated <= 0) return

    const updated = [...vouchers]
    updated[targetIdx] = {
      ...v,
      balance: isDebitNote
        ? Math.round((v.balance - allocated) * 100) / 100
        : Math.round((v.balance + allocated) * 100) / 100,
      allocated_amt: 0,
      previous_cut_amount: 0,
    }
    setVouchers(updated)
    const newLeft = Math.round((balanceLeft + allocated) * 100) / 100
    setBalanceLeft(newLeft)
    setReferRcNo(v.rc_no)
    updateAdjustAmount(isDebitNote ? newLeft : Math.min(newLeft, v.balance + allocated))
    setFeedbackMsg({
      type: "success",
      text: isDebitNote
        ? `ยกเลิกการเพิ่มหนี้ใบรับของ #${v.voucher_no} เรียบร้อยแล้ว (คืนค่ายอดเพิ่มหนี้ ${formatCurrency(allocated)} บาท พร้อมให้เลือกใบใหม่)`
        : `ยกเลิกการตัดยอดใบรับของ #${v.voucher_no} เรียบร้อยแล้ว (คืนค่ายอดตัด ${formatCurrency(allocated)} บาท พร้อมให้เลือกตัดใบใหม่)`
    })
  }

  // F1: Process Amt.Bal With Advance (Prioritize currently selected voucher first, then sequential)
  const handleAutoAllocateWithAdvance = () => {
    let remaining = balanceLeft
    if (remaining <= 0) {
      setFeedbackMsg({
        type: "error",
        text: isDebitNote
          ? "จัดสรรยอดเพิ่มหนี้ครบจำนวนแล้ว ไม่มีเงินคงค้างที่ต้องจัดสรร"
          : "ตัดยอดครบจำนวนแล้ว ไม่มีเงินคงค้างที่ต้องจัดสรร"
      })
      return
    }

    const updated = [...vouchers]
    // 1. Allocate to the user's currently selected row (referRcNo) first
    const selIdx = updated.findIndex(v => Number(v.rc_no) === Number(referRcNo))
    if (selIdx !== -1 && remaining > 0) {
      const canAllocSel = isDebitNote ? remaining : Math.min(remaining, updated[selIdx].balance)
      if (canAllocSel > 0) {
        updated[selIdx] = {
          ...updated[selIdx],
          allocated_amt: (updated[selIdx].allocated_amt || 0) + canAllocSel,
          balance: isDebitNote
            ? Math.round((updated[selIdx].balance + canAllocSel) * 100) / 100
            : Math.max(0, Math.round((updated[selIdx].balance - canAllocSel) * 100) / 100)
        }
        remaining = Math.max(0, Math.round((remaining - canAllocSel) * 100) / 100)
      }
    }

    // 2. Allocate any leftover balance sequentially (Credit Note)
    if (!isDebitNote && remaining > 0) {
      for (let i = 0; i < updated.length; i++) {
        if (remaining <= 0) break
        if (i === selIdx) continue
        const canAlloc = Math.min(remaining, updated[i].balance)
        if (canAlloc > 0) {
          updated[i] = {
            ...updated[i],
            allocated_amt: (updated[i].allocated_amt || 0) + canAlloc,
            balance: Math.max(0, Math.round((updated[i].balance - canAlloc) * 100) / 100)
          }
          remaining = Math.max(0, Math.round((remaining - canAlloc) * 100) / 100)
        }
      }
    }

    setVouchers(updated)
    setBalanceLeft(remaining)
    if (selIdx !== -1 && updated[selIdx].allocated_amt > 0) {
      updateAdjustAmount(updated[selIdx].allocated_amt)
    } else {
      updateAdjustAmount(0)
    }
    setFeedbackMsg(null)
  }

  // F4: Cancel Adj. Balance Left (Reset allocations)
  const handleResetAllocations = () => {
    const reset = vouchers.map(v => ({
      ...v,
      balance: isDebitNote
        ? Math.round((v.balance - (v.allocated_amt || 0)) * 100) / 100
        : Math.round((v.balance + (v.allocated_amt || 0)) * 100) / 100,
      allocated_amt: 0,
      previous_cut_amount: 0,
    }))
    setVouchers(reset)
    setBalanceLeft(formTotalAdjustAmount)
    setRunningNo(1)
    if (reset.length > 0) {
      setReferRcNo(reset[0].rc_no)
      updateAdjustAmount(isDebitNote ? formTotalAdjustAmount : Math.min(formTotalAdjustAmount, reset[0].balance))
    }
    setFeedbackMsg({
      type: "success",
      text: isDebitNote
        ? `ล้างยอดเพิ่มหนี้เดิมทั้งหมดเรียบร้อยแล้ว (ยอด ${formatCurrency(formTotalAdjustAmount)} บาท พร้อมให้จัดสรรใหม่)`
        : `ล้างยอดตัดเดิมทั้งหมดเรียบร้อยแล้ว (ยอด ${formatCurrency(formTotalAdjustAmount)} บาท พร้อมให้จัดสรรใหม่)`
    })
  }

  // F10 / Final Save: Save to PostgreSQL
  const handleSaveCompleteWorkflow = async () => {
    setSubmitting(true)
    setFeedbackMsg(null)

    if (duplicateTaxInvError) {
      setSubmitting(false)
      setFeedbackMsg({ type: "error", text: duplicateTaxInvError })
      setErrorField("tax_inv_no")
      return
    }

    if (formTaxInvNo.trim() && formVendorCode.trim()) {
      const dupMsg = await checkDuplicateTaxInv(
        formVendorCode,
        formTaxInvNo,
        formCompany,
        formTaxInvDate || formProcessDate,
        isEditMode,
        formDocNo
      )
      if (dupMsg) {
        setSubmitting(false)
        setFeedbackMsg({ type: "error", text: dupMsg })
        setErrorField("tax_inv_no")
        return
      }
    }

    try {
      const activeAllocations = vouchers.filter(v => v.allocated_amt > 0)

      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        period_for_gl: formPeriod,
        process_date: formProcessDate,
        doc_no: isEditMode ? formDocNo : 0,
        doc_type: formDocType,
        action_type: formActionType,
        doc_code: computedDocCode,
        vendor_code: formVendorCode,
        vendor_name: formVendorName,
        department_code: formDeptCode,
        product_type: formProductType,
        warehouse_code: formWarehouse,
        tax_inv_no: formTaxInvNo,
        tax_inv_date: formTaxInvDate,
        tax_inv_amount: formTaxInvAmt,
        vat_flag: formVatFlag,
        vat_rate: formVatRate,
        vat_amount: formVatAmount,
        total_amount: formTotalAdjustAmount,
        narrative: formNarrative || docCodeLabel,
        items: items.map(it => ({
          seq_no: it.seq_no,
          product_code: it.product_code,
          chassis_no: it.chassis_no,
          engine_no: it.engine_no,
          color_code: it.color_code,
          qty1: it.qty1,
          qty2: it.qty2,
          unit_cost1: it.unit_cost1,
          unit_cost2: it.unit_cost2,
          amount: it.amount,
          status: it.status
        })),
        settlements: activeAllocations.map((v, idx) => ({
          seq_no: idx + 1,
          voucher_no: v.voucher_no,
          voucher_doc_code: v.doc_code || "602",
          voucher_date: v.doc_date_formatted,
          voucher_due_date: v.due_date_formatted,
          voucher_orig_amount: v.amount,
          voucher_orig_balance: v.balance + v.allocated_amt,
          adjust_amount: v.allocated_amt,
          balance_after: v.balance
        })),
        gl_entries: glLines
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/workflow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (res.ok && json.success) {
        fetchNotes()
        setViewMode("list")
      } else {
        const detail = json?.detail
        const msg =
          typeof detail === "object" && detail !== null
            ? detail.message || "เกิดข้อผิดพลาดในการบันทึกเอกสาร"
            : typeof detail === "string"
            ? detail
            : "เกิดข้อผิดพลาดในการบันทึกเอกสาร"
        setFeedbackMsg({ type: "error", text: msg })
        if (typeof detail === "object" && detail !== null) {
          if (detail.field === "warehouse") {
            setErrorField("warehouse")
          }
          if (detail.field === "tax_inv_no") {
            setErrorField("tax_inv_no")
            setDuplicateTaxInvError(msg)
          }
          if (typeof detail.row_index === "number") {
            setErrorRow({
              index: detail.row_index,
              field: detail.row_field || "product_code",
            })
          }
          setWizardStep(1)
        } else if (typeof msg === "string" && msg.includes("ใบกำกับภาษี")) {
          setErrorField("tax_inv_no")
          setDuplicateTaxInvError(msg)
          setWizardStep(1)
        }
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ" })
    } finally {
      setSubmitting(false)
    }
  }

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      "สถานะ", "ประเภท", "เลขที่เอกสาร", "วันที่ทำรายการ", "รหัสผู้ขาย",
      "ชื่อผู้จำหน่าย / เจ้าหนี้", "แผนก", "เลขที่ใบกำกับภาษี",
      "วันที่เอกสารเดิม", "ยอดเงินปรับปรุง", "ภาษี VAT", "ยอดสุทธิ", "คำอธิบาย / เหตุผล"
    ]

    const rows = notes.map(r => [
      r.status === "A" ? "ปกติ" : "ยกเลิก",
      r.note_type === "C" ? "ใบลดหนี้ (Credit Note)" : "ใบเพิ่มหนี้ (Debit Note)",
      r.doc_no,
      r.process_date_formatted,
      r.vendor_code,
      r.vendor_name,
      r.department_code,
      r.tax_inv_no || r.ref_doc_no || "-",
      r.ref_doc_date_formatted || "-",
      r.amount,
      r.vat_amount,
      r.net_amount,
      r.narrative
    ])

    exportReportToExcel({
      reportCode: "APM150",
      reportTitle: "บันทึกปรับปรุงลดหนี้ / เพิ่มหนี้ (iszdta.BIKRT1)",
      params: { "ประเภท": filterNoteType, "บริษัท": filterCompany, "สาขา": filterBranch },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${notes.length} รายการ`,
        "ยอดเงินรวมทั้งสิ้น": `${formatCurrency(totalAmountSum)} บาท`
      }
    })
  }

  // ─── ACTION HANDLERS: PRINT PREVIEW (F8), CORRECT DOC (F5), CANCEL NOTE (F4) ───
  const handleOpenPrintPreview = useCallback(async (docNo: number, docCode?: string) => {
    if (!docNo) return
    setPrintLoading(true)
    setIsPrintModalOpen(true)
    try {
      let url = `${API_BASE}/api/purchasing/apm150/notes/${docNo}?company_code=${filterCompany}`
      if (docCode) url += `&doc_code=${docCode}`
      const res = await fetch(url)
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.note) {
          setPrintVoucherData(json.note)
          return
        }
      }
      const found = notes.find(n => n.doc_no === docNo && (!docCode || n.doc_code === docCode))
      if (found) {
        setPrintVoucherData({
          doc_no: found.doc_no,
          company_code: found.company_code,
          branch_code: found.branch_code,
          doc_code: found.doc_code,
          process_date_formatted: found.process_date_formatted,
          vendor_code: found.vendor_code,
          vendor_name: found.vendor_name,
          department_code: found.department_code,
          note_type: found.note_type,
          note_type_label: found.note_type === "C" ? "ใบลดหนี้ (Credit Note)" : "ใบเพิ่มหนี้ (Debit Note)",
          total_amount: found.amount,
          items: [{
            seq_no: found.seq_no,
            amount: found.amount,
            vat_rate: 7,
            vat_amount: found.vat_amount,
            net_amount: found.net_amount,
            ref_doc_no: found.ref_doc_no,
            ref_doc_date_formatted: found.ref_doc_date_formatted,
            narrative: found.narrative
          }]
        })
      }
    } catch (err) {
      console.error("Error loading note for print:", err)
    } finally {
      setPrintLoading(false)
    }
  }, [filterCompany, notes])

  const handleCorrectDocument = useCallback(async (docNoToLoad: number) => {
    if (!docNoToLoad) return
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes/${docNoToLoad}?company_code=${filterCompany}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.note) {
          const n = json.note
          if (n.is_tax_filed || !n.can_edit) {
            setFeedbackMsg({
              type: "error",
              text: n.lock_reason || "เอกสารนี้ถูกยื่นภาษีซื้อให้สรรพากรแล้ว (BIKPV1) ไม่สามารถแก้ไขได้"
            })
            handleOpenPrintPreview(n.doc_no, n.doc_code)
            return
          }
          const actionCode = (n.doc_code && n.doc_code.length >= 3) ? n.doc_code.substring(2, 3) : "3"
          setIsEditMode(true)
          setFormDocType(n.note_type === "C" ? "25" : "23")
          setFormActionType((["1", "3", "4"].includes(actionCode) ? actionCode : "3") as "1" | "3" | "4")
          setFormCompany(n.company_code || "99")
          setFormBranch(n.branch_code || "00")
          setFormVendorCode(n.vendor_code || "")
          setFormVendorName(n.vendor_name || "")
          const dept = n.department_code || "01"
          setFormDeptCode(dept)
          setFormProductType(dept === "01" ? "CAR" : "OTHER")
          setFormWarehouse(n.warehouse_code || "GD1")
          setFormTaxInvNo(n.tax_inv_no || "")
          setFormTaxInvDate(n.tax_inv_date_formatted || n.process_date_formatted || "16/10/26")
          const preTaxAmt = n.amount || (n.total_amount ? Math.round((n.total_amount / 1.07) * 100) / 100 : 0)
          const vatAmt = n.vat_amount || Math.round(((n.total_amount || 0) - preTaxAmt) * 100) / 100
          const tot = n.total_amount || (preTaxAmt + vatAmt)
          setFormTaxInvAmt(preTaxAmt)
          const rawVat = String(n.vat_flag || "").toUpperCase()
          if (rawVat === "I") {
            setFormVatFlag("I")
          } else if (rawVat === "N" || Number(n.vat_rate) === 0) {
            setFormVatFlag("N")
          } else if (rawVat === "E") {
            setFormVatFlag("E")
          } else {
            setFormVatFlag(dept === "01" ? "I" : "E")
          }
          setFormVatRate(n.vat_rate || 7)
          setFormVatAmount(vatAmt)
          setFormTotalAdjustAmount(tot)
          setBalanceLeft(tot)
          setFormNarrative(n.narrative || n.items?.[0]?.narrative || "")
          setFormDocNo(n.doc_no)
          setFormProcessDate(n.process_date_formatted || "16/10/26")
          setFormPeriod("10/26")

          if (n.workflow_items && n.workflow_items.length > 0) {
            setItems(n.workflow_items)
          } else if (n.items && n.items.length > 0) {
            setItems(n.items.map((it: any, idx: number) => ({
              seq_no: idx + 1,
              product_code: it.product_code || "AUTO",
              product_name: it.narrative || "รถยนต์ / อุปกรณ์",
              chassis_no: it.ref_doc_no || "",
              engine_no: "",
              color_code: "",
              qty1: 1,
              qty2: 0,
              unit_cost1: it.amount || 0,
              unit_cost2: 0,
              amount: it.amount || 0,
              status: "A"
            })))
          }

          if (Array.isArray(n.gl_entries) && n.gl_entries.length > 0) {
            setGlLines(n.gl_entries)
          }
          setFormTab("items")
          setViewMode("wizard")
          setWizardStep(1)
          setIsCorrectModalOpen(false)
          setErrorField(null)
          setErrorRow(null)
          setDuplicateTaxInvError(null)
          setFeedbackMsg({ type: "success", text: `โหลดข้อมูลเอกสาร #${docNoToLoad} เพื่อแก้ไขเรียบร้อยแล้ว (F5 Correct Document)` })
          return
        }
      }
      setFeedbackMsg({ type: "error", text: `ไม่พบเอกสาร #${docNoToLoad} ในระบบ` })
    } catch (err) {
      console.error("Error loading document for correction:", err)
      setFeedbackMsg({ type: "error", text: `เกิดข้อผิดพลาดในการดึงข้อมูลเอกสาร #${docNoToLoad}` })
    } finally {
      setLoading(false)
    }
  }, [filterCompany])

  const handleCancelNote = useCallback(async () => {
    if (!cancelNoteTarget) return
    setSubmitting(true)
    try {
      let url = `${API_BASE}/api/purchasing/apm150/notes/${cancelNoteTarget.doc_no}/cancel?company_code=${filterCompany}`
      if (cancelNoteTarget.doc_code) url += `&doc_code=${cancelNoteTarget.doc_code}`
      const res = await fetch(url, {
        method: "POST"
      })
      if (res.ok) {
        setFeedbackMsg({ type: "success", text: `ยกเลิกเอกสาร #${cancelNoteTarget.doc_no} [${cancelNoteTarget.doc_code}] เรียบร้อยแล้ว` })
        setIsListCancelModalOpen(false)
        setCancelNoteTarget(null)
        fetchNotes()
      } else {
        const errJson = await res.json().catch(() => ({}))
        setFeedbackMsg({ type: "error", text: errJson.detail || "ไม่สามารถยกเลิกเอกสารได้" })
        setIsListCancelModalOpen(false)
      }
    } catch (err) {
      console.error("Error cancelling note:", err)
      setFeedbackMsg({ type: "error", text: "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" })
      setIsListCancelModalOpen(false)
    } finally {
      setSubmitting(false)
    }
  }, [cancelNoteTarget, filterCompany, fetchNotes])

  // Complete AS/400 Keyboard Navigation (Rule 10 & APM150 Standard)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "wizard") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenCreateWizard()
        } else if (viewMode === "wizard" && wizardStep === 2) {
          handleAutoAllocateWithAdvance()
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "wizard" && wizardStep === 1) {
          setIsVendorModalOpen(true)
        }
      } else if (e.key === "Enter") {
        if (viewMode === "list") {
          const targetDoc = selectedNoteItem ? selectedNoteItem.doc_no : (selectedDocNo || (notes.length > 0 ? notes[0].doc_no : null))
          const targetCode = selectedNoteItem ? selectedNoteItem.doc_code : (notes.length > 0 ? notes[0].doc_code : undefined)
          if (targetDoc) handleOpenPrintPreview(targetDoc, targetCode)
        } else if (viewMode === "wizard" && wizardStep === 2 && balanceLeft === 0) {
          const activeTag = document.activeElement?.tagName?.toLowerCase()
          if (activeTag !== "input" && activeTag !== "textarea") {
            e.preventDefault()
            handleSaveCompleteWorkflow()
          }
        }
      } else if (e.key === "F4") {
        e.preventDefault()
        if (viewMode === "list") {
          const target = selectedNoteItem || (selectedDocNo ? notes.find(n => n.doc_no === selectedDocNo) : notes[0])
          if (target && target.status !== "I") {
            setCancelNoteTarget(target)
            setIsListCancelModalOpen(true)
          }
        } else if (viewMode === "wizard" && wizardStep === 1) {
          handleOpenVehicleModal()
        } else if (viewMode === "wizard" && wizardStep === 2) {
          handleResetAllocations()
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          const target = selectedNoteItem || (selectedDocNo ? notes.find(n => n.doc_no === selectedDocNo) : notes[0])
          if (target) {
            handleCorrectDocument(target.doc_no)
          } else {
            setIsCorrectModalOpen(true)
          }
        } else if (viewMode === "wizard" && wizardStep === 1) {
          setIsCorrectModalOpen(true)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "list") {
          const targetDoc = selectedNoteItem ? selectedNoteItem.doc_no : (selectedDocNo || (notes.length > 0 ? notes[0].doc_no : null))
          const targetCode = selectedNoteItem ? selectedNoteItem.doc_code : (notes.length > 0 ? notes[0].doc_code : undefined)
          if (targetDoc) handleOpenPrintPreview(targetDoc, targetCode)
        } else if (viewMode === "wizard" && formDocNo) {
          handleOpenPrintPreview(formDocNo)
        }
      } else if (e.key === "F24" || (e.shiftKey && e.key === "F12")) {
        e.preventDefault()
        if (viewMode === "wizard" && wizardStep === 2) {
          setIsCancelModalOpen(true)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchNotes()
        } else if (viewMode === "wizard") {
          if (wizardStep === 2) setWizardStep(1)
          else setViewMode("list")
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    viewMode, wizardStep, selectedDocNo, selectedNoteItem, notes, formDocNo, router,
    handleProceedToStep2, handleSaveCompleteWorkflow,
    handleOpenCreateWizard, fetchNotes, handleAutoAllocateWithAdvance,
    handleResetAllocations, handleOpenVehicleModal, handleOpenPrintPreview,
    handleCorrectDocument
  ])

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบลดหนี้/เพิ่มหนี้ (List View per Rule 12)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Title Bar */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ใบลดหนี้ / ใบเพิ่มหนี้จากการรับสินค้า (APM150 — Debit / Credit Notes)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM150
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount.toLocaleString()}</strong> รายการ · ยอดเงินปรับปรุงรวมทั้งสิ้น <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>
          </div>

          {/* Filter Panel */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 mb-2">
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ประเภท</span>
                <select
                  value={filterNoteType}
                  onChange={(e) => { setFilterNoteType(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="C">ใบลดหนี้</option>
                  <option value="D">ใบเพิ่มหนี้</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">รหัสเอกสาร</span>
                <select
                  value={filterDocCode}
                  onChange={(e) => { setFilterDocCode(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500 font-mono"
                >
                  <option value="ALL">ทุกรหัส (ALL)</option>
                  <option value="251">251 — ลดหนี้-ปรับราคาซื้อ</option>
                  <option value="252">252 — ลดหนี้-เจ้าหนี้การค้า</option>
                  <option value="253">253 — ลดหนี้-ส่งคืนสินค้าผู้ขาย</option>
                  <option value="254">254 — ลดหนี้-ยกเลิกใบรับสินค้า</option>
                  <option value="231">231 — เพิ่มหนี้-ปรับราคาซื้อ</option>
                  <option value="232">232 — เพิ่มหนี้-เจ้าหนี้การค้า</option>
                  <option value="233">233 — ปรับเพิ่ม-คืนซื้อสินค้า</option>
                  <option value="234">234 — เพิ่มหนี้-ยกเลิกใบรับสินค้า</option>
                </select>
              </div>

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

              <div className="flex items-center gap-2">
                <span className="w-10 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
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

              <div className="flex items-center gap-2">
                <span className="w-10 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={filterDepartment}
                  onChange={(e) => { setFilterDepartment(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  <option value="01">01 — แผนกรถยนต์</option>
                  <option value="10">10 — แผนกขาย</option>
                  <option value="20">20 — แผนกบริการ</option>
                </select>
              </div>
            </div>

            {/* Row 2: Date filters & Search */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">วันที่ทำรายการ</span>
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
                  <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                    สถานะเอกสาร:
                  </span>
                  <select
                    value={filterDocStatus}
                    onChange={(e) => {
                      setFilterDocStatus(e.target.value as "ALL" | "A" | "I")
                      setPage(1)
                    }}
                    className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                  >
                    <option value="ALL">ทั้งหมด</option>
                    <option value="A">ปกติ</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5 ml-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs shrink-0">
                    การจัดการ:
                  </span>
                  <select
                    value={filterStatus}
                    onChange={(e) => {
                      setFilterStatus(e.target.value as "ALL" | "EDITABLE" | "LOCKED")
                      setPage(1)
                    }}
                    className="h-7 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer shadow-xs"
                  >
                    <option value="ALL">ทั้งหมด</option>
                    <option value="EDITABLE">แก้ไข/ยกเลิก</option>
                    <option value="LOCKED">ดูข้อมูล / พิมพ์ซ้ำ</option>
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
                    placeholder="เลขที่เอกสาร, ผู้ขาย, ใบกำกับ, คำอธิบาย..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Main Data Table */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-32 text-center font-bold whitespace-nowrap">ประเภทเอกสาร</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่ทำรายการ</TableHead>
                  <TableHead className="w-16 text-center font-bold font-mono">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[160px] font-bold">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-24 font-bold font-mono">เลขที่ใบกำกับภาษี</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">วันที่เอกสารเดิม</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono">ยอดเงินปรับปรุง</TableHead>
                  <TableHead className="w-20 text-right font-bold font-mono">ภาษี VAT</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono text-emerald-600 dark:text-emerald-400">ยอดเงินสุทธิ</TableHead>
                  <TableHead className="min-w-[140px] font-bold">คำอธิบาย / เหตุผล</TableHead>
                  <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={14} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                        <span>กำลังดึงข้อมูลใบลดหนี้ / ใบเพิ่มหนี้...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedNotes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={14} className="text-center py-12 text-muted-foreground">
                      ไม่พบข้อมูลใบลดหนี้ / ใบเพิ่มหนี้ตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedNotes.map((item, idx) => {
                    const isSelected = selectedDocNo === item.doc_no && selectedNoteItem?.seq_no === item.seq_no && selectedNoteItem?.doc_code === item.doc_code
                    const isCancelled = item.status === "I"
                    const canEdit = Boolean(item.can_edit ?? (!isCancelled && !item.is_tax_filed))
                    return (
                      <TableRow
                        key={`rt1-${item.doc_code}-${item.doc_no}-${item.seq_no}`}
                        onClick={() => {
                          setSelectedDocNo(item.doc_no)
                          setSelectedNoteItem(item)
                        }}
                        onDoubleClick={() => {
                          if (canEdit) {
                            handleCorrectDocument(item.doc_no)
                          } else {
                            handleOpenPrintPreview(item.doc_no, item.doc_code)
                          }
                        }}
                        title={
                          canEdit
                            ? "ดับเบิลคลิกเพื่อแก้ไขเอกสาร (F5 Correct Document)"
                            : (item.lock_reason || "ดับเบิลคลิกเพื่อดูข้อมูล / พิมพ์ซ้ำ (F8)")
                        }
                        className={`h-8 cursor-pointer transition-colors border-b border-border/50 ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40"
                        } ${isCancelled ? "opacity-75" : ""}`}
                      >
                        <TableCell className="text-center text-muted-foreground font-mono py-1">
                          {isSelected ? <span className="text-blue-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                        </TableCell>
                        <TableCell className="text-center py-1 whitespace-nowrap">
                          {(() => {
                            const dCode = (item.doc_code || "").trim()
                            const isCredit = item.note_type === "C" || dCode.startsWith("25")
                            const docLabels: Record<string, string> = {
                              "251": "251 — ลดหนี้-ปรับราคาซื้อ",
                              "252": "252 — ลดหนี้-เจ้าหนี้การค้า",
                              "253": "253 — ลดหนี้-ส่งคืนสินค้า",
                              "254": "254 — ลดหนี้-ยกเลิกใบรับ",
                              "231": "231 — เพิ่มหนี้-ปรับราคาซื้อ",
                              "232": "232 — เพิ่มหนี้-เจ้าหนี้การค้า",
                              "233": "233 — ปรับเพิ่ม-คืนซื้อสินค้า",
                              "234": "234 — เพิ่มหนี้-ยกเลิกใบรับ",
                            }
                            const labelText = docLabels[dCode] || (isCredit ? "ใบลดหนี้" : "ใบเพิ่มหนี้")
                            return (
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-semibold px-2 py-0.5 whitespace-nowrap inline-flex items-center gap-1 ${
                                  isCredit
                                    ? "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300"
                                    : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                                }`}
                              >
                                {labelText}
                              </Badge>
                            )
                          })()}
                        </TableCell>
                        <TableCell className="text-center font-mono py-1">
                          <span className="font-bold text-blue-700 dark:text-blue-400">{item.doc_no}</span>
                          {item.item_count && item.item_count > 1 ? (
                            <span className="ml-1 text-[10px] font-normal text-muted-foreground font-sans">
                              ({item.item_count})
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-center font-mono py-1">
                          {item.process_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.vendor_code}
                        </TableCell>
                        <TableCell className="py-1 text-foreground truncate max-w-[180px]">
                          {item.vendor_name}
                        </TableCell>
                        <TableCell className="font-mono text-foreground py-1 truncate max-w-[120px]" title={item.tax_inv_no ? `เลขที่ใบกำกับภาษี: ${item.tax_inv_no} (ตัดจากใบรับ: ${item.ref_doc_no})` : item.ref_doc_no}>
                          <span className={item.tax_inv_no ? "font-bold text-slate-800 dark:text-slate-100" : "text-slate-500"}>
                            {item.tax_inv_no || item.ref_doc_no || "-"}
                          </span>
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.ref_doc_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono py-1">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono py-1 text-muted-foreground">
                          {formatCurrency(item.vat_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 py-1">
                          {formatCurrency(item.net_amount)}
                        </TableCell>
                        <TableCell className="py-1 text-muted-foreground truncate max-w-[160px]">
                          {item.narrative || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          {item.status === "A" ? (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                              ปกติ
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                              ยกเลิก
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            {canEdit ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title="แก้ไขเอกสาร (F5)"
                                onClick={() => handleCorrectDocument(item.doc_no)}
                                className="h-6 px-2 text-[11px] text-blue-600 border-blue-200 hover:bg-blue-50 flex items-center gap-1 font-medium"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>แก้ไข</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title={isCancelled ? "เอกสารยกเลิกแล้ว" : (item.lock_reason || "พิมพ์ซ้ำ (ยื่นภาษีให้สรรพากรแล้ว ไม่สามารถแก้ไขได้)")}
                                onClick={() => handleOpenPrintPreview(item.doc_no, item.doc_code)}
                                className="h-6 px-2 text-[11px] text-slate-600 border-slate-200 hover:bg-slate-100 flex items-center gap-1 font-medium"
                              >
                                <Eye className="w-3 h-3" />
                                <span>ดูข้อมูล</span>
                              </Button>
                            )}

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="พิมพ์ซ้ำ (Reprint / F8)"
                              onClick={() => handleOpenPrintPreview(item.doc_no, item.doc_code)}
                              className="h-6 px-2 text-[11px] text-purple-600 border-purple-200 hover:bg-purple-50 flex items-center gap-1 font-medium"
                            >
                              <Printer className="w-3 h-3" />
                              <span>พิมพ์ซ้ำ</span>
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title={
                                !canEdit
                                  ? (isCancelled ? "เอกสารยกเลิกแล้ว" : (item.lock_reason || "ยื่นภาษีให้สรรพากรแล้ว ไม่สามารถยกเลิกได้"))
                                  : "ขอยกเลิก (F4)"
                              }
                              disabled={!canEdit}
                              onClick={() => {
                                if (!canEdit) return
                                setCancelNoteTarget(item)
                                setIsListCancelModalOpen(true)
                              }}
                              className={`h-6 px-2 text-[11px] flex items-center gap-1 font-medium ${
                                !canEdit
                                  ? "text-slate-400 border-slate-200 cursor-not-allowed bg-slate-50 opacity-60"
                                  : "text-rose-600 border-rose-200 hover:bg-rose-50"
                              }`}
                            >
                              <XCircle className="w-3 h-3" />
                              <span>ยกเลิก</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pinned Bottom Pagination & Action Bar */}
          <div className="border-t bg-muted/5 shrink-0">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด <strong className="text-foreground">{totalCount}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                </span>
                <span className="text-muted-foreground">
                  ยอดเงินปรับปรุงรวมทั้งสิ้น: <strong className="text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="h-6 w-6 p-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="h-6 w-6 p-0"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenCreateWizard}
                  className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรายการ (F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedNoteItem && !selectedDocNo}
                  onClick={() => {
                    const target = selectedNoteItem || (selectedDocNo ? notes.find(n => n.doc_no === selectedDocNo) : notes[0])
                    if (target) {
                      const isTargetEditable = Boolean(target.can_edit ?? (target.status === "A" && !target.is_tax_filed))
                      if (isTargetEditable) {
                        handleCorrectDocument(target.doc_no)
                      } else {
                        handleOpenPrintPreview(target.doc_no, target.doc_code)
                      }
                    } else {
                      setIsCorrectModalOpen(true)
                    }
                  }}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Eye className="mr-1 h-3 w-3 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedNoteItem && !selectedDocNo}
                  onClick={() => {
                    const targetDoc = selectedNoteItem ? selectedNoteItem.doc_no : (selectedDocNo || (notes.length > 0 ? notes[0].doc_no : null))
                    const targetCode = selectedNoteItem ? selectedNoteItem.doc_code : (notes.length > 0 ? notes[0].doc_code : undefined)
                    if (targetDoc) handleOpenPrintPreview(targetDoc, targetCode)
                  }}
                  className="h-7 text-[11px] px-2.5 text-indigo-700 dark:text-indigo-400 border-indigo-200 hover:bg-indigo-50 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-indigo-500" /> พิมพ์เอกสาร (PDF)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    !selectedNoteItem ||
                    !(selectedNoteItem.can_edit ?? (selectedNoteItem.status === "A" && !selectedNoteItem.is_tax_filed))
                  }
                  title={
                    selectedNoteItem && !(selectedNoteItem.can_edit ?? (selectedNoteItem.status === "A" && !selectedNoteItem.is_tax_filed))
                      ? (selectedNoteItem.status === "I" ? "เอกสารยกเลิกแล้ว" : (selectedNoteItem.lock_reason || "ยื่นภาษีให้สรรพากรแล้ว ไม่สามารถยกเลิกได้"))
                      : "ขอยกเลิกเอกสาร (F4)"
                  }
                  onClick={() => {
                    const target = selectedNoteItem || (selectedDocNo ? notes.find(n => n.doc_no === selectedDocNo) : notes[0])
                    if (target) {
                      setCancelNoteTarget(target)
                      setIsListCancelModalOpen(true)
                    }
                  }}
                  className="h-7 text-[11px] px-2.5 text-rose-700 dark:text-rose-400 border-rose-200 hover:bg-rose-50 font-medium shrink-0 disabled:opacity-50"
                >
                  <XCircle className="mr-1 h-3.5 w-3.5" /> ยกเลิกเอกสาร (F4)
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
                  onClick={fetchNotes}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F12)
                </Button>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 shrink-0"
                onClick={() => router.push("/purchasing")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: STEP WIZARD WORKFLOW (AS/400 APM150 3-STEP ARCHITECTURE)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "wizard" && (
        <div className="flex flex-col max-w-[1600px] w-full mx-auto h-full pb-12 overflow-hidden gap-2 p-2">
          {/* Top Title & Step Progress Bar (Step 1 only) */}
          {wizardStep === 1 && (
            <div className="bg-card border border-border rounded-lg px-3 py-1.5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1 bg-rose-600/10 text-rose-600 rounded">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <span className="font-bold text-foreground text-xs md:text-sm">
                  ใบลดหนี้ / ใบเพิ่มหนี้จากการรับสินค้า
                </span>
                <Badge className="bg-blue-600 hover:bg-blue-700 text-white font-mono text-[10px] h-5 px-1.5">
                  {computedDocCode}
                </Badge>
                <span className="text-[11px] text-muted-foreground hidden sm:inline">
                  {docCodeLabel}
                </span>
              </div>

              {/* Step Wizard Progress Pills */}
              <div className="flex items-center gap-1.5 text-xs">
                <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium text-[11px] bg-blue-600 text-white shadow-xs">
                  <span>1. ข้อมูลหัวเอกสารและรายการสินค้า</span>
                </div>
                <span className="text-muted-foreground text-[10px]">→</span>
                <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium text-[11px] bg-muted text-muted-foreground">
                  <span>{isDebitNote ? "2. ปรับเพิ่มหนี้ใบรับของ/ใบกำกับ" : "2. ตัดยอดใบรับของ/ใบกำกับ"}</span>
                </div>
              </div>
            </div>
          )}

          {feedbackMsg && (
            <div className={cn(
              "p-2 px-3 rounded-md text-xs flex items-center gap-2 shrink-0 border",
              feedbackMsg.type === "error"
                ? "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
                : "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
            )}>
              {feedbackMsg.type === "error" ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              ) : (
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              )}
              <span>{feedbackMsg.text}</span>
            </div>
          )}


            {/* ═════════════════════════════════════════════════════════════
                STEP 1: หัวเอกสารและเงื่อนไข (AS/400 SCRN02 / SCRN03 — Image 3)
            ═════════════════════════════════════════════════════════════ */}
            {wizardStep === 1 && (
              <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">

                {/* Main Inputs Card (Compact Inline Horizontal Standard matching ARM110C) */}
                <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs shrink-0">
                  
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 text-xs">
                      <FileText className="h-4 w-4 text-rose-600" />
                      <span>{isEditMode ? `แก้ไขใบลดหนี้ / ใบเพิ่มหนี้ #${formDocNo}` : "1. ข้อมูลหัวเอกสารใบลดหนี้ / ใบเพิ่มหนี้"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-mono text-[11px]">เลขที่เอกสาร:</span>
                      <strong className={cn(
                        "font-mono text-xs",
                        isEditMode ? "text-red-700 dark:text-red-400 font-bold" : "text-blue-600 dark:text-blue-400"
                      )}>
                        {isEditMode && formDocNo ? (
                          `#${formDocNo}`
                        ) : previewDocNo ? (
                          <span className="inline-flex items-center gap-1.5 font-mono">
                            <span className="font-bold text-blue-700 dark:text-blue-400">#{previewDocNo}</span>
                            <Badge variant="outline" className={cn(
                              "text-[10px] font-semibold px-2 py-0 rounded-full border",
                              previewBookCode === "611"
                                ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                            )}>
                              {previewBookCode === "611" ? "เล่ม 611 (รถยนต์)" : "เล่ม 614 (ทั่วไป/อะไหล่)"}
                            </Badge>
                          </span>
                        ) : (
                          "(สร้างอัตโนมัติ)"
                        )}
                      </strong>
                      {isEditMode && (
                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 text-[10px] font-bold">
                          โหมดแก้ไข (F5)
                        </Badge>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsCorrectModalOpen(true)}
                        className="h-6 px-2 text-[10px] text-amber-700 border-amber-300 hover:bg-amber-50"
                        title="ดึงเอกสารอื่นเพื่อแก้ไข (F5)"
                      >
                        <RotateCcw className="w-3 h-3 mr-1" />
                        เปลี่ยนเอกสาร (F5)
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (formDocNo) handleOpenPrintPreview(formDocNo)
                        }}
                        className="h-6 px-2 text-[10px] text-purple-700 border-purple-300 hover:bg-purple-50"
                        title="พิมพ์ซ้ำ (F8)"
                      >
                        <Printer className="w-3 h-3 mr-1" />
                        พิมพ์ซ้ำ (F8)
                      </Button>
                    </div>
                  </div>

                  {/* Row 1: บริษัท | สาขา | งวด | วันที่ทำรายการ | ประเภทสินค้า */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <div className="flex items-center gap-1.5 min-w-[200px]">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</span>
                      <div className="h-7 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        99 — บ.ระยองอีซูซุเซลส์ จก.
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</span>
                      <div className="h-7 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        00 — สำนักงานใหญ่
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวด</span>
                      <div className="h-7 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {formPeriod}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่</span>
                      <div className="h-7 px-2 flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {formProcessDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทสินค้า</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setFormProductType("CAR")
                            setFormDeptCode("01")
                            setFormVatFlag("I")
                          }}
                          className={`h-7 px-2.5 rounded text-xs font-semibold flex items-center gap-1 border transition-all ${
                            formProductType === "CAR"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <Car className="w-3.5 h-3.5" />
                          <span>รถยนต์</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormProductType("OTHER")
                            setFormDeptCode("02")
                            setFormVatFlag("E")
                          }}
                          className={`h-7 px-2.5 rounded text-xs font-semibold flex items-center gap-1 border transition-all ${
                            formProductType === "OTHER"
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>ทั่วไป</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: ประเภทเอกสาร | ลักษณะการทำรายการ */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทเอกสาร</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setFormDocType("25")}
                          className={`h-7 px-2.5 rounded text-xs font-semibold flex items-center gap-1 border transition-all ${
                            formDocType === "25"
                              ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span>25 — ใบลดหนี้</span>
                          {formDocType === "25" && <Check className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormDocType("23")}
                          className={`h-7 px-2.5 rounded text-xs font-semibold flex items-center gap-1 border transition-all ${
                            formDocType === "23"
                              ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span>23 — ใบเพิ่มหนี้</span>
                          {formDocType === "23" && <Check className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ลักษณะการทำรายการ</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setFormActionType("1")}
                          className={`h-7 px-2.5 rounded text-xs font-semibold border transition-all ${
                            formActionType === "1"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          1 — ปรับราคา
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormActionType("3")}
                          className={`h-7 px-2.5 rounded text-xs font-semibold border transition-all ${
                            formActionType === "3"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          3 — ส่งคืนของ/รถ
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormActionType("4")}
                          className={`h-7 px-2.5 rounded text-xs font-semibold border transition-all ${
                            formActionType === "4"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          4 — ยกเลิกใบรับ
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Row 3: ผู้จำหน่าย/เจ้าหนี้ | แผนก | คลังสินค้า (Inline Horizontal) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                    <div className="md:col-span-6 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        ผู้จำหน่าย/เจ้าหนี้ <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        value={formVendorCode}
                        onChange={(e) => {
                          setFormVendorCode(e.target.value)
                          if (errorField === "vendor") {
                            setErrorField(null)
                            setFeedbackMsg(null)
                          }
                        }}
                        className={cn(
                          "h-7 w-20 text-xs font-mono font-bold shrink-0",
                          errorField === "vendor" &&
                            "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                        )}
                        maxLength={5}
                      />
                      <Input
                        disabled
                        value={formVendorName}
                        className="h-7 text-xs flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleOpenVendorModal}
                        className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <Search className="w-3 h-3" />
                        <span>ค้นหา</span>
                      </button>
                    </div>

                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        แผนก
                      </label>
                      <select
                        value={formDeptCode}
                        onChange={(e) => {
                          const val = e.target.value
                          setFormDeptCode(val)
                          const isCar = val === "01"
                          setFormProductType(isCar ? "CAR" : "OTHER")
                          setFormVatFlag(isCar ? "I" : "E")
                        }}
                        className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs"
                      >
                        <option value="01">01 — แผนกรถยนต์</option>
                        <option value="02">02 — แผนกอะไหล่</option>
                        <option value="03">03 — แผนกบริการ</option>
                        <option value="10">10 — แผนกขาย</option>
                      </select>
                    </div>

                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        คลังสินค้า
                      </label>
                      <select
                        value={formWarehouse}
                        onChange={(e) => {
                          const val = e.target.value
                          setFormWarehouse(val)
                          const matched = warehouseOptions.find((w) => w.code === val)
                          setFormWarehouseName(matched ? matched.name : "")
                          if (errorField === "warehouse") {
                            setErrorField(null)
                            setErrorRow(null)
                            setFeedbackMsg(null)
                          }
                        }}
                        className={cn(
                          "flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs",
                          errorField === "warehouse" &&
                            "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300 font-semibold"
                        )}
                      >
                        {warehouseOptions.map((wh) => (
                          <option key={wh.code} value={wh.code}>
                            {wh.code} — {wh.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Row 4: เลขที่ใบกำกับภาษี | วันที่ใบกำกับ | ภาษี | หมายเหตุ (Inline Horizontal) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        เลขที่ใบกำกับ
                      </label>
                      <Input
                        value={formTaxInvNo}
                        onChange={(e) => {
                          setFormTaxInvNo(e.target.value)
                          if (duplicateTaxInvError) setDuplicateTaxInvError(null)
                          if (errorField === "tax_inv_no") setErrorField(null)
                          if (feedbackMsg && feedbackMsg.text.includes("ใบกำกับภาษี")) setFeedbackMsg(null)
                        }}
                        onBlur={() => {
                          if (formTaxInvNo.trim() && formVendorCode.trim()) {
                            checkDuplicateTaxInv(
                              formVendorCode,
                              formTaxInvNo,
                              formCompany,
                              formTaxInvDate || formProcessDate,
                              isEditMode,
                              formDocNo
                            )
                          }
                        }}
                        className={cn(
                          "h-7 flex-1 min-w-0 text-xs font-mono uppercase",
                          (duplicateTaxInvError || errorField === "tax_inv_no" || (feedbackMsg?.type === "error" && feedbackMsg.text.includes("ใบกำกับภาษี"))) &&
                            "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300 font-semibold"
                        )}
                        maxLength={15}
                      />
                      {duplicateTaxInvError && (
                        <span className="text-[10px] font-bold text-rose-600 shrink-0">ซ้ำ!</span>
                      )}
                    </div>

                    <div className="md:col-span-2 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        วันที่ใบกำกับ
                      </label>
                      <div className="flex-1 min-w-0">
                        <AS400DatePicker
                          value={formTaxInvDate}
                          onChange={setFormTaxInvDate}
                        />
                      </div>
                    </div>

                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        ภาษี
                      </label>
                      <select
                        value={formVatFlag}
                        onChange={(e) => setFormVatFlag(e.target.value as "I" | "E" | "N")}
                        className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="I">รวม VAT 7%</option>
                        <option value="E">แยก VAT 7%</option>
                        <option value="N">ไม่คิด VAT</option>
                      </select>
                    </div>

                    <div className="md:col-span-4 flex items-center gap-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        หมายเหตุ
                      </label>
                      <Input
                        value={formNarrative}
                        onChange={(e) => setFormNarrative(e.target.value)}
                        className="h-7 flex-1 min-w-0 text-xs"
                        maxLength={50}
                      />
                    </div>
                  </div>

                  {feedbackMsg && feedbackMsg.type === "error" && (
                    <div className="mt-1 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{feedbackMsg.text}</span>
                    </div>
                  )}
                </div>

                {/* 2. รายการสินค้า / รถยนต์ที่ส่งคืน (Scrollable Table Only — Single-Screen Lock) */}
                <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden flex flex-col">
                  {/* Action & Search Bar above Table */}
                  <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFormTab("items")}
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition-colors cursor-pointer",
                          formTab === "items"
                            ? "bg-blue-600 text-white shadow-xs"
                            : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                        )}
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>2. รายการสินค้า / รถยนต์ที่ส่งคืน</span>
                        <span className="ml-1 px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono">
                          {items.length} รายการ
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormTab("gl")}
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition-colors cursor-pointer",
                          formTab === "gl"
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300"
                        )}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>การลงบัญชีแยกประเภท</span>
                        <span className="ml-1 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono">
                          {glLines.length}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600 dark:text-slate-400">ค้นหา:</span>
                        <Input
                          value={itemSearchText}
                          onChange={(e) => setItemSearchText(e.target.value)}
                          className="h-7 text-xs w-48 bg-white dark:bg-slate-900 border-slate-300"
                        />
                      </div>
                      {formTab === "items" && (
                        <div className="flex items-center gap-2">
                          {formProductType === "CAR" && (
                            <Button
                              size="sm"
                              type="button"
                              variant="outline"
                              onClick={handleOpenVehicleModal}
                              className="bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900 text-xs h-7 px-2.5 flex items-center gap-1 font-medium"
                            >
                              <Car className="w-3.5 h-3.5" />
                              <span>เลือกรถจากประวัติ (F2)</span>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            type="button"
                            onClick={() => handleOpenItemModal(items.length)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+ เพิ่มรายการสินค้า</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {formTab === "items" ? (
                  /* Line Items Table (Scrollable inside Card 2 only) */
                  <div className="flex-1 min-h-0 overflow-auto">
                    <Table className="w-full">
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                          <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px]">ลำดับ</TableHead>
                          <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสินค้า</TableHead>
                          <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ชื่อสินค้า</TableHead>
                          <TableHead rowSpan={2} className="w-12 h-auto text-center align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">รหัสสี</TableHead>
                          <TableHead rowSpan={2} className="w-36 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คัสซี / เลขตัวถัง</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">เลขเครื่อง</TableHead>
                          <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ปริมาณ</TableHead>
                          <TableHead colSpan={2} className="h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">ราคา/หน่วย</TableHead>
                          <TableHead rowSpan={2} className="w-24 h-auto text-right align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">จำนวนเงิน</TableHead>
                          <TableHead rowSpan={2} className="w-28 h-auto text-left align-middle px-1.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">คำอธิบายรายการ</TableHead>
                          <TableHead rowSpan={2} className="w-20 h-auto text-center align-middle px-1 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">สถานะ</TableHead>
                          <TableHead rowSpan={2} className="w-8 h-auto text-center align-middle px-0.5 py-1 text-[11px] border-l border-slate-200 dark:border-slate-700">ลบ</TableHead>
                        </TableRow>
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold">
                          <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                          <TableHead className="w-12 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                          <TableHead className="w-24 h-auto text-center px-1 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#1</TableHead>
                          <TableHead className="w-14 h-auto text-center px-0.5 py-0.5 text-[11px] border-l border-slate-200 dark:border-slate-700">#2</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {displayedItems.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={14} className="text-center py-8 text-slate-400">
                              ไม่พบรายการสินค้า / รถยนต์
                            </TableCell>
                          </TableRow>
                        ) : (
                          displayedItems.map((item, index) => {
                            const originalIndex = item.originalIndex ?? index
                            const lineAmount = (Number(item.qty1) || 0) * (Number(item.unit_cost1) || 0) + (Number(item.qty2) || 0) * (Number(item.unit_cost2) || 0)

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
                                      value={item.product_code}
                                      onChange={(e) => handleLineChange(originalIndex, "product_code", e.target.value)}
                                      onBlur={() => handleProductCodeBlur(originalIndex)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault()
                                          handleProductCodeBlur(originalIndex)
                                        } else if (e.key === "F4") {
                                          e.preventDefault()
                                          handleOpenItemModal(originalIndex)
                                        }
                                      }}
                                      className={cn(
                                        "h-7 text-xs font-mono font-bold text-center px-1 pr-6 w-full bg-white dark:bg-slate-800",
                                        errorRow?.index === originalIndex && errorRow?.field === "product_code" &&
                                          "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                                      )}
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
                                    value={item.product_name || ""}
                                    title={item.product_name || ""}
                                    className="h-7 text-xs font-bold px-1.5 w-full bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-red-700 dark:text-red-400 truncate [&:disabled]:[-webkit-text-fill-color:currentColor]"
                                  />
                                </TableCell>

                                {/* 4. รหัสสี */}
                                <TableCell className="text-center px-0.5 py-1">
                                  <Input
                                    value={item.color_code || ""}
                                    maxLength={4}
                                    onChange={(e) => handleLineChange(originalIndex, "color_code", e.target.value)}
                                    className={cn(
                                      "h-7 text-xs font-mono text-center px-0.5 w-full bg-white dark:bg-slate-800",
                                      errorRow?.index === originalIndex && errorRow?.field === "color_code" &&
                                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                                    )}
                                  />
                                </TableCell>

                                {/* 5. คัสซี / เลขตัวถัง (Search from iszdta.BIKSTY) */}
                                <TableCell className="text-center px-1 py-1">
                                  <div className="relative flex items-center">
                                    <Input
                                      value={item.chassis_no || ""}
                                      maxLength={20}
                                      onChange={(e) => handleLineChange(originalIndex, "chassis_no", e.target.value)}
                                      onBlur={() => handleChassisBlur(originalIndex)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault()
                                          handleChassisBlur(originalIndex)
                                        } else if (e.key === "F4") {
                                          e.preventDefault()
                                          handleOpenChassisModal(originalIndex)
                                        }
                                      }}
                                      className={cn(
                                        "h-7 text-xs font-mono font-bold text-center px-1 pr-6 w-full bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400",
                                        errorRow?.index === originalIndex && errorRow?.field === "chassis_no" &&
                                          "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 !text-rose-700 dark:!text-rose-300"
                                      )}
                                    />
                                    <button
                                      type="button"
                                      tabIndex={-1}
                                      onClick={() => handleOpenChassisModal(originalIndex)}
                                      title="ค้นหาเลขคัสซี (F4)"
                                      className="absolute right-1 text-slate-400 hover:text-blue-600 p-0.5"
                                    >
                                      <Search className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </TableCell>

                                {/* 6. เลขเครื่อง */}
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    value={item.engine_no || ""}
                                    maxLength={20}
                                    onChange={(e) => handleLineChange(originalIndex, "engine_no", e.target.value)}
                                    className="h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800"
                                  />
                                </TableCell>

                                {/* 7. จำนวน (#1) */}
                                <TableCell className="text-right px-0.5 py-1">
                                  <AS400AmountInput
                                    decimals={0}
                                    value={item.qty1}
                                    onChange={(val) => handleLineChange(originalIndex, "qty1", Math.max(0, Math.round(val)))}
                                    className={cn(
                                      "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                      errorRow?.index === originalIndex && errorRow?.field === "qty1" &&
                                        "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300 font-bold"
                                    )}
                                  />
                                </TableCell>

                                {/* 8. จำนวน (#2) */}
                                <TableCell className="text-right px-0.5 py-1">
                                  <AS400AmountInput
                                    decimals={0}
                                    disabled={effectiveCvt(item.conv_qty) <= 1}
                                    value={item.qty2 || 0}
                                    onChange={(val) => handleLineChange(originalIndex, "qty2", Math.max(0, Math.round(val)))}
                                    onBlur={() => handleNormalizeLineQty(originalIndex)}
                                    className={cn(
                                      "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                      effectiveCvt(item.conv_qty) <= 1 && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                    )}
                                  />
                                </TableCell>

                                {/* 9. ราคา/หน่วย (#1) */}
                                <TableCell className="text-right px-1 py-1">
                                  <AS400AmountInput
                                    decimals={2}
                                    value={item.unit_cost1}
                                    onChange={(val) => handleLineChange(originalIndex, "unit_cost1", Math.max(0, val))}
                                    className="h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800"
                                  />
                                </TableCell>

                                {/* 10. ราคา (#2) - 3 ตำแหน่งตาม AS/400 */}
                                <TableCell className="text-right px-0.5 py-1">
                                  <AS400AmountInput
                                    decimals={3}
                                    disabled={effectiveCvt(item.conv_qty) <= 1}
                                    value={item.unit_cost2 || 0}
                                    onChange={(val) => handleLineChange(originalIndex, "unit_cost2", Math.max(0, val))}
                                    className={cn(
                                      "h-7 text-xs font-mono text-right px-1 w-full bg-white dark:bg-slate-800",
                                      effectiveCvt(item.conv_qty) <= 1 && "bg-slate-100 dark:bg-slate-800 cursor-not-allowed text-slate-400"
                                    )}
                                  />
                                </TableCell>

                                {/* 11. จำนวนเงิน (บาท) */}
                                <TableCell className="text-right px-1.5 py-1 font-mono font-bold text-slate-800 dark:text-slate-200">
                                  {lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </TableCell>

                                {/* 12. คำอธิบายรายการ */}
                                <TableCell className="text-left px-1.5 py-1">
                                  <Input
                                    value={item.notes || ""}
                                    maxLength={50}
                                    onChange={(e) => handleLineChange(originalIndex, "notes", e.target.value)}
                                    className="h-7 text-xs px-1.5 w-full bg-white dark:bg-slate-800"
                                  />
                                </TableCell>

                                {/* 13. สถานะ */}
                                <TableCell className="text-center px-1 py-1">
                                  <select
                                    value={item.status || "A"}
                                    onChange={(e) => handleLineChange(originalIndex, "status", e.target.value)}
                                    className={cn(
                                      "h-7 text-xs font-semibold rounded border px-1.5 py-0 w-full focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer transition-colors",
                                      (item.status === "I" || item.status === "ยกเลิก")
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
                                    onClick={() => handleDeleteItem(originalIndex)}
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
                  ) : (
                    /* G/L Distribution View (Scrollable inside Card 2 only) */
                    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                      <div className="shrink-0 p-2 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                            ✓ ยอดเดบิต/เครดิตสมดุล
                          </Badge>
                          <span className="text-xs text-slate-500">
                            สมุดรายวันซื้อ <strong>{formProductType === "CAR" ? "405 (รถยนต์)" : "404 (ทั่วไป/อะไหล่)"}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 overflow-auto">
                        <Table>
                          <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10">
                            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
                              <TableHead className="w-14 text-center px-1 py-1.5">ลำดับ</TableHead>
                              <TableHead className="w-24 text-center px-1.5 py-1.5">สาขา/แผนก</TableHead>
                              <TableHead className="w-28 text-center px-1.5 py-1.5">รหัสบัญชี</TableHead>
                              <TableHead className="min-w-[220px] text-left px-2 py-1.5">ชื่อบัญชี / คำอธิบายรายการ (G/L Narrative)</TableHead>
                              <TableHead className="w-32 text-right px-2 py-1.5 font-bold">เดบิต (Dr)</TableHead>
                              <TableHead className="w-32 text-right px-2 py-1.5 font-bold">เครดิต (Cr)</TableHead>
                              <TableHead className="w-16 text-center px-1 py-1.5">สถานะ</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                            {glLines.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={7} className="text-center py-10 text-slate-400">
                                  ยังไม่มีรายการลงบัญชี (ระบบจะคำนวณอัตโนมัติเมื่อระบุรายการสินค้า)
                                </TableCell>
                              </TableRow>
                            ) : (
                              glLines.map((g, idx) => (
                                <TableRow key={`gl-${idx}`} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                                  <TableCell className="text-center font-mono py-1.5 px-1 text-slate-500">{g.rc_no}</TableCell>
                                  <TableCell className="text-center font-mono font-semibold py-1.5">{g.prefix_code}</TableCell>
                                  <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{g.account_code}</TableCell>
                                  <TableCell className="py-1.5 px-2">
                                    <div className="font-medium text-slate-800 dark:text-slate-200">{g.account_name}</div>
                                    <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">{g.description}</div>
                                  </TableCell>
                                  <TableCell className="text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                    {g.debit > 0 ? formatCurrency(g.debit) : ""}
                                  </TableCell>
                                  <TableCell className="text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                                    {g.credit > 0 ? formatCurrency(g.credit) : ""}
                                  </TableCell>
                                  <TableCell className="text-center py-1.5 px-1">
                                    <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-300">
                                      ปกติ
                                    </span>
                                  </TableCell>
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}

                  {/* Totals Summary Footer (Pinned at bottom of Card 2) */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-3 py-2 shrink-0">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                      {/* Thai Baht text on Left */}
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-600 dark:text-slate-400 text-xs">จำนวนเงินตัวอักษร:</span>
                        <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                          ( {thaiBahtText(calculatedGrandTotal)} )
                        </span>
                      </div>

                      {/* 4 Summary Boxes on Right */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full md:w-auto text-xs">
                        <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                          <span className="text-[10px] text-slate-500">
                            มูลค่าสินค้าก่อนภาษี
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            {formatCurrency(calculatedSubtotal)}
                          </span>
                        </div>

                        <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                          <span className="text-[10px] text-slate-500">ส่วนลด</span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            0.00
                          </span>
                        </div>

                        <div className="flex flex-col gap-0.5 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-right">
                          <span className="text-[10px] text-slate-500">
                            {formVatFlag !== "N" ? `ภาษีมูลค่าเพิ่ม (${formVatRate}%)` : "ภาษีมูลค่าเพิ่ม (0%)"}
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                            {formatCurrency(calculatedVatAmount)}
                          </span>
                        </div>

                        <div className="flex flex-col gap-0.5 p-2 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-right">
                          <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">รวมเงินทั้งสิ้น</span>
                          <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">
                            {formatCurrency(calculatedGrandTotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
            </div>
          )}


          {/* ═════════════════════════════════════════════════════════════
              STEP 2: เลือกใบรับของที่จะตัดหนี้ (AS/400 SCRDA2 / SCRN08 — Image 5)
          ═════════════════════════════════════════════════════════════ */}
          {wizardStep === 2 && (
            <div className="flex-1 flex flex-col min-h-0 gap-2 overflow-hidden">
              
              {/* Single Consolidated Header Row (Row 1 & 2 Combined into One Row) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 text-xs flex-wrap min-w-0">
                  <div className="p-1 bg-rose-600/10 text-rose-600 rounded shrink-0">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-xs shrink-0">
                    APM150 ใบลดหนี้/ใบเพิ่มหนี้
                  </span>
                  <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white font-mono text-[11px] h-5 px-2 shrink-0">
                    {docCodeLabel}
                  </Badge>
                  <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
                  <span className="text-slate-600 dark:text-slate-400 font-mono text-[11px] shrink-0">
                    บริษัท <strong className="text-slate-800 dark:text-slate-200">99</strong> (<strong className="text-slate-700 dark:text-slate-300">00 สำนักงานใหญ่</strong>)
                  </span>
                  <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
                  <span className="text-purple-700 dark:text-purple-400 font-bold font-mono text-[11px] truncate">
                    ผู้จำหน่าย: {formVendorCode} {formVendorName}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-full font-medium text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400">
                    <Check className="w-3 h-3" />
                    <span>1. ข้อมูลหัวเอกสาร</span>
                  </div>
                  <span className="text-slate-400 text-[10px]">→</span>
                  <div className={cn(
                    "flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-[11px] text-white shadow-2xs",
                    isDebitNote ? "bg-amber-600" : "bg-blue-600"
                  )}>
                    <span>{isDebitNote ? "2. ปรับเพิ่มหนี้ใบรับของ/ใบกำกับ" : "2. ตัดยอดใบรับของ/ใบกำกับ"}</span>
                  </div>
                </div>
              </div>

              {/* Alert banner for Edit Mode with existing allocations */}
              {isEditMode && vouchers.some(v => (v.previous_cut_amount || 0) > 0) && (
                <div className="bg-amber-50/95 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/70 rounded-lg px-3 py-2 flex items-center justify-between gap-3 text-xs shrink-0 shadow-2xs">
                  <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>
                      <strong>โหมดแก้ไขเอกสาร #{formDocNo}:</strong> เอกสารนี้มีการ{isDebitNote ? "เพิ่มหนี้เดิม" : "ตัดยอดเดิม"}ไว้ที่ใบรับของ{" "}
                      <strong className="font-mono text-blue-700 dark:text-blue-400 underline">
                        {vouchers.filter(v => (v.previous_cut_amount || 0) > 0).map(v => v.voucher_no).join(", ")}
                      </strong>
                      {" "}(ยอดรวม {formatCurrency(vouchers.reduce((acc, v) => acc + (v.previous_cut_amount || 0), 0))} บาท)
                      {" "}— หากต้องการเปลี่ยน ให้กดปุ่ม <strong>[{isDebitNote ? "ยกเลิกเพิ่ม" : "ยกเลิกตัด"}]</strong> ที่แถวเดิม หรือกดปุ่ม <strong>[{isDebitNote ? "ล้างยอดเพิ่มหนี้ (F4)" : "ล้างยอดตัดเดิม (F4)"}]</strong> เพื่อคืนค่าแล้วเลือกใบใหม่
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleResetAllocations}
                    className="h-6.5 px-2.5 text-[11px] font-semibold bg-white hover:bg-amber-100 text-amber-800 border-amber-300 shrink-0 shadow-2xs gap-1.5"
                  >
                    <RotateCcw className="w-3 h-3 text-amber-600" />
                    {isDebitNote ? "ล้างยอดเพิ่มหนี้ (F4)" : "ล้างยอดตัดเดิม (F4)"}
                  </Button>
                </div>
              )}

              {/* Subfile 02: Table of Open Receipt Vouchers (Image 5 & SSM210 Style) */}
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 shadow-2xs space-y-1.5 flex flex-col flex-1 min-h-[220px] overflow-hidden">
                
                <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800 shrink-0">
                  <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 text-xs">
                    <Layers className={cn("h-3.5 w-3.5", isDebitNote ? "text-amber-600" : "text-blue-600")} />
                    <span>{isDebitNote ? "รายการใบรับของ / ใบกำกับภาษีที่จะปรับเพิ่มหนี้" : "รายการใบรับของ / ใบกำกับภาษีที่ค้างชำระ"}</span>
                  </div>
                  <Badge variant="outline" className={cn(
                    "text-[10px] font-mono py-0 h-4.5 px-2",
                    isDebitNote ? "text-amber-700 border-amber-300 bg-amber-50/50" : "text-blue-700 border-blue-300 bg-blue-50/50"
                  )}>
                    พบ {vouchers.length} ใบรับของ
                  </Badge>
                </div>

                <div className="flex-1 min-h-0 rounded border border-slate-200 dark:border-slate-800 overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 font-mono sticky top-0 z-10 shadow-2xs">
                      <TableRow className="h-6.5 text-[11px]">
                        <TableHead className="w-14 text-center font-bold py-0.5 px-1">Rc No</TableHead>
                        <TableHead className="w-14 text-center font-bold py-0.5 px-1">Dp. Cd</TableHead>
                        <TableHead className="w-12 text-center font-bold py-0.5 px-1">Yr</TableHead>
                        <TableHead className="w-36 font-bold py-0.5 px-1.5">Tax Invoice No.</TableHead>
                        <TableHead className="w-24 text-center font-bold py-0.5 px-1">Date</TableHead>
                        <TableHead className="w-24 text-center font-bold py-0.5 px-1">Due Date</TableHead>
                        <TableHead className="w-32 text-right font-bold py-0.5 px-1.5">Tax Inv. Amount</TableHead>
                        <TableHead className="w-32 text-right font-bold py-0.5 px-1.5">Balance</TableHead>
                        <TableHead className="w-32 text-right font-bold py-0.5 px-1.5">{isDebitNote ? "จัดสรรเพิ่มหนี้" : "ตัดใบลดหนี้"}</TableHead>
                        <TableHead className="w-24 text-center font-bold py-0.5 px-1">{isDebitNote ? "เลือกเพิ่ม" : "เลือกตัด"}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {vouchersLoading ? (
                        <TableRow>
                          <TableCell colSpan={10} className="text-center py-6 text-slate-500">
                            <div className="flex flex-col items-center justify-center gap-1.5">
                              <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />
                              <span className="text-xs">กำลังดึงรายการใบรับของที่ค้างชำระ...</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : vouchers.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={10} className="text-center py-6 text-slate-500 text-xs">
                            ไม่พบรายการใบรับของที่ค้างชำระสำหรับผู้จำหน่ายนี้
                          </TableCell>
                        </TableRow>
                      ) : (
                        vouchers.map((v) => {
                          const isSelected = Number(referRcNo) === Number(v.rc_no)
                          return (
                            <TableRow
                              key={`voucher-row-${v.rc_no}`}
                              onClick={() => {
                                setReferRcNo(v.rc_no)
                                if ((v.allocated_amt || 0) === 0 && balanceLeft > 0) {
                                  const alloc = isDebitNote ? balanceLeft : Math.min(balanceLeft, v.balance)
                                  if (alloc > 0) {
                                    handleAllocateVoucher(v.rc_no, alloc)
                                  }
                                } else {
                                  updateAdjustAmount(v.allocated_amt > 0 ? v.allocated_amt : (isDebitNote ? balanceLeft : Math.min(balanceLeft, v.balance)))
                                }
                              }}
                              onDoubleClick={() => {
                                setReferRcNo(v.rc_no)
                                handleAllocateVoucher(v.rc_no)
                              }}
                              className={cn(
                                "h-6.5 font-mono cursor-pointer transition-colors border-b select-none text-[11px]",
                                isSelected
                                  ? "!bg-blue-600 hover:!bg-blue-600 !text-white font-medium"
                                  : "hover:!bg-transparent"
                              )}
                              title={isDebitNote ? "คลิกเพื่อเลือกรายการ หรือ ดับเบิลคลิกเพื่อเพิ่มหนี้ทันที" : "คลิกเพื่อเลือกรายการ หรือ ดับเบิลคลิกเพื่อตัดยอดทันที"}
                            >
                              <TableCell className={cn("text-center py-0.5 px-1 font-mono", isSelected ? "!text-white/80" : "text-slate-500")}>
                                {String(v.rc_no).padStart(4, "0")}
                              </TableCell>
                              <TableCell className={cn("text-center py-0.5 px-1 font-mono", isSelected ? "!text-white" : "text-slate-700")}>
                                {v.dept_code}
                              </TableCell>
                              <TableCell className={cn("text-center py-0.5 px-1 font-mono", isSelected ? "!text-white" : "text-slate-700")}>
                                {v.fiscal_year}
                              </TableCell>
                              <TableCell className={cn("font-bold py-0.5 px-1.5 font-mono", isSelected ? "!text-white" : "text-blue-700 dark:text-blue-400")}>
                                <div className="flex items-center gap-1.5">
                                  <span>{v.voucher_no}</span>
                                  {isEditMode && (v.previous_cut_amount || 0) > 0 && (
                                    <span className={cn(
                                      "text-[9px] px-1 py-0.2 rounded font-sans font-bold border",
                                      isSelected
                                        ? "bg-amber-400 text-slate-900 border-amber-300"
                                        : "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 border-amber-300"
                                    )}>
                                      {isDebitNote ? "เพิ่มเดิม" : "ตัดเดิม"}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className={cn("text-center py-0.5 px-1 font-mono", isSelected ? "!text-white" : "text-slate-700")}>
                                {v.doc_date_formatted}
                              </TableCell>
                              <TableCell className={cn("text-center py-0.5 px-1 font-mono", isSelected ? "!text-white" : "text-slate-700")}>
                                {v.due_date_formatted}
                              </TableCell>
                              <TableCell className={cn("text-right py-0.5 px-1.5 font-mono", isSelected ? "!text-white font-semibold" : "text-slate-900 dark:text-slate-100 font-semibold")}>
                                {formatCurrency(v.amount)}
                              </TableCell>
                              <TableCell className={cn("text-right font-bold py-0.5 px-1.5 font-mono", isSelected ? "!text-yellow-200" : "text-yellow-600 dark:text-yellow-400")}>
                                {formatCurrency(v.balance)}
                              </TableCell>
                              <TableCell className={cn("text-right font-bold py-0.5 px-1.5 font-mono", isSelected ? "!text-emerald-200" : v.allocated_amt > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400")}>
                                {v.allocated_amt > 0 ? formatCurrency(v.allocated_amt) : "-"}
                              </TableCell>
                              <TableCell className="text-center py-0.5 px-1">
                                {v.allocated_amt > 0 ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleCancelSpecificVoucher(v.rc_no)
                                    }}
                                    className={cn(
                                      "h-5 px-1.5 text-[10px] font-semibold transition-all shadow-2xs",
                                      isSelected
                                        ? "bg-rose-500 text-white border-rose-400 hover:bg-rose-600"
                                        : "text-rose-600 border-rose-300 hover:bg-rose-50"
                                    )}
                                    title={isDebitNote ? "ยกเลิกการเพิ่มหนี้ใบนี้ และคืนค่ายอดเพื่อเลือกใหม่" : "ยกเลิกการตัดยอดใบนี้ และคืนค่ายอดตัดเพื่อเลือกใหม่"}
                                  >
                                    {isDebitNote ? "ยกเลิกเพิ่ม" : "ยกเลิกตัด"}
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      if (balanceLeft <= 0) {
                                        setFeedbackMsg({
                                          type: "error",
                                          text: isDebitNote
                                            ? (isEditMode && vouchers.some(item => item.allocated_amt > 0)
                                                ? "ยอดเพิ่มหนี้ถูกจัดสรรไว้แล้ว หากต้องการเปลี่ยนตัวรับ กรุณากดปุ่ม [ยกเลิกเพิ่ม] ที่แถวเดิม หรือกดปุ่ม [ล้างยอดเพิ่มหนี้ (F4)] เพื่อคืนค่ายอดก่อน"
                                                : "ยอดเงินใบเพิ่มหนี้ถูกจัดสรรครบถ้วนแล้ว ไม่มียอดคงค้างเหลือให้จัดสรร")
                                            : (isEditMode && vouchers.some(item => item.allocated_amt > 0)
                                                ? "ยอดตัดถูกจัดสรรไว้แล้ว หากต้องการเปลี่ยนตัวตัด กรุณากดปุ่ม [ยกเลิกตัด] ที่แถวเดิม หรือกดปุ่ม [ล้างยอดตัดเดิม (F4)] เพื่อคืนค่ายอดก่อน"
                                                : "ยอดเงินใบลดหนี้ถูกตัดครบถ้วนแล้ว ไม่มียอดคงค้างเหลือให้ตัด")
                                        })
                                        return
                                      }
                                      setReferRcNo(v.rc_no)
                                      handleAllocateVoucher(v.rc_no)
                                    }}
                                    disabled={!isDebitNote && v.balance <= 0}
                                    className={cn(
                                      "h-5 px-2 text-[10px] font-semibold transition-all shadow-2xs",
                                      isSelected
                                        ? "bg-white text-blue-700 hover:bg-blue-50 border border-white"
                                        : balanceLeft <= 0
                                        ? "bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-200"
                                        : isDebitNote
                                        ? "bg-amber-600 hover:bg-amber-700 text-white"
                                        : "bg-blue-600 hover:bg-blue-700 text-white"
                                    )}
                                    title={
                                      balanceLeft <= 0
                                        ? (isDebitNote ? "ยอดเงินถูกจัดสรรครบแล้ว (กดยกเลิกเพิ่มที่แถวเดิมเพื่อเลือกใบนี้แทน)" : "ยอดเงินถูกตัดครบแล้ว (กดยกเลิกตัดที่แถวเดิมเพื่อเลือกใบนี้แทน)")
                                        : (isDebitNote ? "คลิกเพื่อเพิ่มหนี้ให้ใบรับของใบนี้ทันที" : "คลิกเพื่อตัดยอดใบนี้ทันที")
                                    }
                                  >
                                    {isDebitNote ? "+ เพิ่มหนี้" : "ตัดยอด"}
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Subscreen 08: Allocation Input Box (AS/400 APM150 SCRN03 & SSM210 Style — White Card) */}
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 font-sans text-xs space-y-2 shadow-2xs shrink-0">
                
                {/* Top Compact Summary Bar: Document No, Date, Total Adjust Amount, Running No, Branch */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 text-[11px]">
                  <div className="bg-slate-50 dark:bg-slate-800/50 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">เลขที่เอกสาร:</span>
                    <strong className={cn(
                      "font-mono font-bold",
                      isEditMode ? "text-red-700 dark:text-red-400" : "text-blue-600 dark:text-blue-400"
                    )}>
                      {isEditMode && formDocNo ? (
                        `#${formDocNo}`
                      ) : previewDocNo ? (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <span className="text-blue-700 dark:text-blue-400 font-bold">#{previewDocNo}</span>
                          <span className="text-[10px] font-medium text-slate-500">
                            ({previewBookCode === "611" ? "611-รถยนต์" : "614-ทั่วไป"})
                          </span>
                        </span>
                      ) : (
                        "(สร้างอัตโนมัติเมื่อบันทึก)"
                      )}
                    </strong>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">วันที่:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-mono font-bold">{formProcessDate}</strong>
                  </div>

                  <div className={cn(
                    "px-2 py-1 rounded border flex items-center justify-between",
                    isDebitNote
                      ? "bg-amber-50/60 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/50"
                      : "bg-blue-50/60 dark:bg-blue-950/30 border-blue-200/80 dark:border-blue-800/50"
                  )}>
                    <span className={cn("font-medium", isDebitNote ? "text-amber-800 dark:text-amber-300" : "text-blue-800 dark:text-blue-300")}>
                      {isDebitNote ? "ยอดเพิ่มหนี้รวม:" : "ยอดตัดหนี้รวม:"}
                    </span>
                    <strong className={cn("font-mono font-bold", isDebitNote ? "text-amber-700 dark:text-amber-300" : "text-blue-700 dark:text-blue-300")}>
                      {formatCurrency(formTotalAdjustAmount)} บาท
                    </strong>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/60 flex items-center justify-between font-mono text-[10px]">
                    <span className="text-slate-500">ลำดับ/แผนก:</span>
                    <span className="text-slate-800 dark:text-slate-200 font-bold">
                      #{runningNo} | {branchDeptPayment || "00 / 01"}
                    </span>
                  </div>
                </div>

                {/* Form Details matching SSM210 Images 3 & 4 */}
                <div className="grid grid-cols-1 md:grid-cols-[160px_180px_1fr] gap-x-4 gap-y-2 items-center text-[11px]">
                  
                  {/* Row 1: Refer Record No */}
                  <span className="text-left md:text-right font-semibold text-slate-700 dark:text-slate-300">
                    อ้างอิงลำดับที่:
                  </span>
                  <Input
                    type="number"
                    value={referRcNo}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setReferRcNo(val)
                      const found = vouchers.find(v => Number(v.rc_no) === val)
                      if (found) {
                        updateAdjustAmount(found.allocated_amt > 0 ? found.allocated_amt : (isDebitNote ? balanceLeft : Math.min(balanceLeft, found.balance)))
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleAllocateVoucher()
                      }
                    }}
                    className="h-6.5 text-xs font-mono border-primary ring-1 ring-primary bg-primary/5 focus:bg-background font-bold text-center"
                  />
                  <div className="flex items-center gap-2 text-xs">
                    {selectedVoucher ? (
                      <>
                        <span className="text-slate-500 text-[11px]">{isDebitNote ? "ยอดหนี้ก่อนเพิ่ม:" : "ยอดหนี้ก่อนตัด:"}</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {formatCurrency(
                            isDebitNote
                              ? selectedVoucher.balance - (selectedVoucher.allocated_amt || 0)
                              : selectedVoucher.balance + (selectedVoucher.allocated_amt || 0)
                          )} บาท
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">|</span>
                        <span className="text-slate-500 text-[11px]">{isDebitNote ? "ใบรับที่เพิ่มหนี้:" : "ใบรับเดิมที่ตัดยอด:"}</span>
                        <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {selectedVoucher.voucher_no}
                        </span>
                        {formTaxInvNo && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">|</span>
                            <span className="text-slate-500 text-[11px]">ใบกำกับใหม่:</span>
                            <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                              #{formTaxInvNo}
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400 text-[10px]">
                        (เลือกรายการใบรับของจากตารางด้านบน หรือ กรอกเลขลำดับ Rc No)
                      </span>
                    )}
                  </div>

                  {/* Row 2: Adjust Amount (AS/400 2D Edit Code with comma formatting) */}
                  <span className="text-left md:text-right font-semibold text-slate-700 dark:text-slate-300">
                    {isDebitNote ? "จำนวนเงินเพิ่มหนี้:" : "จำนวนเงินตัดยอด:"}
                  </span>
                  <Input
                    type="text"
                    value={adjustInputStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setAdjustInputStr(e.target.value)
                      const raw = e.target.value.replace(/,/g, "")
                      const num = parseFloat(raw)
                      setAdjustInputAmt(!isNaN(num) ? num : 0)
                    }}
                    onBlur={() => {
                      const raw = adjustInputStr.replace(/,/g, "")
                      const num = parseFloat(raw) || 0
                      updateAdjustAmount(num)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        const raw = adjustInputStr.replace(/,/g, "")
                        const num = parseFloat(raw) || 0
                        updateAdjustAmount(num)
                        handleAllocateVoucher(undefined, num)
                      }
                    }}
                    className={cn(
                      "h-6.5 text-xs text-right font-mono border-primary ring-1 ring-primary bg-primary/5 focus:bg-background font-bold",
                      isDebitNote ? "text-amber-700 dark:text-amber-400" : "text-blue-700 dark:text-blue-400"
                    )}
                  />
                  <div className="flex items-center gap-3 text-xs">
                    {balanceLeft > 0 && selectedVoucher && (isDebitNote || selectedVoucher.balance > 0) && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const raw = adjustInputStr.replace(/,/g, "")
                          const num = parseFloat(raw) || (isDebitNote ? balanceLeft : Math.min(balanceLeft, selectedVoucher.balance))
                          updateAdjustAmount(num)
                          handleAllocateVoucher(selectedVoucher.rc_no, num)
                        }}
                        className={cn(
                          "h-6.5 px-2.5 text-white text-[11px] font-semibold gap-1 shadow-2xs",
                          isDebitNote ? "bg-amber-600 hover:bg-amber-700" : "bg-blue-600 hover:bg-blue-700"
                        )}
                      >
                        <Check className="w-3 h-3" />
                        <span>{isDebitNote ? "เพิ่มหนี้ใบนี้ (Enter)" : "ตัดยอดใบนี้ (Enter)"}</span>
                      </Button>
                    )}
                    {selectedVoucher && (
                      <>
                        <span className="text-slate-500 text-[11px]">{isDebitNote ? "ยอดหนี้ยกไปหลังเพิ่มหนี้:" : "ยอดหนี้ยกไปหลังตัด:"}</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {formatCurrency(
                            selectedVoucher.allocated_amt > 0
                              ? selectedVoucher.balance
                              : isDebitNote
                              ? Math.round(((selectedVoucher.balance) + (Number(adjustInputAmt) || 0)) * 100) / 100
                              : Math.max(0, Math.round(((selectedVoucher.balance) - (Number(adjustInputAmt) || 0)) * 100) / 100)
                          )} บาท
                        </span>
                      </>
                    )}
                  </div>

                  {/* Row 3: Balance Left (Moved underneath Adjust Amount for optimal UX flow) */}
                  <span className="text-left md:text-right font-semibold text-slate-700 dark:text-slate-300">
                    {isDebitNote ? "ยอดคงเหลือที่ต้องเพิ่มหนี้:" : "ยอดคงเหลือที่ต้องตัดหนี้:"}
                  </span>
                  <div className={cn(
                    "h-6.5 px-2.5 flex items-center justify-end rounded font-mono font-bold text-xs border",
                    balanceLeft === 0
                      ? "bg-emerald-50/80 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
                      : "bg-amber-50/80 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800"
                  )}>
                    <span>{formatCurrency(balanceLeft)}</span>
                    <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">บาท</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {balanceLeft === 0 ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1 text-[11px] bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/60">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{isDebitNote ? "จัดสรรเพิ่มหนี้ครบถ้วน 100% พร้อมบันทึกข้อมูลสมบูรณ์" : "ตัดยอดครบถ้วน 100% พร้อมบันทึกข้อมูลสมบูรณ์"}</span>
                        </span>
                        {isEditMode && vouchers.some(v => v.allocated_amt > 0) && (
                          <span className="text-[10px] text-slate-500">
                            ({isDebitNote ? "หากต้องการเปลี่ยน ให้กดปุ่ม [ยกเลิกเพิ่ม] หรือกด [F4]" : "หากต้องการเปลี่ยนตัวตัด ให้กดปุ่ม [ยกเลิกตัด] หรือกด [F4]"})
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400 font-bold text-[11px] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800/60 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>{isDebitNote ? `ยังมียอดคงค้างที่ยังไม่ได้เพิ่มหนี้อีก ${formatCurrency(balanceLeft)} บาท` : `ยังมียอดคงค้างที่ยังไม่ได้ตัดอีก ${formatCurrency(balanceLeft)} บาท`}</span>
                      </span>
                    )}
                  </div>

                </div>

              </div>
            </div>
          )}

        {/* ═════════════════════════════════════════════════════════════
            STICKY FOOTER BAR FOR WIZARD MODE (APM140 / RULE 10 COMPLIANCE)
        ═════════════════════════════════════════════════════════════ */}
        <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-4 text-xs">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (wizardStep === 2) {
                  setWizardStep(1)
                } else {
                  fetchNotes()
                  setViewMode("list")
                }
              }}
              className="h-8 text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {wizardStep === 2 ? "ย้อนกลับขั้นตอนที่ 1 (F12)" : "กลับหน้าเดิม"}
            </Button>
            <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
              Entry User : Admin : {formProcessDate || "15/10/26"} | Edit User : - - : -
            </span>
          </div>

          <div className="flex items-center gap-2">
            {wizardStep === 1 && (
              <>
                {isEditMode && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (formDocNo) handleOpenPrintPreview(formDocNo)
                    }}
                    className="h-8 text-xs gap-1.5 text-purple-700 dark:text-purple-400 border-purple-200 hover:bg-purple-50 font-medium"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ซ้ำ (F8)</span>
                  </Button>
                )}

                <Button
                  size="sm"
                  onClick={handleProceedToStep2}
                  className={cn(
                    "h-8 text-white font-medium text-xs gap-1.5 px-3.5 shadow-sm",
                    isDebitNote ? "bg-amber-600 hover:bg-amber-700" : "bg-blue-600 hover:bg-blue-700"
                  )}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{isDebitNote ? "ไปขั้นตอนปรับเพิ่มหนี้ (Enter)" : "ไปขั้นตอนตัดยอด (Enter)"}</span>
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    fetchNotes()
                    setViewMode("list")
                  }}
                  className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
                >
                  ออก (F3)
                </Button>
              </>
            )}

            {wizardStep === 2 && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAutoAllocateWithAdvance}
                  className={cn(
                    "h-8 text-xs gap-1.5 font-medium",
                    isDebitNote
                      ? "text-amber-700 dark:text-amber-400 border-amber-300 hover:bg-amber-50"
                      : "text-blue-700 dark:text-blue-400 border-blue-200 hover:bg-blue-50"
                  )}
                >
                  <Zap className={cn("w-3.5 h-3.5", isDebitNote ? "text-amber-600" : "text-blue-600")} />
                  <span>{isDebitNote ? "เพิ่มหนี้อัตโนมัติ (F1 Advance)" : "ตัดยอดอัตโนมัติ (F1 Advance)"}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetAllocations}
                  className="h-8 text-xs gap-1.5 text-amber-700 dark:text-amber-400 border-amber-300 hover:bg-amber-50 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  <span>{isDebitNote ? "ล้างยอดเพิ่มหนี้ (F4)" : "ล้างยอดตัด (F4)"}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-rose-700 dark:text-rose-400 border-rose-300 hover:bg-rose-50 font-medium"
                >
                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>ยกเลิกเอกสาร (F24)</span>
                </Button>

                {balanceLeft === 0 && (
                  <Button
                    size="sm"
                    disabled={submitting}
                    onClick={handleSaveCompleteWorkflow}
                    className="h-8 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs shadow-sm gap-1.5"
                  >
                    {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{submitting ? "กำลังบันทึก..." : "ยืนยันบันทึกเอกสาร (Enter)"}</span>
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    fetchNotes()
                    setViewMode("list")
                  }}
                  className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
                >
                  ออก (F3)
                </Button>
              </>
            )}
          </div>
        </footer>
      </div>
    )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL: F2 VENDOR LOOKUP (BIKVM1)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-2xl text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Search className="w-4 h-4 text-blue-600" />
              <span>ค้นหาผู้จำหน่าย / เจ้าหนี้</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <Input
              value={vendorSearchQuery}
              onChange={(e) => setVendorSearchQuery(e.target.value)}
              placeholder="พิมพ์รหัสผู้ขาย หรือ ชื่อบริษัท เพื่อค้นหา..."
              className="h-8 text-xs"
            />

            <div className="max-h-80 overflow-auto border rounded">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 font-mono">
                  <TableRow className="h-7">
                    <TableHead className="w-24">รหัสผู้ขาย</TableHead>
                    <TableHead>ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                    <TableHead className="w-16 text-center">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorList
                    .filter(v => 
                      !vendorSearchQuery ||
                      v.vendor_code.includes(vendorSearchQuery) ||
                      v.vendor_name_th.includes(vendorSearchQuery)
                    )
                    .slice(0, 50)
                    .map(v => (
                      <TableRow key={`vnd-${v.vendor_code}`} className="h-8 hover:bg-slate-50 cursor-pointer" onClick={() => handleSelectVendor(v)}>
                        <TableCell className="font-mono font-bold text-blue-600">{v.vendor_code}</TableCell>
                        <TableCell>{v.vendor_name_th}</TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] text-blue-600">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: F2 VEHICLE PICK MODAL
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVehicleModalOpen} onOpenChange={setIsVehicleModalOpen}>
        <DialogContent className="max-w-4xl text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Car className="w-4 h-4 text-blue-600" />
              <span>เลือกรถยนต์จากประวัติการรับเข้าของผู้จำหน่าย {formVendorCode}</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <Input
              value={vehicleSearchQuery}
              onChange={(e) => setVehicleSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขคัสซี, เลขเครื่อง, รหัสสินค้า..."
              className="h-8 text-xs"
            />

            <div className="max-h-80 overflow-auto border rounded">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 font-mono">
                  <TableRow className="h-7 text-[11px]">
                    <TableHead className="w-40 font-bold">Frame (เลขตัวถัง)</TableHead>
                    <TableHead className="w-32 font-bold">Engine (เลขเครื่อง)</TableHead>
                    <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="w-16 text-center font-bold">สี</TableHead>
                    <TableHead className="w-28 text-right font-bold">ราคาทุน</TableHead>
                    <TableHead className="w-24 text-center font-bold">ใบรับของเดิม</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicleLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-slate-500">
                        กำลังดึงข้อมูลรถยนต์ที่รับเข้า...
                      </TableCell>
                    </TableRow>
                  ) : vehicleList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-slate-500">
                        ไม่พบประวัติรถยนต์ที่รับเข้าสำหรับผู้จำหน่ายนี้
                      </TableCell>
                    </TableRow>
                  ) : (
                    vehicleList
                      .filter(v =>
                        !vehicleSearchQuery ||
                        v.chassis_no.includes(vehicleSearchQuery) ||
                        v.engine_no.includes(vehicleSearchQuery) ||
                        v.product_code.includes(vehicleSearchQuery)
                      )
                      .map((v, i) => (
                        <TableRow key={`veh-${i}`} className="h-8 hover:bg-slate-50 cursor-pointer font-mono" onClick={() => handleSelectVehicle(v)}>
                          <TableCell className="font-bold text-blue-700">{v.chassis_no}</TableCell>
                          <TableCell>{v.engine_no || "-"}</TableCell>
                          <TableCell className="font-bold">{v.product_code}</TableCell>
                          <TableCell className="text-center">{v.color_code || "-"}</TableCell>
                          <TableCell className="text-right">{formatCurrency(v.unit_cost1)}</TableCell>
                          <TableCell className="text-center text-slate-500">{v.receipt_doc_no}</TableCell>
                          <TableCell className="text-center">
                            <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] text-blue-600">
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


      {/* ─────────────────────────────────────────────────────────────
          MODAL: ค้นหาสินค้า / อะไหล่ (Item Search Modal F4)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
        <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-600" />
              <span>{formProductType === "CAR" ? "ค้นหาข้อมูลรถยนต์" : "ค้นหาข้อมูลสินค้า / อะไหล่"}</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-xs my-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                autoFocus
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
              />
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
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  handleAddNewItemRow()
                  setItemModalOpen(false)
                }}
                className="text-blue-600 hover:underline cursor-pointer"
              >
                + เพิ่มแถวว่างโดยไม่ระบุสินค้า
              </button>
              <span>(ดับเบิลคลิกที่แถว หรือกดปุ่ม &quot;เลือก&quot; เพื่อดึงข้อมูลเข้าสู่รายการ)</span>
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


      {/* ─────────────────────────────────────────────────────────────
          MODAL: CHASSIS / FRAME NO LOOKUP (F4 Prompt)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={chassisModalOpen} onOpenChange={setChassisModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="w-5 h-5 text-blue-600" />
                <span>ค้นหาข้อมูลคัสซี / เลขตัวถัง</span>
              </div>
              <Badge variant="outline" className="text-xs font-mono text-blue-700 border-blue-300 bg-blue-50/50">
                พบ {chassisList.length} รายการในสต็อก
              </Badge>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              ค้นหาและเลือกหมายเลขตัวถัง / เลขเครื่องยนต์จากทะเบียนสต็อกรถยนต์
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-1">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
                <Input
                  autoFocus
                  placeholder="พิมพ์ค้นหาเลขคัสซี, เลขเครื่อง, รหัสสินค้า, ชื่อรุ่น..."
                  value={chassisSearch}
                  onChange={(e) => setChassisSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleSearchChassis()
                    }
                  }}
                  className="pl-8 h-8 text-xs font-mono"
                />
              </div>
              <Button
                size="sm"
                onClick={handleSearchChassis}
                disabled={loadingChassis}
                className="bg-blue-600 hover:bg-blue-700 text-white h-8 px-3 text-xs gap-1.5"
              >
                {loadingChassis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>ค้นหา</span>
              </Button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden max-h-[360px] overflow-y-auto">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 font-mono sticky top-0 z-10 shadow-2xs">
                  <TableRow className="h-7 text-[11px]">
                    <TableHead className="w-44 font-bold">คัสซี / เลขตัวถัง</TableHead>
                    <TableHead className="w-28 font-bold">เลขเครื่อง</TableHead>
                    <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                    <TableHead className="w-36 font-bold">ชื่อรุ่นสินค้า</TableHead>
                    <TableHead className="w-16 text-center font-bold">สี</TableHead>
                    <TableHead className="w-28 text-right font-bold">ราคาทุน (ก่อน VAT)</TableHead>
                    <TableHead className="w-36 font-bold">ลูกค้า / เจ้าของ</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingChassis ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                          <span>กำลังค้นหาข้อมูลคัสซี...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : chassisList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                        ไม่พบข้อมูลคัสซีที่ตรงกับเงื่อนไขการค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    chassisList.map((veh, idx) => (
                      <TableRow
                        key={`chassis-${veh.chassis_no}-${idx}`}
                        onClick={() => handleSelectChassis(veh)}
                        onDoubleClick={() => handleSelectChassis(veh)}
                        className="h-7.5 hover:bg-blue-50/70 dark:hover:bg-slate-800/60 cursor-pointer font-mono text-[11px] border-b select-none transition-colors"
                        title="ดับเบิลคลิกเพื่อเลือกรายการนี้"
                      >
                        <TableCell className="font-bold text-blue-700 dark:text-blue-400 py-1 font-mono">
                          {veh.chassis_no}
                        </TableCell>
                        <TableCell className="py-1 font-mono text-slate-700 dark:text-slate-300">
                          {veh.engine_no || "-"}
                        </TableCell>
                        <TableCell className="font-bold py-1 text-slate-900 dark:text-slate-100">
                          {veh.product_code || "-"}
                        </TableCell>
                        <TableCell className="py-1 text-slate-800 dark:text-slate-200 truncate max-w-[140px]" title={veh.product_name || veh.model_name}>
                          {veh.product_name || veh.model_name || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1 font-mono">
                          {veh.color_code || "-"}
                        </TableCell>
                        <TableCell className="text-right py-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {veh.unit_cost1 > 0 ? formatCurrency(veh.unit_cost1) : "-"}
                        </TableCell>
                        <TableCell className="py-1 text-slate-500 truncate max-w-[140px]" title={veh.customer_name}>
                          {veh.customer_name || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Button
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectChassis(veh)
                            }}
                            className="h-6 px-2.5 text-[10px] bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-2xs"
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

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
              <span>(คลิกหรือดับเบิลคลิกที่แถว หรือกดปุ่ม &quot;เลือก&quot; เพื่อดึงข้อมูลคัสซีและเลขเครื่องเข้าสู่รายการ)</span>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setChassisModalOpen(false)}
              className="h-7 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>



      {/* ─────────────────────────────────────────────────────────────
          MODAL: CANCEL CONFIRMATION (F24)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="max-w-md text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>ยืนยันยกเลิกการทำเอกสาร (F24 Cancel Voucher)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-400">
              คุณต้องการยกเลิกการบันทึกใบลดหนี้/ใบเพิ่มหนี้นี้และกลับสู่หน้ารายการใช่หรือไม่? ข้อมูลที่กรอกในวิซาร์ดจะไม่ถูกบันทึก
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsCancelModalOpen(false)}>
              ย้อนกลับ
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setIsCancelModalOpen(false)
                setViewMode("list")
              }}
            >
              ยืนยันยกเลิกเอกสาร (F24)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* ─────────────────────────────────────────────────────────────
          MODAL: DEBIT / CREDIT NOTE VOUCHER PRINT PREVIEW (F8 REPRINT)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl text-xs max-h-[92vh] overflow-y-auto print:p-0 print:border-none print:shadow-none bg-white dark:bg-slate-900">
          <DialogHeader className="print:hidden border-b pb-2">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <Printer className="w-4 h-4 text-purple-600" />
                <span>ตัวอย่างเอกสาร / พิมพ์ซ้ำ</span>
              </DialogTitle>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "doc" ? "default" : "outline"}
                  onClick={() => setPrintTab("doc")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> ใบลดหนี้/เพิ่มหนี้
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "gl" ? "default" : "outline"}
                  onClick={() => setPrintTab("gl")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> รายการลงบัญชี
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    printTab === "gl"
                      ? printElement("apm150-print-gl", `รายการลงบัญชี_${printVoucherData?.doc_no || ""}`)
                      : printElement("apm150-print-doc", `ใบลดหนี้เพิ่มหนี้_${printVoucherData?.doc_no || ""}`)
                  }
                  className="h-7 px-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              </div>
            </div>
            <DialogDescription className="text-xs text-slate-500">
              แบบฟอร์มใบลดหนี้ / ใบเพิ่มหนี้
            </DialogDescription>
          </DialogHeader>

          {printLoading ? (
            <div className="py-16 text-center text-muted-foreground flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-purple-600" />
              <span>กำลังเตรียมข้อมูลเอกสารสำหรับพิมพ์...</span>
            </div>
          ) : printVoucherData && printTab === "gl" ? (
            <StandardGlPrintView
              id="apm150-print-gl"
              voucherTitle={
                printVoucherData.note_type === "C"
                  ? "ใบสำคัญลดหนี้ และรายการลงบัญชีแยกประเภท"
                  : "ใบสำคัญเพิ่มหนี้ และรายการลงบัญชีแยกประเภท"
              }
              docNo={String(printVoucherData.doc_no || "-")}
              docDate={printVoucherData.process_date_formatted || "-"}
              metaLines={[
                { label: "ผู้จำหน่าย / เจ้าหนี้", value: `${printVoucherData.vendor_code || ""} — ${printVoucherData.vendor_name || ""}` },
                { label: "เลขที่ใบกำกับภาษี", value: printVoucherData.tax_inv_no },
              ]}
              lines={printVoucherData.gl_entries || glLines}
            />
          ) : printVoucherData ? (
            <div id="apm150-print-doc" className="p-4 space-y-4 font-sans text-slate-800 dark:text-slate-200 print:text-black">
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
                    {printVoucherData.note_type === "C" ? "ใบลดหนี้ / CREDIT NOTE" : "ใบเพิ่มหนี้ / DEBIT NOTE"}
                  </span>
                  <div className="mt-1 font-mono text-xs">
                    <span className="text-slate-500">เลขที่: </span>
                    <strong className="text-slate-900 dark:text-white print:text-black">
                      {printVoucherData.doc_code ? `[${printVoucherData.doc_code}] ` : ""}#{printVoucherData.doc_no}
                    </strong>
                  </div>
                  <div className="font-mono text-xs">
                    <span className="text-slate-500">วันที่: </span>
                    <span>{printVoucherData.process_date_formatted || "-"}</span>
                  </div>
                </div>
              </div>

              {/* Vendor & Ref Info */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-slate-500 block text-[10px]">ผู้จำหน่าย / เจ้าหนี้:</span>
                  <strong className="font-mono text-blue-700 dark:text-blue-400 font-bold">{printVoucherData.vendor_code}</strong>
                  <span className="ml-2 font-medium">{printVoucherData.vendor_name}</span>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 text-[10px]">เลขที่ใบกำกับภาษี:</span>
                    <strong className="font-mono font-bold text-rose-700 dark:text-rose-400">
                      {printVoucherData.tax_inv_no || "-"}
                    </strong>
                    <span className="ml-2 text-slate-500 text-[10px]">
                      ลงวันที่: {printVoucherData.tax_inv_date_formatted || printVoucherData.process_date_formatted || "-"}
                    </span>
                  </div>
                  {printVoucherData.ref_doc_no && printVoucherData.ref_doc_no !== "-" && (
                    <div className="text-[10px] text-slate-500 mt-1">
                      <span>อ้างอิงใบรับของเดิม: </span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{printVoucherData.ref_doc_no}</span>
                      {printVoucherData.ref_doc_date_formatted && <span className="ml-1.5">ลงวันที่: {printVoucherData.ref_doc_date_formatted}</span>}
                    </div>
                  )}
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
                      <th className="p-1.5">รหัสสินค้า / สี</th>
                      <th className="p-1.5 text-center w-16">จำนวน</th>
                      <th className="p-1.5 text-right w-28">ราคาต่อหน่วย</th>
                      <th className="p-1.5 text-right w-28">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {((printVoucherData.workflow_items && printVoucherData.workflow_items.length > 0)
                      ? printVoucherData.workflow_items
                      : printVoucherData.items && printVoucherData.items.length > 0
                        ? printVoucherData.items
                        : []
                    ).map((it: any, idx: number) => (
                      <tr key={`print-it-${idx}`} className="h-7">
                        <td className="p-1.5 text-center font-mono">{idx + 1}</td>
                        <td className="p-1.5 font-mono font-medium">{it.chassis_no || "-"}</td>
                        <td className="p-1.5 font-mono">{it.engine_no || "-"}</td>
                        <td className="p-1.5">{it.product_code || "-"} {it.color_code ? `(${it.color_code})` : ""}</td>
                        <td className="p-1.5 text-center font-mono">{it.qty1 || 1}</td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(it.unit_cost1 || it.amount || 0)}</td>
                        <td className="p-1.5 text-right font-mono font-bold">{formatCurrency(it.amount || 0)}</td>
                      </tr>
                    ))}
                    {(!printVoucherData.workflow_items || printVoucherData.workflow_items.length === 0) &&
                     (!printVoucherData.items || printVoucherData.items.length === 0) && (
                      <tr className="h-7">
                        <td className="p-1.5 text-center font-mono">1</td>
                        <td className="p-1.5 font-mono font-medium">-</td>
                        <td className="p-1.5 font-mono">-</td>
                        <td className="p-1.5">ปรับปรุงยอดหนี้ตามเอกสาร</td>
                        <td className="p-1.5 text-center font-mono">1</td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(printVoucherData.amount || printVoucherData.total_amount || 0)}</td>
                        <td className="p-1.5 text-right font-mono font-bold">{formatCurrency(printVoucherData.amount || printVoucherData.total_amount || 0)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals Summary */}
              <div className="flex justify-between items-end pt-2 border-t">
                <div className="text-xs space-y-1">
                  <span className="text-slate-500 block text-[11px]">จำนวนเงินตัวอักษร:</span>
                  <strong className="text-blue-700 dark:text-blue-400">
                    ({printVoucherData.total_amount ? thaiBahtText(printVoucherData.total_amount) : "ศูนย์บาทถ้วน"})
                  </strong>
                </div>
                <div className="w-64 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">มูลค่ารวมก่อนภาษี:</span>
                    <span className="font-mono">{formatCurrency(printVoucherData.amount || (printVoucherData.total_amount ? Math.round((printVoucherData.total_amount / 1.07) * 100) / 100 : 0))} บาท</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (7%):</span>
                    <span className="font-mono">{formatCurrency(printVoucherData.vat_amount || (printVoucherData.total_amount ? Math.round((printVoucherData.total_amount - (printVoucherData.total_amount / 1.07)) * 100) / 100 : 0))} บาท</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    <span>ยอดเงินสุทธิ:</span>
                    <span className="font-mono">{formatCurrency(printVoucherData.total_amount || 0)} บาท</span>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-4 pt-6 text-center text-xs">
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  <p className="font-medium text-slate-700 dark:text-slate-300">ผู้จัดทำ</p>
                  <p className="text-[10px] text-slate-400 mt-4">(....................................................)</p>
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  <p className="font-medium text-slate-700 dark:text-slate-300">ผู้ตรวจสอบ</p>
                  <p className="text-[10px] text-slate-400 mt-4">(....................................................)</p>
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  <p className="font-medium text-slate-700 dark:text-slate-300">ผู้มีอำนาจอนุมัติ</p>
                  <p className="text-[10px] text-slate-400 mt-4">(....................................................)</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500">ไม่พบข้อมูลเอกสาร</div>
          )}

          <DialogFooter className="print:hidden border-t pt-2">
            <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
              ปิดหน้าต่าง (F12)
            </Button>
            <Button
              size="sm"
              onClick={() =>
                printTab === "gl"
                  ? printElement("apm150-print-gl", `รายการลงบัญชี_${printVoucherData?.doc_no || ""}`)
                  : printElement("apm150-print-doc", `ใบลดหนี้เพิ่มหนี้_${printVoucherData?.doc_no || ""}`)
              }
              className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์เอกสาร</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: CANCEL NOTE CONFIRMATION (F4 CANCEL)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isListCancelModalOpen} onOpenChange={setIsListCancelModalOpen}>
        <DialogContent className="max-w-md text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>ยืนยันยกเลิกเอกสาร (F4 Cancel Note)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-400">
              คุณต้องการยกเลิกเอกสารเลขที่ <strong className="text-foreground">#{cancelNoteTarget?.doc_no}</strong> ({cancelNoteTarget?.note_type === "C" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"}) ของผู้ขาย <strong className="text-foreground">{cancelNoteTarget?.vendor_name}</strong> ใช่หรือไม่?
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsListCancelModalOpen(false)}>
              ปิด (F12)
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={submitting}
              onClick={handleCancelNote}
            >
              {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร (F4)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: CORRECT DOCUMENT (F5)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCorrectModalOpen} onOpenChange={setIsCorrectModalOpen}>
        <DialogContent className="max-w-sm text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              <span>แก้ไขเอกสารเดิม (F5 Correct Document)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-400">
              ป้อนเลขที่เอกสาร (Document Number) ที่ต้องการดึงข้อมูลเดิมจากระบบขึ้นมาตรวจสอบหรือแก้ไข
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1">
              เลขที่เอกสาร:
            </label>
            <Input
              type="number"
              value={correctDocInput}
              onChange={(e) => setCorrectDocInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && correctDocInput) {
                  handleCorrectDocument(Number(correctDocInput))
                }
              }}
              placeholder="ระบุเลขที่เอกสาร..."
              className="h-8 font-mono text-sm"
              autoFocus
            />
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsCorrectModalOpen(false)}>
              ยกเลิก (F12)
            </Button>
            <Button
              size="sm"
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              onClick={() => {
                if (correctDocInput) handleCorrectDocument(Number(correctDocInput))
              }}
            >
              ดึงข้อมูลเอกสาร (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
