"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  RotateCcw, FileText, Trash2, Calendar, Car, Package,
  CheckCircle2, Layers, FileCheck, ArrowRight,
  Pencil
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
  ref_doc_no: string
  ref_doc_date?: number
  ref_doc_date_formatted?: string
  narrative: string
  item_count?: number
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
  amount: number
  status: string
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
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // Pagination (10 rows per page per Rule 12)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // ─── WIZARD STEP 1: HEADER & VAT SETTINGS (AS/400 SCRN02) ────────────
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formPeriod, setFormPeriod] = useState("10/26")
  const [formProcessDate, setFormProcessDate] = useState("12/10/26")
  const [formDocNo, setFormDocNo] = useState<number>(100001)
  const [isEditMode, setIsEditMode] = useState(false)

  // Doc Type & Action
  const [formDocType, setFormDocType] = useState<"25" | "23">("25") // 25=Credit Note, 23=Debit Note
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
  const [formVendorCode, setFormVendorCode] = useState("30001")
  const [formVendorName, setFormVendorName] = useState("ตรีเพชรอีซูซุเซลส์ บจก.")
  const [formVendorAddress, setFormVendorAddress] = useState("บจก. ตรีเพชรอีซูซุเซลส์ 1088 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร จ.กรุงเทพ")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formWarehouse, setFormWarehouse] = useState("GD1")
  const [formWarehouseName, setFormWarehouseName] = useState("บจก.ยานสยามขนส่ง")

  // Tax Invoice / Adjust Amount
  const [formTaxInvNo, setFormTaxInvNo] = useState("CREDIT/NOTE")
  const [formTaxInvDate, setFormTaxInvDate] = useState("10/10/26")
  const [formTaxInvAmt, setFormTaxInvAmt] = useState<number>(100000)
  const [formVatFlag, setFormVatFlag] = useState<"Y" | "N">("Y")
  const [formVatRate, setFormVatRate] = useState<number>(7)
  const [formVatAmount, setFormVatAmount] = useState<number>(7000)
  const [formTotalAdjustAmount, setFormTotalAdjustAmount] = useState<number>(107000)
  const [formNarrative, setFormNarrative] = useState("")

  // ─── WIZARD STEP 2: ITEMS / RETURNED VEHICLES (AS/400 SCRN04) ────────
  const [items, setItems] = useState<WorkflowItem[]>([
    {
      seq_no: 1,
      product_code: "UUG60",
      product_name: "ISUZU D-MAX 4x4",
      chassis_no: "MP1TFR40GTT000108",
      engine_no: "SMM130071-4731",
      color_code: "DWB",
      qty1: 1,
      qty2: 0,
      unit_cost1: 1541121.49,
      unit_cost2: 0,
      amount: 1541121.49,
      status: "A"
    }
  ])

  // Current item input draft in Step 2
  const [draftProdCode, setDraftProdCode] = useState("")
  const [draftChassisNo, setDraftChassisNo] = useState("")
  const [draftEngineNo, setDraftEngineNo] = useState("")
  const [draftColorCode, setDraftColorCode] = useState("")
  const [draftQty1, setDraftQty1] = useState<number>(1)
  const [draftQty2, setDraftQty2] = useState<number>(0)
  const [draftUnitCost1, setDraftUnitCost1] = useState<number>(0)
  const [draftUnitCost2, setDraftUnitCost2] = useState<number>(0)
  const [draftAmount, setDraftAmount] = useState<number>(0)

  // ─── WIZARD STEP 3: VOUCHERS SETTLEMENT (AS/400 SCRDA2 / SCRN08) ─────
  const [vouchers, setVouchers] = useState<VoucherItem[]>([])
  const [vouchersLoading, setVouchersLoading] = useState(false)
  const [referRcNo, setReferRcNo] = useState<number>(1)
  const [adjustInputAmt, setAdjustInputAmt] = useState<number>(0)
  const [balanceLeft, setBalanceLeft] = useState<number>(1649000)
  const [runningNo, setRunningNo] = useState<number>(1)
  const [branchDeptPayment, setBranchDeptPayment] = useState<string>("00 / 01")

  // Modals
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false)
  const [vendorList, setVendorList] = useState<VendorLookupItem[]>([])
  const [vendorSearchQuery, setVendorSearchQuery] = useState("")

  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false)
  const [vehicleList, setVehicleList] = useState<ReceivedVehicle[]>([])
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState("")
  const [vehicleLoading, setVehicleLoading] = useState(false)

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [printVoucherData, setPrintVoucherData] = useState<any | null>(null)
  const [printLoading, setPrintLoading] = useState(false)

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [cancelNoteTarget, setCancelNoteTarget] = useState<DebitCreditNoteItem | null>(null)
  const [isListCancelModalOpen, setIsListCancelModalOpen] = useState(false)

  const [isCorrectModalOpen, setIsCorrectModalOpen] = useState(false)
  const [correctDocInput, setCorrectDocInput] = useState("")

  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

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
      if (filterStatus !== "ALL") params.append("status", filterStatus)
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
  const paginatedNotes = useMemo(() => {
    const start = (page - 1) * pageSize
    return notes.slice(start, start + pageSize)
  }, [notes, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(notes.length / pageSize))

  // ─── STEP 1 HANDLERS ────────────────────────────────────────────────
  // Auto-calculate VAT
  useEffect(() => {
    if (formVatFlag === "Y") {
      const vAmt = Math.round(formTaxInvAmt * (formVatRate / 100) * 100) / 100
      setFormVatAmount(vAmt)
      setFormTotalAdjustAmount(formTaxInvAmt + vAmt)
    } else {
      setFormVatAmount(0)
      setFormTotalAdjustAmount(formTaxInvAmt)
    }
  }, [formTaxInvAmt, formVatFlag, formVatRate])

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
    setFormPeriod(periodStr)
    setFormProcessDate(todayStr)
    setFormDocType("25") // Credit Note
    setFormActionType("3") // Goods Return
    setFormVendorCode("30001")
    setFormVendorName("ตรีเพชรอีซูซุเซลส์ บจก.")
    setFormVendorAddress("บจก. ตรีเพชรอีซูซุเซลส์ 1088 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร จ.กรุงเทพ")
    setFormProductType("CAR")
    setFormDeptCode("01")
    setFormWarehouse("GD1")
    setFormWarehouseName("บจก.ยานสยามขนส่ง")
    setFormTaxInvNo("CREDIT/NOTE")
    setFormTaxInvDate(todayStr)
    setFormTaxInvAmt(1541121.49)
    setFormVatFlag("Y")
    setFormVatRate(7)
    setFormVatAmount(107878.51)
    setFormTotalAdjustAmount(1649000)
    setBalanceLeft(1649000)

    // Default sample item from Image 4
    setItems([
      {
        seq_no: 1,
        product_code: "UUG60",
        product_name: "ISUZU D-MAX 4x4",
        chassis_no: "MP1TFR40GTT000108",
        engine_no: "SMM130071-4731",
        color_code: "DWB",
        qty1: 1,
        qty2: 0,
        unit_cost1: 1541121.49,
        unit_cost2: 0,
        amount: 1541121.49,
        status: "A"
      }
    ])

    setWizardStep(1)
    setViewMode("wizard")
  }

  // Search Vendors (F2)
  const handleOpenVendorModal = async () => {
    setIsVendorModalOpen(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/vendors?limit=100`)
      if (res.ok) {
        const data = await res.json()
        setVendorList(data || [])
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleSelectVendor = (v: VendorLookupItem) => {
    setFormVendorCode(v.vendor_code)
    setFormVendorName(v.vendor_name_th)
    const addr = [v.vendor_name_en, v.address1, v.address2].filter(Boolean).join(" ")
    setFormVendorAddress(addr || `บจก. ${v.vendor_name_th}`)
    setIsVendorModalOpen(false)
  }

  // Move Step 1 -> Step 2 (Voucher Allocation & Settlement)
  const handleProceedToStep2 = async () => {
    if (!formVendorCode.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสผู้จำหน่าย" })
      return
    }
    if (items.length === 0 && formActionType === "3") {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรายการรถหรือสินค้าที่ต้องการส่งคืนอย่างน้อย 1 รายการ" })
      return
    }

    setWizardStep(2)
    setVouchersLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/vendor-vouchers?vendor_code=${formVendorCode}&company_code=${formCompany}`)
      if (res.ok) {
        const data = await res.json()
        const fetched: VoucherItem[] = (data.vouchers || []).map((v: any) => ({
          ...v,
          allocated_amt: 0
        }))
        setVouchers(fetched)

        // Set initial balance left & default refer
        const totalToAdjust = formTotalAdjustAmount > 0 ? formTotalAdjustAmount : 1649000
        setBalanceLeft(totalToAdjust)
        if (fetched.length > 0) {
          setReferRcNo(fetched[0].rc_no)
          setAdjustInputAmt(Math.min(totalToAdjust, fetched[0].balance))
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
    setDraftChassisNo(v.chassis_no)
    setDraftEngineNo(v.engine_no || "")
    setDraftProdCode(v.product_code)
    setDraftColorCode(v.color_code || "")
    setDraftQty1(1)
    setDraftQty2(0)
    setDraftUnitCost1(v.unit_cost1 || 0)
    setDraftUnitCost2(v.unit_cost2 || 0)
    setDraftAmount(v.unit_cost1 || 0)
    setIsVehicleModalOpen(false)
  }

  // Add Item to Step 2 Table
  const handleAddItem = () => {
    if (!draftProdCode.trim() && !draftChassisNo.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสสินค้าหรือเลขคัสซี/ตัวถัง" })
      return
    }

    const calculatedAmt = (draftQty1 * draftUnitCost1) + (draftQty2 * draftUnitCost2)
    const newItem: WorkflowItem = {
      seq_no: items.length + 1,
      product_code: draftProdCode || "AUTO",
      product_name: "รถยนต์ / อุปกรณ์",
      chassis_no: draftChassisNo,
      engine_no: draftEngineNo,
      color_code: draftColorCode,
      qty1: Number(draftQty1) || 1,
      qty2: Number(draftQty2) || 0,
      unit_cost1: Number(draftUnitCost1) || 0,
      unit_cost2: Number(draftUnitCost2) || 0,
      amount: calculatedAmt || Number(draftAmount) || 0,
      status: "A"
    }

    const newItems = [...items, newItem]
    setItems(newItems)

    // Recalculate Totals
    const sumAmt = newItems.reduce((acc, it) => acc + it.amount, 0)
    setFormTaxInvAmt(sumAmt)
    const vAmt = formVatFlag === "Y" ? Math.round(sumAmt * (formVatRate / 100) * 100) / 100 : 0
    setFormVatAmount(vAmt)
    const tot = sumAmt + vAmt
    setFormTotalAdjustAmount(tot)
    setBalanceLeft(tot)

    // Clear Draft
    setDraftProdCode("")
    setDraftChassisNo("")
    setDraftEngineNo("")
    setDraftColorCode("")
    setDraftQty1(1)
    setDraftQty2(0)
    setDraftUnitCost1(0)
    setDraftUnitCost2(0)
    setDraftAmount(0)
  }

  const handleDeleteItem = (index: number) => {
    const newItems = items.filter((_, idx) => idx !== index).map((item, idx) => ({ ...item, seq_no: idx + 1 }))
    setItems(newItems)
    const sumAmt = newItems.reduce((acc, it) => acc + it.amount, 0)
    setFormTaxInvAmt(sumAmt)
    const vAmt = formVatFlag === "Y" ? Math.round(sumAmt * (formVatRate / 100) * 100) / 100 : 0
    setFormVatAmount(vAmt)
    const tot = sumAmt + vAmt
    setFormTotalAdjustAmount(tot)
    setBalanceLeft(tot)
  }

  // ─── STEP 2 HANDLERS: VOUCHER ALLOCATION & SETTLEMENT ────────────────
  // Enter: Allocate to selected voucher (SCRN08 Edit Inputs)
  const handleAllocateVoucher = () => {
    const targetIdx = vouchers.findIndex(v => v.rc_no === referRcNo)
    if (targetIdx === -1) {
      setFeedbackMsg({ type: "error", text: "ไม่พบลำดับใบรับของที่ระบุ (Refer Record Number)" })
      return
    }

    const v = vouchers[targetIdx]
    const amtToApply = Number(adjustInputAmt)

    if (amtToApply <= 0) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุจำนวนเงินที่ต้องการตัดยอดมากกว่า 0" })
      return
    }

    if (amtToApply > balanceLeft) {
      setFeedbackMsg({ type: "error", text: `ยอดเงินตัดเกินยอดคงเหลือที่ต้องตัด (คงเหลือ ${formatCurrency(balanceLeft)} บาท)` })
      return
    }

    const updated = [...vouchers]
    updated[targetIdx] = {
      ...v,
      allocated_amt: (v.allocated_amt || 0) + amtToApply,
      balance: Math.max(0, v.balance - amtToApply)
    }
    setVouchers(updated)

    const newLeft = Math.max(0, balanceLeft - amtToApply)
    setBalanceLeft(newLeft)
    setRunningNo(r => r + 1)

    // Suggest next voucher if there's balance left
    const nextIdx = (targetIdx + 1) < updated.length ? targetIdx + 1 : 0
    setReferRcNo(updated[nextIdx].rc_no)
    setAdjustInputAmt(Math.min(newLeft, updated[nextIdx].balance))
    setFeedbackMsg({ type: "success", text: `ตัดยอดใบรับของ #${v.voucher_no} จำนวน ${formatCurrency(amtToApply)} บาท เรียบร้อยแล้ว` })
  }

  // F1: Process Amt.Bal With Advance (Auto-allocate sequentially)
  const handleAutoAllocateWithAdvance = () => {
    let remaining = balanceLeft
    if (remaining <= 0) {
      setFeedbackMsg({ type: "error", text: "ตัดยอดครบจำนวนแล้ว ไม่มีเงินคงค้างที่ต้องจัดสรร" })
      return
    }

    const updated = [...vouchers]
    for (let i = 0; i < updated.length; i++) {
      if (remaining <= 0) break
      const canAlloc = Math.min(remaining, updated[i].balance)
      if (canAlloc > 0) {
        updated[i] = {
          ...updated[i],
          allocated_amt: (updated[i].allocated_amt || 0) + canAlloc,
          balance: updated[i].balance - canAlloc
        }
        remaining -= canAlloc
      }
    }

    setVouchers(updated)
    setBalanceLeft(remaining)
    setFeedbackMsg({
      type: "success",
      text: remaining > 0
        ? `จัดสรรตัดยอดอัตโนมัติเรียบร้อย มียอดส่วนเกิน ${formatCurrency(remaining)} บาท เป็นยอดจ่ายล่วงหน้า (Advance)`
        : "จัดสรรตัดยอดใบลดหนี้ออกจากใบรับของอัตโนมัติครบ 100% เรียบร้อยแล้ว"
    })
  }

  // F4: Cancel Adj. Balance Left (Reset allocations)
  const handleResetAllocations = () => {
    const reset = vouchers.map(v => ({
      ...v,
      balance: v.balance + (v.allocated_amt || 0),
      allocated_amt: 0
    }))
    setVouchers(reset)
    setBalanceLeft(formTotalAdjustAmount)
    if (reset.length > 0) {
      setReferRcNo(reset[0].rc_no)
      setAdjustInputAmt(Math.min(formTotalAdjustAmount, reset[0].balance))
    }
    setFeedbackMsg({ type: "success", text: "ยกเลิกการตัดยอดทั้งหมดแล้ว สามารถเริ่มจัดสรรใหม่ได้" })
  }

  // F10 / Final Save: Save to PostgreSQL
  const handleSaveCompleteWorkflow = async () => {
    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const activeAllocations = vouchers.filter(v => v.allocated_amt > 0)

      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        period_for_gl: formPeriod,
        process_date: formProcessDate,
        doc_no: formDocNo,
        doc_type: formDocType,
        action_type: formActionType,
        doc_code: computedDocCode,
        vendor_code: formVendorCode,
        vendor_name: formVendorName,
        department_code: formDeptCode,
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
        }))
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/workflow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (res.ok && json.success) {
        setFeedbackMsg({ type: "success", text: json.message })
        fetchNotes()
        setTimeout(() => {
          setViewMode("list")
        }, 1200)
      } else {
        setFeedbackMsg({ type: "error", text: json.detail || "เกิดข้อผิดพลาดในการบันทึกเอกสาร" })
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
      "ชื่อผู้จำหน่าย / เจ้าหนี้", "แผนก", "เลขที่ใบกำกับ/ใบรับเดิม",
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
      r.ref_doc_no,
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
          setFormTaxInvNo(n.tax_inv_no || n.items?.[0]?.ref_doc_no || "")
          setFormTaxInvDate(n.tax_inv_date_formatted || n.items?.[0]?.ref_doc_date_formatted || "12/10/26")
          setFormTaxInvAmt(n.total_amount || 0)
          setFormVatFlag("Y")
          setFormVatRate(7)
          const vAmt = Math.round((n.total_amount || 0) * 0.07 * 100) / 100
          setFormVatAmount(vAmt)
          const tot = (n.total_amount || 0) + vAmt
          setFormTotalAdjustAmount(tot)
          setBalanceLeft(tot)
          setFormNarrative(n.narrative || n.items?.[0]?.narrative || "")
          setFormDocNo(n.doc_no)
          setFormProcessDate(n.process_date_formatted || "12/10/26")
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

          setViewMode("wizard")
          setWizardStep(1)
          setIsCorrectModalOpen(false)
          setFeedbackMsg({ type: "success", text: `โหลดข้อมูลเอกสาร #${docNoToLoad} เพื่อแก้ไขเรียบร้อยแล้ว (F5 Correct Document)` })
          return
        }
      }
      alert(`ไม่พบเอกสาร #${docNoToLoad} ในระบบ`)
    } catch (err) {
      console.error("Error loading document for correction:", err)
      alert(`เกิดข้อผิดพลาดในการดึงข้อมูลเอกสาร #${docNoToLoad}`)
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
        alert(errJson.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
    } catch (err) {
      console.error("Error cancelling note:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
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
      } else if (e.key === "Enter" && viewMode === "list") {
        const targetDoc = selectedNoteItem ? selectedNoteItem.doc_no : (selectedDocNo || (notes.length > 0 ? notes[0].doc_no : null))
        const targetCode = selectedNoteItem ? selectedNoteItem.doc_code : (notes.length > 0 ? notes[0].doc_code : undefined)
        if (targetDoc) handleOpenPrintPreview(targetDoc, targetCode)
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
      } else if (e.key === "F10") {
        e.preventDefault()
        if (viewMode === "wizard") {
          if (wizardStep === 1) handleProceedToStep2()
          else if (wizardStep === 2) handleSaveCompleteWorkflow()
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
    <div className={`flex flex-col ${viewMode === "list" ? "h-full overflow-hidden" : "min-h-full"} bg-slate-50 dark:bg-slate-950 font-sans`}>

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
                  <option value="171">171 — ลดหนี้จ่ายใบส่งสินค้า</option>
                  <option value="176">176 — ลดหนี้ค่าใช้จ่ายอื่น/เช่า</option>
                  <option value="251">251 — ลดหนี้ปรับราคา/ทุน</option>
                  <option value="253">253 — ลดหนี้ส่งคืนสินค้า</option>
                  <option value="254">254 — ลดหนี้ยกเลิกใบรับ</option>
                  <option value="231">231 — เพิ่มหนี้ปรับราคา/ทุน</option>
                  <option value="233">233 — เพิ่มหนี้ส่งคืนสินค้า</option>
                  <option value="234">234 — เพิ่มหนี้ยกเลิกใบรับ</option>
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
                  <TableHead className="w-24 font-bold font-mono">เลขที่ใบกำกับ/ใบรับ</TableHead>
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
                    return (
                      <TableRow
                        key={`rt1-${item.doc_code}-${item.doc_no}-${item.seq_no}`}
                        onClick={() => {
                          setSelectedDocNo(item.doc_no)
                          setSelectedNoteItem(item)
                        }}
                        onDoubleClick={() => handleCorrectDocument(item.doc_no)}
                        title="ดับเบิลคลิกเพื่อแก้ไขเอกสาร (F5 Correct Document)"
                        className={`h-8 cursor-pointer transition-colors border-b border-border/50 ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        <TableCell className="text-center text-muted-foreground font-mono py-1">
                          {isSelected ? <span className="text-blue-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                        </TableCell>
                        <TableCell className="text-center py-1 whitespace-nowrap">
                          {(() => {
                            const isCar = item.department_code === "01" || ["253", "233"].includes(item.doc_code || "")
                            const isCredit = item.note_type === "C"
                            return (
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-semibold px-2 py-0.5 whitespace-nowrap inline-flex items-center gap-1 ${
                                  isCredit
                                    ? "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300"
                                    : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                                }`}
                              >
                                {isCredit
                                  ? (isCar ? "ลดหนี้ (รถยนต์)" : "ลดหนี้ (ทั่วไป)")
                                  : (isCar ? "เพิ่มหนี้ (รถยนต์)" : "เพิ่มหนี้ (ทั่วไป)")}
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
                        <TableCell className="font-mono text-foreground py-1 truncate max-w-[120px]">
                          {item.ref_doc_no || "-"}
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
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="พิมพ์ซ้ำ (Reprint / F8)"
                              onClick={() => handleOpenPrintPreview(item.doc_no, item.doc_code)}
                              className="h-6 px-2 text-[11px] text-blue-600 border-blue-200 hover:bg-blue-50 flex items-center gap-1 font-medium"
                            >
                              <Printer className="w-3 h-3" />
                              <span>พิมพ์ซ้ำ</span>
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="ขอยกเลิก (F4)"
                              disabled={item.status === "I"}
                              onClick={() => {
                                setCancelNoteTarget(item)
                                setIsListCancelModalOpen(true)
                              }}
                              className={`h-6 px-2 text-[11px] flex items-center gap-1 font-medium ${
                                item.status === "I"
                                  ? "text-slate-400 border-slate-200 cursor-not-allowed bg-slate-50"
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

            <div className="flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    const targetDoc = selectedNoteItem ? selectedNoteItem.doc_no : (selectedDocNo || (notes.length > 0 ? notes[0].doc_no : null))
                    const targetCode = selectedNoteItem ? selectedNoteItem.doc_code : (notes.length > 0 ? notes[0].doc_code : undefined)
                    if (targetDoc) handleOpenPrintPreview(targetDoc, targetCode)
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold h-7 text-[11px] px-3 shadow-xs shrink-0"
                >
                  <Eye className="mr-1 h-3.5 w-3.5" /> ดูรายละเอียด (Enter)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const targetDoc = selectedNoteItem ? selectedNoteItem.doc_no : (selectedDocNo || (notes.length > 0 ? notes[0].doc_no : null))
                    const targetCode = selectedNoteItem ? selectedNoteItem.doc_code : (notes.length > 0 ? notes[0].doc_code : undefined)
                    if (targetDoc) handleOpenPrintPreview(targetDoc, targetCode)
                  }}
                  className="h-7 text-[11px] px-2.5 text-blue-700 dark:text-blue-400 border-blue-200 hover:bg-blue-50 font-medium shrink-0"
                >
                  <Printer className="mr-1 h-3.5 w-3.5" /> พิมพ์ซ้ำ (Reprint)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const target = selectedNoteItem || (selectedDocNo ? notes.find(n => n.doc_no === selectedDocNo) : notes[0])
                    if (target) {
                      handleCorrectDocument(target.doc_no)
                    } else {
                      setIsCorrectModalOpen(true)
                    }
                  }}
                  className="h-7 text-[11px] px-2.5 text-amber-700 dark:text-amber-400 border-amber-300 hover:bg-amber-50 font-medium shrink-0"
                >
                  <Pencil className="mr-1 h-3.5 w-3.5" /> แก้ไข (F5)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const target = selectedNoteItem || (selectedDocNo ? notes.find(n => n.doc_no === selectedDocNo) : notes[0])
                    if (target) {
                      setCancelNoteTarget(target)
                      setIsListCancelModalOpen(true)
                    }
                  }}
                  className="h-7 text-[11px] px-2.5 text-rose-700 dark:text-rose-400 border-rose-200 hover:bg-rose-50 font-medium shrink-0"
                >
                  <XCircle className="mr-1 h-3.5 w-3.5" /> ขอยกเลิก (F4)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleOpenCreateWizard}
                  className="h-7 text-[11px] px-3 font-semibold text-foreground border-border hover:bg-muted shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> เพิ่มรายการ (F1)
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
        <div className="flex flex-col min-h-full max-w-[1600px] w-full mx-auto space-y-3 p-2 pb-6">
          
            {/* Top Title & Step Progress Bar */}
            <div className="bg-card border border-border rounded-lg px-3 py-2 shadow-xs flex flex-col md:flex-row items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground text-xs md:text-sm">
                      ใบลดหนี้ / ใบเพิ่มหนี้จากการรับสินค้า (APM150 — Debit / Credit Notes)
                    </span>
                    <Badge className="bg-blue-600 hover:bg-blue-700 text-white font-mono text-[10px] h-5 px-1.5">
                      {computedDocCode}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {docCodeLabel} · บันทึกใบลดหนี้/ใบเพิ่มหนี้ตามขั้นตอน AS/400
                  </div>
                </div>
              </div>

              {/* Step Wizard Progress Pills & Action Button */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs">
                  <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition-all text-[11px] ${
                    wizardStep === 1
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  }`}>
                    <span>1. ข้อมูลหัวเอกสารและรายการสินค้า</span>
                    {wizardStep > 1 && <Check className="w-3 h-3" />}
                  </div>

                  <span className="text-muted-foreground text-[10px]">→</span>

                  <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition-all text-[11px] ${
                    wizardStep === 2
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-muted text-muted-foreground"
                  }`}>
                    <span>2. ตัดยอดใบรับของ/ใบกำกับ</span>
                  </div>
                </div>

                {wizardStep === 1 ? (
                  <Button
                    size="sm"
                    onClick={handleProceedToStep2}
                    className="h-7 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-xs"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>บันทึก / ตัดยอดใบรับของ (Enter / F10)</span>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={submitting}
                    onClick={handleSaveCompleteWorkflow}
                    className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-xs"
                  >
                    {submitting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <FileCheck className="h-3.5 w-3.5" />}
                    <span>บันทึกข้อมูลสมบูรณ์ (F10)</span>
                  </Button>
                )}
              </div>
            </div>

            {feedbackMsg && (
              <div className={`p-2.5 px-3 rounded-md text-xs flex items-center gap-2 ${
                feedbackMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
              }`}>
                {feedbackMsg.type === "success" ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                <span>{feedbackMsg.text}</span>
              </div>
            )}


            {/* ═════════════════════════════════════════════════════════════
                STEP 1: หัวเอกสารและเงื่อนไข (AS/400 SCRN02 / SCRN03 — Image 3)
            ═════════════════════════════════════════════════════════════ */}
            {wizardStep === 1 && (
              <div className="space-y-2.5">
                
                {/* Header Context Banner */}
                <div className="bg-slate-900 text-white rounded p-2.5 px-3 shadow-xs border border-slate-800">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                    <div>
                      <span className="text-slate-400 block text-[10px]">บริษัท</span>
                      <strong className="text-emerald-400 text-xs">99 — บ.ระยองอีซูซุเซลส์ จก.</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">สาขา</span>
                      <strong className="text-emerald-400 text-xs">00 — สำนักงานใหญ่</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">งวดบัญชี</span>
                      <strong className="text-yellow-400 text-xs">{formPeriod} (MM/YY)</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">วันที่ทำรายการ</span>
                      <strong className="text-yellow-400 text-xs">{formProcessDate}</strong>
                    </div>
                  </div>
                </div>

                {/* Main Inputs Card (Matches SCRN02 from AS/400 Image 3) */}
                <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-3 text-xs">
                  
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 text-xs md:text-sm">
                      <FileText className="h-4 w-4 text-rose-600" />
                      <span>{isEditMode ? `แก้ไขใบลดหนี้ / ใบเพิ่มหนี้ #${formDocNo} (F5 Correct Document)` : "ข้อมูลหัวเอกสารใบลดหนี้ / ใบเพิ่มหนี้"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-mono text-xs">เลขที่เอกสาร:</span>
                      <strong className={cn(
                        "font-mono text-sm",
                        isEditMode ? "text-red-700 dark:text-red-400 font-bold" : "text-blue-600 dark:text-blue-400"
                      )}>
                        #{formDocNo}
                      </strong>
                      {isEditMode && (
                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 text-[10px] font-bold">
                          โหมดแก้ไขเอกสาร (F5)
                        </Badge>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsCorrectModalOpen(true)}
                        className="h-6 px-2 text-[10px] text-amber-700 border-amber-300 hover:bg-amber-50"
                        title="ดึงเอกสารอื่นเพื่อแก้ไข (F5 Correct Document)"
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
                        title="พิมพ์ซ้ำ (F8 Reprint)"
                      >
                        <Printer className="w-3 h-3 mr-1" />
                        พิมพ์ซ้ำ (F8)
                      </Button>
                    </div>
                  </div>

                  {/* Row 1: Document Type, Product Type & Action (AS/400 Prompt Options) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded border border-slate-200 dark:border-slate-800">
                    
                    {/* 1. Document Type (lg:col-span-4) */}
                    <div className="lg:col-span-4">
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1 text-[11px]">
                        ประเภทเอกสาร:
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFormDocType("25")}
                          className={`h-7 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                            formDocType === "25"
                              ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          <span>25 — ใบลดหนี้</span>
                          {formDocType === "25" && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => setFormDocType("23")}
                          className={`h-7 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                            formDocType === "23"
                              ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          <span>23 — ใบเพิ่มหนี้</span>
                          {formDocType === "23" && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* 2. Product Type (Car vs Other - AS/400 SCRR01 Product To Process) (lg:col-span-3) */}
                    <div className="lg:col-span-3">
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1 text-[11px]">
                        ประเภทสินค้า (Product Type):
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFormProductType("CAR")
                            setFormDeptCode("01")
                          }}
                          className={`h-7 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                            formProductType === "CAR"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          <Car className="w-3.5 h-3.5" />
                          <span>รถยนต์</span>
                          {formProductType === "CAR" && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFormProductType("OTHER")
                            setFormDeptCode("02")
                          }}
                          className={`h-7 px-2 rounded text-xs font-semibold flex items-center justify-center gap-1 border transition-all ${
                            formProductType === "OTHER"
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>ทั่วไป</span>
                          {formProductType === "OTHER" && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* 3. Action Selection (1-Adj.Cost, 3-Goods Ret, 4-Cancel RV) (lg:col-span-5) */}
                    <div className="lg:col-span-5">
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1 text-[11px]">
                        ลักษณะการทำรายการ:
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => setFormActionType("1")}
                          className={`h-7 px-1.5 rounded text-[11px] font-semibold flex items-center justify-center text-center border transition-all ${
                            formActionType === "1"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          1 — ปรับราคา
                        </button>

                        <button
                          type="button"
                          onClick={() => setFormActionType("3")}
                          className={`h-7 px-1.5 rounded text-[11px] font-semibold flex items-center justify-center text-center border transition-all ${
                            formActionType === "3"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          3 — ส่งคืนของ/รถ
                        </button>

                        <button
                          type="button"
                          onClick={() => setFormActionType("4")}
                          className={`h-7 px-1.5 rounded text-[11px] font-semibold flex items-center justify-center text-center border transition-all ${
                            formActionType === "4"
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          4 — ยกเลิกใบรับ
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Vendor, Department, Warehouse */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    
                    {/* Vendor Code with F2 Lookup Modal */}
                    <div className="md:col-span-5">
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-slate-600 dark:text-slate-400 font-medium text-[11px]">
                          ผู้จำหน่าย / เจ้าหนี้:
                        </label>
                        <button
                          type="button"
                          onClick={handleOpenVendorModal}
                          className="text-blue-600 hover:text-blue-700 font-medium text-[11px] flex items-center gap-1"
                        >
                          <Search className="w-3 h-3" />
                          <span>ค้นหาผู้ขาย (F2)</span>
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={formVendorCode}
                          onChange={(e) => setFormVendorCode(e.target.value)}
                          className="h-7 w-24 text-xs font-mono font-bold"
                          maxLength={5}
                        />
                        <Input
                          disabled
                          value={formVendorName}
                          className="h-7 text-xs flex-1 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
                        />
                      </div>
                    </div>

                    {/* Department */}
                    <div className="md:col-span-4">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block mb-0.5 text-[11px]">
                        แผนก:
                      </label>
                      <select
                        value={formDeptCode}
                        onChange={(e) => {
                          const val = e.target.value
                          setFormDeptCode(val)
                          setFormProductType(val === "01" ? "CAR" : "OTHER")
                        }}
                        className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs"
                      >
                        <option value="01">01 — แผนกรถยนต์</option>
                        <option value="02">02 — แผนกอะไหล่</option>
                        <option value="03">03 — แผนกบริการ</option>
                        <option value="10">10 — แผนกขาย</option>
                      </select>
                    </div>

                    {/* Warehouse */}
                    <div className="md:col-span-3">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block mb-0.5 text-[11px]">
                        คลังสินค้า:
                      </label>
                      <select
                        value={formWarehouse}
                        onChange={(e) => {
                          setFormWarehouse(e.target.value)
                          setFormWarehouseName(e.target.value === "GD1" ? "บจก.ยานสยามขนส่ง" : "คลังสินค้าหลัก")
                        }}
                        className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs"
                      >
                        <option value="GD1">GD1 — บจก.ยานสยามขนส่ง</option>
                        <option value="C01">C01 — คลังรถใหม่</option>
                        <option value="001">001 — คลังสินค้าหลัก</option>
                      </select>
                    </div>
                  </div>

                  {/* Vendor Address Box (Matches bottom text of Image 3) */}
                  <div className="p-2 px-2.5 bg-slate-50 dark:bg-slate-800/60 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                    <span className="font-bold text-slate-800 dark:text-slate-200">ที่อยู่ผู้จำหน่าย: </span>
                    {formVendorAddress}
                  </div>

                  {/* Row 3: Tax Invoice Details & VAT */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t">
                    <div>
                      <label className="text-slate-600 dark:text-slate-400 font-medium block mb-0.5 text-[11px]">
                        เลขที่ใบกำกับภาษี:
                      </label>
                      <Input
                        value={formTaxInvNo}
                        onChange={(e) => setFormTaxInvNo(e.target.value)}
                        className="h-7 text-xs font-mono uppercase"
                        maxLength={15}
                      />
                    </div>

                    <div>
                      <label className="text-slate-600 dark:text-slate-400 font-medium block mb-0.5 text-[11px]">
                        วันที่ใบกำกับภาษี:
                      </label>
                      <AS400DatePicker
                        value={formTaxInvDate}
                        onChange={setFormTaxInvDate}
                      />
                    </div>

                    <div>
                      <label className="text-slate-600 dark:text-slate-400 font-medium block mb-0.5 text-[11px]">
                        ยอดเงินก่อนภาษี:
                      </label>
                      <Input
                        type="number"
                        value={formTaxInvAmt || 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setFormTaxInvAmt(Number(e.target.value))}
                        className="h-7 text-xs font-mono text-right"
                      />
                    </div>

                    <div>
                      <label className="text-slate-600 dark:text-slate-400 font-medium block mb-0.5 text-[11px]">
                        การคิดภาษี:
                      </label>
                      <select
                        value={formVatFlag}
                        onChange={(e) => setFormVatFlag(e.target.value as "Y" | "N")}
                        className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="Y">Y — มีภาษีมูลค่าเพิ่ม (7%)</option>
                        <option value="N">N — ไม่มีภาษีมูลค่าเพิ่ม (0%)</option>
                      </select>
                    </div>
                  </div>

                  {/* Row 4: VAT % and Grand Total Banner */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-2 px-3 bg-blue-50/60 dark:bg-blue-950/30 rounded border border-blue-200 dark:border-blue-900/40 text-xs font-mono">
                    <div>
                      <span className="text-slate-500 mr-1.5">อัตราภาษี:</span>
                      <strong className="text-slate-800 dark:text-slate-200">{formVatRate}%</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 mr-1.5">ภาษีมูลค่าเพิ่ม (7%):</span>
                      <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(formVatAmount)} บาท</strong>
                    </div>
                    <div className="text-sm font-bold text-blue-700 dark:text-blue-300 md:text-right">
                      <span className="mr-1.5">ยอดรวมสุทธิ:</span>
                      <span>{formatCurrency(formTotalAdjustAmount)} บาท</span>
                    </div>
                  </div>
                </div>

                {/* 2. รายการสินค้า / รถยนต์ที่ส่งคืน (Matches AS/400 SCRN04 & APM140 Layout) */}
                <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5 text-xs">
                  
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 text-xs md:text-sm">
                      <Car className="h-4 w-4 text-blue-600" />
                      <span>2. รายการสินค้า / รถยนต์ที่ส่งคืน (Items in Credit/Debit Note)</span>
                      <Badge variant="outline" className="text-[11px] font-mono font-medium">
                        {items.length} รายการ
                      </Badge>
                    </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleOpenVehicleModal}
                    className="h-7 text-xs bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900 gap-1.5"
                  >
                    <Car className="w-3.5 h-3.5" />
                    <span>เลือกรถจากประวัติการรับเข้า (F2 ค้นหารถยนต์)</span>
                  </Button>
                </div>

                {/* Draft Line Inputs (ERP Compact Form Standard h-7 / 28px) */}
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="grid grid-cols-2 md:grid-cols-12 gap-2 text-xs">
                    <div className="md:col-span-3">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block text-[11px] mb-0.5">
                        เลขคัสซี / ตัวถัง
                      </label>
                      <Input
                        value={draftChassisNo}
                        onChange={(e) => setDraftChassisNo(e.target.value)}
                        className="h-7 text-xs font-mono uppercase bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block text-[11px] mb-0.5">
                        เลขเครื่องยนต์
                      </label>
                      <Input
                        value={draftEngineNo}
                        onChange={(e) => setDraftEngineNo(e.target.value)}
                        className="h-7 text-xs font-mono uppercase bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block text-[11px] mb-0.5">
                        รหัสสินค้า
                      </label>
                      <Input
                        value={draftProdCode}
                        onChange={(e) => setDraftProdCode(e.target.value)}
                        className="h-7 text-xs font-mono uppercase bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div className="md:col-span-1">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block text-[11px] mb-0.5">
                        สี
                      </label>
                      <Input
                        value={draftColorCode}
                        onChange={(e) => setDraftColorCode(e.target.value)}
                        className="h-7 text-xs font-mono uppercase bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div className="md:col-span-1">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block text-[11px] mb-0.5">
                        จำนวน
                      </label>
                      <Input
                        type="number"
                        value={draftQty1}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setDraftQty1(Number(e.target.value))}
                        className="h-7 text-xs font-mono text-center bg-white dark:bg-slate-900"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-slate-600 dark:text-slate-400 font-medium block text-[11px] mb-0.5">
                        ราคาทุน
                      </label>
                      <Input
                        type="number"
                        value={draftUnitCost1}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setDraftUnitCost1(Number(e.target.value))}
                        className="h-7 text-xs font-mono text-right bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                    <Button
                      size="sm"
                      onClick={handleAddItem}
                      className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-3 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      <span>+ เพิ่มรายการนี้ (Enter)</span>
                    </Button>
                  </div>
                </div>

                {/* Subfile 01: Table of Returned Items (Matches Image 4) */}
                <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[220px] overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 font-mono sticky top-0 z-10">
                      <TableRow className="h-7 text-[11px]">
                        <TableHead className="w-12 text-center">Rc No</TableHead>
                        <TableHead className="w-12 text-center">Sq No</TableHead>
                        <TableHead className="w-32 font-bold">Prod.Code</TableHead>
                        <TableHead className="w-20 text-center font-bold">จำนวน #1</TableHead>
                        <TableHead className="w-20 text-center font-bold">จำนวน #2</TableHead>
                        <TableHead className="w-32 text-right font-bold">ราคาทุน #1</TableHead>
                        <TableHead className="w-24 text-right font-bold">ราคาทุน #2</TableHead>
                        <TableHead className="w-32 text-right font-bold text-blue-600 dark:text-blue-400">Amount</TableHead>
                        <TableHead className="w-12 text-center font-bold">ST</TableHead>
                        <TableHead className="w-16 text-center font-bold">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={10} className="text-center py-6 text-slate-500">
                            ยังไม่มีรายการสินค้า/รถยนต์ที่ส่งคืน กรุณาระบุหรือกดปุ่มเลือกรถด้านบน
                          </TableCell>
                        </TableRow>
                      ) : (
                        items.map((item, idx) => (
                          <React.Fragment key={`subfile-item-${idx}`}>
                            {/* Main Line */}
                            <TableRow className="h-7 font-mono bg-white dark:bg-slate-900 border-b-0">
                              <TableCell className="text-center font-bold text-slate-600 py-1">{String(idx + 1).padStart(2, "0")}</TableCell>
                              <TableCell className="text-center font-bold text-slate-600 py-1">01</TableCell>
                              <TableCell className="font-bold text-blue-700 dark:text-blue-300 py-1">{item.product_code}</TableCell>
                              <TableCell className="text-center font-bold py-1">{item.qty1}</TableCell>
                              <TableCell className="text-center text-slate-400 py-1">{item.qty2}</TableCell>
                              <TableCell className="text-right py-1">{formatCurrency(item.unit_cost1)}</TableCell>
                              <TableCell className="text-right text-slate-400 py-1">{formatCurrency(item.unit_cost2)}</TableCell>
                              <TableCell className="text-right font-bold text-blue-700 dark:text-blue-300 py-1">{formatCurrency(item.amount)}</TableCell>
                              <TableCell className="text-center font-bold text-emerald-600 py-1">{item.status}</TableCell>
                              <TableCell className="text-center py-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleDeleteItem(idx)}
                                  className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>

                            {/* Subline: Chassis, Engine, Color (AS/400 2nd Row Format) */}
                            <TableRow className="h-6 font-mono bg-blue-50/50 dark:bg-blue-950/20 text-slate-600 dark:text-slate-400 border-b">
                              <TableCell colSpan={2} className="py-0.5"></TableCell>
                              <TableCell colSpan={8} className="py-0.5">
                                <div className="flex items-center gap-6 text-[10px]">
                                  <span>สาขา: <strong className="text-slate-800 dark:text-slate-200">00</strong></span>
                                  <span>แผนก: <strong className="text-slate-800 dark:text-slate-200">01</strong></span>
                                  <span>สี: <strong className="text-slate-800 dark:text-slate-200">{item.color_code || "-"}</strong></span>
                                  <span>Frame: <strong className="text-blue-700 dark:text-blue-400">{item.chassis_no || "-"}</strong></span>
                                  <span>Engine: <strong className="text-slate-800 dark:text-slate-200">{item.engine_no || "-"}</strong></span>
                                </div>
                              </TableCell>
                            </TableRow>
                          </React.Fragment>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Totals Summary (Compact Horizontal Bar) */}
                <div className="flex flex-wrap items-center justify-between p-2 px-3 bg-slate-50 dark:bg-slate-800/40 rounded border text-xs font-mono">
                  <div className="text-slate-500">
                    จำนวนรายการ: <strong className="text-foreground">{items.length}</strong> รายการ
                  </div>
                  <div className="flex items-center gap-6">
                    <div>
                      <span className="text-slate-500 mr-1.5">มูลค่าสินค้ารวม:</span>
                      <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(formTaxInvAmt)} บาท</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 mr-1.5">ภาษีมูลค่าเพิ่ม (7%):</span>
                      <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(formVatAmount)} บาท</strong>
                    </div>
                    <div className="text-sm font-bold text-blue-700 dark:text-blue-300">
                      <span className="mr-1.5">ยอดรวมสุทธิ:</span>
                      <span>{formatCurrency(formTotalAdjustAmount)} บาท</span>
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
            <div className="space-y-2.5">
              
              {/* Header Box (Matches AS/400 SCRCT2 from Image 5) */}
              <div className="bg-slate-900 text-white rounded p-2.5 px-3 shadow-xs border border-slate-800">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Document Code</span>
                    <strong className="text-emerald-400 text-xs">{docCodeLabel}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Company Code</span>
                    <strong className="text-emerald-400 text-xs">99 — บ.ระยองอีซูซุเซลส์ จก.</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Vendor Code</span>
                    <strong className="text-emerald-400 text-xs">{formVendorCode} {formVendorName}</strong>
                  </div>
                </div>
              </div>

              {/* Subfile 02: Table of Open Receipt Vouchers (Image 5) */}
              <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2.5 text-xs">
                
                <div className="flex items-center justify-between border-b pb-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200 text-xs md:text-sm">
                    <Layers className="h-4 w-4 text-purple-600" />
                    <span>รายการใบรับของ / ใบกำกับภาษีที่ค้างชำระ (iszdta.BIKYM1)</span>
                  </div>
                  <Badge variant="outline" className="text-xs font-mono text-purple-600 border-purple-300">
                    พบ {vouchers.length} ใบรับของ
                  </Badge>
                </div>

                <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[220px] overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 font-mono sticky top-0 z-10">
                      <TableRow className="h-7 text-[11px]">
                        <TableHead className="w-12 text-center font-bold">Rc No</TableHead>
                        <TableHead className="w-12 text-center font-bold">Dp. Cd</TableHead>
                        <TableHead className="w-10 text-center font-bold">Yr</TableHead>
                        <TableHead className="w-32 font-bold">Tax Invoice No.</TableHead>
                        <TableHead className="w-24 text-center font-bold">Date</TableHead>
                        <TableHead className="w-24 text-center font-bold">Due Date</TableHead>
                        <TableHead className="w-32 text-right font-bold">Tax Inv. Amount</TableHead>
                        <TableHead className="w-32 text-right font-bold text-yellow-600 dark:text-yellow-400">Balance</TableHead>
                        <TableHead className="w-32 text-right font-bold text-blue-600 dark:text-blue-400">ตัดใบลดหนี้</TableHead>
                        <TableHead className="w-20 text-center font-bold">เลือกตัด</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {vouchersLoading ? (
                        <TableRow>
                          <TableCell colSpan={10} className="text-center py-8 text-slate-500">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <RefreshCw className="h-5 w-5 animate-spin text-purple-500" />
                              <span>กำลังดึงรายการใบรับของที่ค้างชำระ...</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : vouchers.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={10} className="text-center py-6 text-slate-500">
                            ไม่พบรายการใบรับของที่ค้างชำระสำหรับผู้จำหน่ายนี้
                          </TableCell>
                        </TableRow>
                      ) : (
                        vouchers.map((v) => {
                          const isSelected = referRcNo === v.rc_no
                          return (
                            <TableRow
                              key={`voucher-row-${v.rc_no}`}
                              onClick={() => {
                                setReferRcNo(v.rc_no)
                                setAdjustInputAmt(Math.min(balanceLeft, v.balance))
                              }}
                              className={`h-7 font-mono cursor-pointer transition-colors border-b ${
                                isSelected
                                  ? "bg-purple-50/80 dark:bg-purple-950/40 border-l-4 border-l-purple-600 font-bold"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                              }`}
                            >
                              <TableCell className="text-center text-slate-600 py-1">
                                {String(v.rc_no).padStart(4, "0")}
                              </TableCell>
                              <TableCell className="text-center py-1">{v.dept_code}</TableCell>
                              <TableCell className="text-center py-1">{v.fiscal_year}</TableCell>
                              <TableCell className="font-bold text-blue-700 dark:text-blue-300 py-1">
                                {v.voucher_no}
                              </TableCell>
                              <TableCell className="text-center py-1">{v.doc_date_formatted}</TableCell>
                              <TableCell className="text-center py-1">{v.due_date_formatted}</TableCell>
                              <TableCell className="text-right py-1">{formatCurrency(v.amount)}</TableCell>
                              <TableCell className="text-right font-bold text-yellow-600 dark:text-yellow-400 py-1">
                                {formatCurrency(v.balance)}
                              </TableCell>
                              <TableCell className="text-right font-bold text-blue-600 dark:text-blue-400 py-1">
                                {v.allocated_amt > 0 ? formatCurrency(v.allocated_amt) : "-"}
                              </TableCell>
                              <TableCell className="text-center py-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setReferRcNo(v.rc_no)
                                    setAdjustInputAmt(Math.min(balanceLeft, v.balance))
                                  }}
                                  className="h-6 px-2 text-[10px] text-purple-600 hover:bg-purple-100"
                                >
                                  เลือก
                                </Button>
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Subscreen 08: Allocation Input Box (Matches Image 5 bottom area) */}
                <div className="bg-slate-900 text-white rounded p-3 font-mono text-xs border border-slate-800 space-y-2.5 shadow-sm">
                  
                  {/* Row 1: Document Info & Total Adjust Amount */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-2 border-b border-slate-800 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px]">เลขที่เอกสาร</span>
                      <strong className="text-emerald-400 text-sm">#{formDocNo}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">วันที่ (DMY)</span>
                      <strong className="text-yellow-400 text-sm">{formProcessDate}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">ยอดตัดหนี้รวม (Adjust Amount)</span>
                      <strong className="text-blue-400 text-sm">{formatCurrency(formTotalAdjustAmount)} บาท</strong>
                    </div>
                  </div>

                  {/* Row 2: Inputs for Refer Record No, Adjust Amount, and Balance Left */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                    
                    <div className="md:col-span-3">
                      <label className="text-slate-400 block text-[10px] mb-0.5">
                        ลำดับใบรับของ (Refer Record No.):
                      </label>
                      <Input
                        type="number"
                        value={referRcNo}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setReferRcNo(Number(e.target.value))}
                        className="h-7 bg-slate-800 border-slate-700 text-white font-mono text-center font-bold text-xs"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <label className="text-slate-400 block text-[10px] mb-0.5">
                        จำนวนเงินที่จะตัดใบนี้ (Adjust Amount):
                      </label>
                      <Input
                        type="number"
                        value={adjustInputAmt}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setAdjustInputAmt(Number(e.target.value))}
                        className="h-7 bg-slate-800 border-slate-700 text-emerald-400 font-mono text-right font-bold text-xs"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <span className="text-slate-400 block text-[10px] mb-0.5">
                        ยอดคงเหลือที่ต้องตัดหนี้ (Balance Left):
                      </span>
                      <div className="h-7 px-2.5 rounded bg-slate-800 border border-slate-700 flex items-center justify-end font-bold text-xs font-mono text-yellow-400">
                        {formatCurrency(balanceLeft)} บาท
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <span className="text-slate-400 block text-[10px] mb-0.5">Running No.:</span>
                      <div className="h-7 px-2 rounded bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-200 text-xs">
                        {runningNo}
                      </div>
                    </div>
                  </div>

                  {/* Function Keys Row (Matches Image 5 exactly!) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        onClick={handleAllocateVoucher}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium h-7 text-xs px-2.5 shadow-xs"
                      >
                        <span>Enter — ตัดยอดแถวที่เลือก</span>
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleAutoAllocateWithAdvance}
                        className="bg-slate-800 hover:bg-slate-700 text-blue-300 border-slate-700 h-7 text-xs px-2.5"
                      >
                        <span>F1 — จัดสรรอัตโนมัติ</span>
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleResetAllocations}
                        className="bg-slate-800 hover:bg-slate-700 text-rose-300 border-slate-700 h-7 text-xs px-2"
                      >
                        <span>F4 — ยกเลิกยอดค้าง</span>
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIsCancelModalOpen(true)}
                        className="bg-rose-950/60 hover:bg-rose-900 text-rose-300 border-rose-800 h-7 text-xs px-2"
                      >
                        <span>F24 — ยกเลิกเอกสาร</span>
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Status Bar */}
                <div className="flex items-center justify-between p-2 px-3 rounded border bg-slate-50 dark:bg-slate-800/40 text-xs font-mono">
                  <div>
                    {balanceLeft === 0 ? (
                      <span className="text-emerald-600 font-bold">✔ ตัดยอดครบถ้วน 100% พร้อมบันทึก</span>
                    ) : (
                      <span className="text-amber-600 font-bold">⚠ ยังมียอดคงค้างที่ยังไม่ได้ตัดอีก {formatCurrency(balanceLeft)} บาท</span>
                    )}
                  </div>
                  <div className="text-slate-500">
                    ยอดจัดสรรแล้ว: <strong className="text-blue-600">{formatCurrency(formTotalAdjustAmount - balanceLeft)}</strong> / {formatCurrency(formTotalAdjustAmount)} บาท
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* ═════════════════════════════════════════════════════════════
            STICKY FOOTER BAR FOR WIZARD MODE (RULE 10 COMPLIANCE)
        ═════════════════════════════════════════════════════════════ */}
        <div className="sticky bottom-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-300 dark:border-slate-800 rounded-lg shadow-md px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap mt-auto">
          <div className="flex items-center gap-2 shrink-0">
            {wizardStep === 1 && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setViewMode("list")}
                  className="h-7 text-xs gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ย้อนกลับ (F12)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleOpenVendorModal}
                  className="h-7 text-xs gap-1.5 text-blue-700 dark:text-blue-400 border-blue-200 hover:bg-blue-50 font-medium"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>ค้นหาผู้ขาย (F2)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleOpenVehicleModal}
                  className="h-7 text-xs gap-1.5 text-blue-700 dark:text-blue-400 border-blue-200 hover:bg-blue-50 font-medium"
                >
                  <Car className="w-3.5 h-3.5" />
                  <span>ค้นหารถยนต์ (F4)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCorrectModalOpen(true)}
                  className="h-7 text-xs gap-1.5 text-amber-700 dark:text-amber-400 border-amber-300 hover:bg-amber-50 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>แก้ไขเอกสาร (F5)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (formDocNo) handleOpenPrintPreview(formDocNo)
                  }}
                  className="h-7 text-xs gap-1.5 text-purple-700 dark:text-purple-400 border-purple-200 hover:bg-purple-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ซ้ำ (F8)</span>
                </Button>

                <Button
                  size="sm"
                  onClick={handleProceedToStep2}
                  className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 px-3 shadow-xs"
                >
                  <span>ไปขั้นตอนตัดยอดใบรับของ (Enter / F10)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </>
            )}

            {wizardStep === 2 && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep(1)}
                  className="h-7 text-xs gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ย้อนกลับขั้นตอนที่ 1 (F12)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAutoAllocateWithAdvance}
                  className="h-7 text-xs gap-1.5 text-purple-700 dark:text-purple-400 border-purple-200 hover:bg-purple-50 font-medium"
                >
                  <span>ตัดยอดอัตโนมัติ (F1 Advance)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetAllocations}
                  className="h-7 text-xs gap-1.5 text-amber-700 dark:text-amber-400 border-amber-300 hover:bg-amber-50 font-medium"
                >
                  <span>ล้างยอดตัด (F4)</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-7 text-xs gap-1.5 text-rose-700 dark:text-rose-400 border-rose-200 hover:bg-rose-50 font-medium"
                >
                  <span>ยกเลิกเอกสาร (F24)</span>
                </Button>

                <Button
                  size="sm"
                  disabled={submitting}
                  onClick={handleSaveCompleteWorkflow}
                  className="h-7 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs gap-1.5"
                >
                  {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileCheck className="w-3.5 h-3.5" />}
                  <span>บันทึกข้อมูลสมบูรณ์ (F10)</span>
                </Button>
              </>
            )}
          </div>

          {/* Rule 10: มุมขวาสุดของ Footer ต้องเป็น ออก (F3) เสมอ */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 shrink-0"
            onClick={() => setViewMode("list")}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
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
              <span>ค้นหาผู้จำหน่าย / เจ้าหนี้ (BIKVM1 Lookup)</span>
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
          MODAL: F2 VEHICLE PICK MODAL (BIKOM4 / BIKSTY)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVehicleModalOpen} onOpenChange={setIsVehicleModalOpen}>
        <DialogContent className="max-w-4xl text-xs">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Car className="w-4 h-4 text-blue-600" />
              <span>เลือกรถยนต์จากประวัติการรับเข้าของผู้จำหน่าย {formVendorCode} (BIKOM4)</span>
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
              แบบฟอร์มใบลดหนี้ / ใบเพิ่มหนี้ตามมาตรฐาน AS/400 (APM150 / APM151)
            </DialogDescription>
          </DialogHeader>

          {printLoading ? (
            <div className="py-16 text-center text-muted-foreground flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-purple-600" />
              <span>กำลังเตรียมข้อมูลเอกสารสำหรับพิมพ์...</span>
            </div>
          ) : printVoucherData ? (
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
                  <span className="text-slate-500 block text-[10px]">อ้างอิงใบกำกับภาษี / ใบรับของเดิม:</span>
                  <span className="font-mono font-bold">{printVoucherData.items?.[0]?.ref_doc_no || "-"}</span>
                  <span className="ml-2 text-slate-500">ลงวันที่: {printVoucherData.items?.[0]?.ref_doc_date_formatted || "-"}</span>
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
                    {printVoucherData.items && printVoucherData.items.length > 0 ? (
                      printVoucherData.items.map((it: any, idx: number) => (
                        <tr key={`print-it-${idx}`} className="h-7">
                          <td className="p-1.5 text-center font-mono">{idx + 1}</td>
                          <td className="p-1.5 font-mono font-medium">{it.chassis_no || "-"}</td>
                          <td className="p-1.5 font-mono">{it.engine_no || "-"}</td>
                          <td className="p-1.5">{it.product_code || "-"} {it.color_code ? `(${it.color_code})` : ""}</td>
                          <td className="p-1.5 text-center font-mono">{it.qty1 || 1}</td>
                          <td className="p-1.5 text-right font-mono">{formatCurrency(it.amount || 0)}</td>
                          <td className="p-1.5 text-right font-mono font-bold">{formatCurrency(it.amount || 0)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr className="h-7">
                        <td className="p-1.5 text-center font-mono">1</td>
                        <td className="p-1.5 font-mono font-medium">-</td>
                        <td className="p-1.5 font-mono">-</td>
                        <td className="p-1.5">ปรับปรุงยอดหนี้ตามเอกสาร</td>
                        <td className="p-1.5 text-center font-mono">1</td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(printVoucherData.total_amount)}</td>
                        <td className="p-1.5 text-right font-mono font-bold">{formatCurrency(printVoucherData.total_amount)}</td>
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
                    ({printVoucherData.total_amount ? thaiBahtText(Math.round(printVoucherData.total_amount * 1.07 * 100) / 100) : "ศูนย์บาทถ้วน"})
                  </strong>
                </div>
                <div className="w-64 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">มูลค่ารวมก่อนภาษี:</span>
                    <span className="font-mono">{formatCurrency(printVoucherData.total_amount || 0)} บาท</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (7%):</span>
                    <span className="font-mono">{formatCurrency(Math.round(printVoucherData.total_amount * 0.07 * 100) / 100)} บาท</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    <span>ยอดเงินสุทธิ:</span>
                    <span className="font-mono">{formatCurrency(Math.round(printVoucherData.total_amount * 1.07 * 100) / 100)} บาท</span>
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
              onClick={() => window.print()}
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
