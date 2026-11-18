"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, FileSpreadsheet,
  ChevronLeft, ChevronRight, Plus, Calendar,
  Building2, Warehouse, Package, CheckCircle2,
  AlertCircle, ExternalLink, ArrowRight, Eye, Trash2,
  ArrowLeftRight, Check, LogOut, FileText, Layers, Edit
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  listICM110Vouchers,
  getICM110VoucherDetail,
  createICM110Voucher,
  cancelICM110Voucher,
  getMovementLookups,
  getProductLookups,
  getSerialLookups,
  ICM110VoucherItem,
  ICM110LineItem,
} from "@/lib/api"

const PAGE_SIZE = 12

const getTodayDateFormatted = () => {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

const getCurrentPeriod = () => {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

const DOC_TYPES = [
  { code: "211", name: "211 — ใบเบิกสินค้า/อะไหล่ (Stock Issue)", defaultMov: "29", desc: "เบิกสินค้า/อะไหล่ออกจากคลัง" },
  { code: "212", name: "212 — ใบส่งคืนสินค้า/อะไหล่ (Stock Return)", defaultMov: "14", desc: "ส่งคืนสินค้า/อะไหล่เข้าคลัง" },
  { code: "213", name: "213 — ใบปรับปรุงยอดเพิ่ม (Stock Adjust In)", defaultMov: "13", desc: "ปรับปรุงยอดสินค้าเข้าคลัง" },
  { code: "214", name: "214 — ใบปรับปรุงยอดลด (Stock Adjust Out)", defaultMov: "23", desc: "ปรับปรุงยอดสินค้าตัดจ่าย" },
  { code: "221", name: "221 — ใบโอนย้ายคลังภายใน (Internal Transfer Out)", defaultMov: "01", desc: "โอนย้ายสินค้าระหว่างคลังภายใน" },
  { code: "222", name: "222 — ใบรับโอนย้ายคลังภายใน (Internal Transfer In)", defaultMov: "02", desc: "รับโอนสินค้าระหว่างคลังภายใน" },
]

const COMMON_REMARKS_CHIPS = [
  "เบิกซ่อมบำรุงรถยนต์",
  "เบิกติดตั้งอุปกรณ์ตกแต่ง",
  "รับคืนจากการผลิต/ซ่อม",
  "ปรับปรุงยอดนับสต็อกสิ้นงวด",
  "โอนเปลี่ยนคลังจัดเก็บภายใน",
  "อะไหล่แท้อีซูซุครบชุด",
]

interface LookupOption {
  code: string
  name: string
  full_code?: string
}

interface ProductOption {
  item_code: string
  item_name: string
  unit: string
  standard_cost: number
  retail_price: number
  on_hand_qty: number
  total_cost: number
}

interface SerialOption {
  serial_no: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  whs_name: string
  on_hand_qty: number
  unit_cost: number
}

interface WizardLineItem {
  id: string
  seq_no: number
  movement_code: string
  movement_name: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  serial_no: string
  engine_no: string
  qty: number
  qty2: number
  unit: string
  unit_cost: number
  total_amount: number
  description: string
  remarks_1: string
  remarks_2: string
}

export default function ICM110Page() {
  const router = useRouter()

  // ─── Query & Filter States (SCRN00 / CTL) ───
  const [docCodeFilter, setDocCodeFilter] = useState<string>("ALL")
  const [warehouseFilter, setWarehouseFilter] = useState<string>("ALL")
  const [periodFilter, setPeriodFilter] = useState<string>("")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [page, setPage] = useState<number>(1)

  // ─── Data States ───
  const [loading, setLoading] = useState<boolean>(false)
  const [items, setItems] = useState<ICM110VoucherItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [selectedRow, setSelectedRow] = useState<ICM110VoucherItem | null>(null)
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0)

  // ─── Reference Data Lookups ───
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [movements, setMovements] = useState<LookupOption[]>([])

  // ─── Wizard States (1 ➔ 2 ➔ 3 ➔ 4) ───
  const [wizardOpen, setWizardOpen] = useState<boolean>(false)
  const [wizardStep, setWizardStep] = useState<number>(1)
  const [submitting, setSubmitting] = useState<boolean>(false)

  // Step 1: Voucher Header
  const [headerCompanyCode, setHeaderCompanyCode] = useState<string>("99")
  const [headerBranchCode, setHeaderBranchCode] = useState<string>("00")
  const [headerDocCode, setHeaderDocCode] = useState<string>("211")
  const [headerDocDate, setHeaderDocDate] = useState<string>(getTodayDateFormatted())
  const [headerPeriod, setHeaderPeriod] = useState<string>(getCurrentPeriod())
  const [headerFromWhs, setHeaderFromWhs] = useState<string>("W00")
  const [headerToWhs, setHeaderToWhs] = useState<string>("GD1")
  const [headerDescription, setHeaderDescription] = useState<string>("")
  const [headerRemarks1, setHeaderRemarks1] = useState<string>("")
  const [headerRemarks2, setHeaderRemarks2] = useState<string>("")

  // Step 2 & 3: Line Items
  const [wizardLines, setWizardLines] = useState<WizardLineItem[]>([])
  const [editingLineId, setEditingLineId] = useState<string | null>(null)

  // ─── Edit Mode State (SCRN06 / F5) ───
  const [isEditMode, setIsEditMode] = useState<boolean>(false)
  const [editDocNo, setEditDocNo] = useState<number | null>(null)
  const [editVoucherStatus, setEditVoucherStatus] = useState<string>("A")

  // Line Input Form
  const [lineMovCode, setLineMovCode] = useState<string>("29")
  const [lineFromWhs, setLineFromWhs] = useState<string>("W00")
  const [lineToWhs, setLineToWhs] = useState<string>("")
  const [lineItemCode, setLineItemCode] = useState<string>("")
  const [lineItemName, setLineItemName] = useState<string>("")
  const [lineUnit, setLineUnit] = useState<string>("ชิ้น")
  const [lineColorCode, setLineColorCode] = useState<string>("")
  const [lineColorName, setLineColorName] = useState<string>("")
  const [lineSerialNo, setLineSerialNo] = useState<string>("")
  const [lineEngineNo, setLineEngineNo] = useState<string>("")
  const [lineQty, setLineQty] = useState<number>(1)
  const [lineQty2, setLineQty2] = useState<number>(0)
  const [lineUnitCost, setLineUnitCost] = useState<number>(0)
  const [lineDescription, setLineDescription] = useState<string>("")
  const [lineRemarks1, setLineRemarks1] = useState<string>("")
  const [lineRemarks2, setLineRemarks2] = useState<string>("")

  // ─── F4 Lookup Modals ───
  const [f4ProductOpen, setF4ProductOpen] = useState<boolean>(false)
  const [f4ProductSearch, setF4ProductSearch] = useState<string>("")
  const [f4ProductList, setF4ProductList] = useState<ProductOption[]>([])
  const [f4ProductLoading, setF4ProductLoading] = useState<boolean>(false)

  const [f4SerialOpen, setF4SerialOpen] = useState<boolean>(false)
  const [f4SerialSearch, setF4SerialSearch] = useState<string>("")
  const [f4SerialList, setF4SerialList] = useState<SerialOption[]>([])
  const [f4SerialLoading, setF4SerialLoading] = useState<boolean>(false)

  // ─── Printable Voucher Modal ───
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false)
  const [printVoucherDetail, setPrintVoucherDetail] = useState<any>(null)
  const [printLoading, setPrintLoading] = useState<boolean>(false)

  // ─── Fetch Master Lookups on Mount ───
  useEffect(() => {
    const loadLookups = async () => {
      try {
        const [whsRes, brnRes, mvRes] = await Promise.all([
          fetch("/api/v1/inv/lookups/warehouses").then(r => r.ok ? r.json() : []),
          fetch("/api/v1/inv/lookups/branches").then(r => r.ok ? r.json() : []),
          getMovementLookups().catch(() => []),
        ])
        setWarehouses(whsRes || [])
        setBranches(brnRes || [])
        setMovements(mvRes || [])
      } catch (err) {
        console.error("Failed to load master lookups:", err)
      }
    }
    loadLookups()
  }, [])

  // ─── Fetch Vouchers List ───
  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await listICM110Vouchers({
        doc_code: docCodeFilter,
        warehouse: warehouseFilter !== "ALL" ? warehouseFilter : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        period: periodFilter || undefined,
        search: searchQuery || undefined,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      })
      setItems(res.items || [])
      setTotalCount(res.total || 0)
      if (res.items && res.items.length > 0) {
        setSelectedRow(res.items[0])
        setSelectedRowIdx(0)
      } else {
        setSelectedRow(null)
        setSelectedRowIdx(0)
      }
    } catch (err) {
      console.error("Failed to load ICM110 vouchers:", err)
      setItems([])
      setTotalCount(0)
      setSelectedRow(null)
    } finally {
      setLoading(false)
    }
  }, [docCodeFilter, warehouseFilter, dateFrom, dateTo, periodFilter, searchQuery, page])

  useEffect(() => {
    fetchVouchers()
  }, [fetchVouchers])

  // Reset to page 1 on filter/search change
  const handleFilterChange = (setter: (val: any) => void, val: any) => {
    setter(val)
    setPage(1)
  }

  // ─── Total Metrics ───
  const metrics = useMemo(() => {
    const totalQty = items.reduce((acc, it) => acc + (it.total_qty || 0), 0)
    const totalAmount = items.reduce((acc, it) => acc + (it.total_amount || 0), 0)
    return { totalQty, totalAmount }
  }, [items])

  const totalPages = Math.ceil(totalCount / PAGE_SIZE) || 1

  // ─── Open Print Preview (F8 or Print Icon) ───
  const handleOpenPrintPreview = useCallback(async (voucher?: ICM110VoucherItem) => {
    const target = voucher || selectedRow
    if (!target) return
    setPrintLoading(true)
    setPrintModalOpen(true)
    try {
      const detail = await getICM110VoucherDetail(target.doc_code, target.doc_no, target.company_code, target.branch_code)
      setPrintVoucherDetail(detail)
    } catch (err) {
      console.error("Failed to fetch voucher detail for print:", err)
      alert("ไม่สามารถดึงข้อมูลเอกสารสำหรับการพิมพ์ได้")
      setPrintModalOpen(false)
    } finally {
      setPrintLoading(false)
    }
  }, [selectedRow])

  // ─── Open Wizard in View/Edit Mode (SCRN06 / F5 or Double-click) ───
  const handleOpenEditWizard = useCallback(async (voucher?: ICM110VoucherItem) => {
    const target = voucher || selectedRow
    if (!target) return
    setLoading(true)
    try {
      const detail = await getICM110VoucherDetail(target.doc_code, target.doc_no, target.company_code, target.branch_code)
      if (!detail || !detail.header) {
        alert("ไม่สามารถดึงข้อมูลเอกสารได้")
        return
      }
      const h = detail.header
      setHeaderCompanyCode(h.company_code || "99")
      setHeaderBranchCode(h.branch_code || "00")
      setHeaderDocCode(h.doc_code)
      setHeaderDocDate(h.doc_date_formatted)
      setHeaderPeriod(h.period)
      setHeaderFromWhs(h.from_whs || "W00")
      setHeaderToWhs(h.to_whs || "")
      setHeaderDescription(h.description || "")
      setHeaderRemarks1(h.remarks_1 || "")
      setHeaderRemarks2(h.remarks_2 || "")

      const lines: WizardLineItem[] = (detail.items || []).map((it, idx) => ({
        id: `edit-${idx + 1}`,
        seq_no: it.seq_no,
        movement_code: it.movement_code,
        movement_name: it.movement_name || it.movement_code,
        from_whs: it.from_whs,
        from_whs_name: it.from_whs_name || it.from_whs,
        to_whs: it.to_whs,
        to_whs_name: it.to_whs_name || it.to_whs,
        item_code: it.item_code,
        item_name: it.item_name,
        color_code: it.color_code || "",
        color_name: it.color_name || "",
        serial_no: it.serial_no || "",
        engine_no: it.engine_no || "",
        qty: it.qty,
        qty2: it.qty2 || 0,
        unit: it.unit || "ชิ้น",
        unit_cost: it.unit_cost || 0,
        total_amount: it.total_amount || 0,
        description: it.description || "",
        remarks_1: it.remarks_1 || "",
        remarks_2: it.remarks_2 || "",
      }))
      setWizardLines(lines)
      setIsEditMode(true)
      setEditDocNo(target.doc_no)
      setEditVoucherStatus(target.status || "A")
      resetLineForm(h.movement_code || "29", h.from_whs || "W00", h.to_whs || "")
      setWizardStep(3) // Jump directly to Review Subfile Grid (Step 3) so user sees all items!
      setWizardOpen(true)
    } catch (err) {
      console.error("Failed to load voucher for edit:", err)
      alert("เกิดข้อผิดพลาดในการดึงข้อมูลเอกสาร")
    } finally {
      setLoading(false)
    }
  }, [selectedRow])

  // ─── Keyboard Navigation for Subfile (Rule 10 & 21) ───
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input or dialog is open
      if (wizardOpen || printModalOpen || f4ProductOpen || f4SerialOpen) {
        if (e.key === "Escape" || e.key === "F12") {
          if (f4ProductOpen) setF4ProductOpen(false)
          else if (f4SerialOpen) setF4SerialOpen(false)
          else if (printModalOpen) setPrintModalOpen(false)
        }
        return
      }

      if (e.key === "ArrowDown") {
        e.preventDefault()
        if (items.length > 0) {
          const nextIdx = Math.min(items.length - 1, selectedRowIdx + 1)
          setSelectedRowIdx(nextIdx)
          setSelectedRow(items[nextIdx])
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        if (items.length > 0) {
          const prevIdx = Math.max(0, selectedRowIdx - 1)
          setSelectedRowIdx(prevIdx)
          setSelectedRow(items[prevIdx])
        }
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenNewWizard()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5" || e.key === "Enter") {
        e.preventDefault()
        if (selectedRow) handleOpenEditWizard(selectedRow)
      } else if (e.key === "F8") {
        e.preventDefault()
        if (selectedRow) handleOpenPrintPreview(selectedRow)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchVouchers()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [items, selectedRowIdx, selectedRow, wizardOpen, printModalOpen, f4ProductOpen, f4SerialOpen, fetchVouchers, handleOpenEditWizard, handleOpenPrintPreview, router])

  // ─── Open Wizard for Add Mode ───
  const handleOpenNewWizard = () => {
    setIsEditMode(false)
    setEditDocNo(null)
    setEditVoucherStatus("A")

    setHeaderCompanyCode("99")
    setHeaderBranchCode("00")
    setHeaderDocCode("211")
    setHeaderDocDate(getTodayDateFormatted())
    setHeaderPeriod(getCurrentPeriod())
    setHeaderFromWhs("W00")
    setHeaderToWhs("")
    setHeaderDescription("")
    setHeaderRemarks1("")
    setHeaderRemarks2("")

    setWizardLines([])
    resetLineForm("29", "W00", "")

    setWizardStep(1)
    setWizardOpen(true)
  }

  // When Doc Code changes in Wizard Step 1
  const handleDocCodeChange = (newDcd: string) => {
    setHeaderDocCode(newDcd)
    const dt = DOC_TYPES.find(d => d.code === newDcd)
    const defMov = dt ? dt.defaultMov : "29"
    setLineMovCode(defMov)
    if (newDcd === "211" || newDcd === "214") {
      // Issue / Adjust Out: To WH is not used
      setHeaderToWhs("")
      setLineToWhs("")
    } else if (newDcd === "212" || newDcd === "213") {
      // Return / Adjust In: To WH is recipient
      if (!headerToWhs) setHeaderToWhs("W00")
      setLineToWhs("W00")
    } else if (newDcd === "221" || newDcd === "222") {
      // Transfers: Both From and To WH needed
      if (!headerFromWhs) setHeaderFromWhs("W00")
      if (!headerToWhs) setHeaderToWhs("GD1")
      setLineFromWhs(headerFromWhs || "W00")
      setLineToWhs(headerToWhs || "GD1")
    }
  }

  const resetLineForm = (defaultMov = lineMovCode, defFwh = headerFromWhs, defTwh = headerToWhs) => {
    setEditingLineId(null)
    setLineMovCode(defaultMov)
    setLineFromWhs(defFwh || "W00")
    setLineToWhs(defTwh || "")
    setLineItemCode("")
    setLineItemName("")
    setLineUnit("ชิ้น")
    setLineColorCode("")
    setLineColorName("")
    setLineSerialNo("")
    setLineEngineNo("")
    setLineQty(1)
    setLineQty2(0)
    setLineUnitCost(0)
    setLineDescription("")
    setLineRemarks1("")
    setLineRemarks2("")
  }

  // ─── 2-Way Product Auto Lookup on Blur ───
  const handleProductBlur = async (code: string) => {
    if (!code || !code.trim()) return
    try {
      const res = await getProductLookups(code.trim(), undefined, 1)
      if (res && res.length > 0) {
        const p = res[0]
        setLineItemCode(p.item_code)
        setLineItemName(p.item_name)
        setLineUnit(p.unit || "ชิ้น")
        if (lineUnitCost === 0 && p.standard_cost > 0) {
          setLineUnitCost(p.standard_cost)
        }
      }
    } catch (err) {
      console.error("Auto lookup product failed:", err)
    }
  }

  // ─── 2-Way Serial Auto Lookup on Blur ───
  const handleSerialBlur = async (ser: string) => {
    if (!ser || !ser.trim()) return
    try {
      const res = await getSerialLookups(ser.trim(), undefined, 1)
      if (res && res.length > 0) {
        const s = res[0]
        setLineSerialNo(s.serial_no)
        setLineEngineNo(s.engine_no || "")
        if (s.item_code) {
          setLineItemCode(s.item_code)
          setLineItemName(s.item_name || "")
        }
        if (s.color_code) {
          setLineColorCode(s.color_code)
          setLineColorName(s.color_name || "")
        }
        if (s.current_whs && !lineFromWhs) {
          setLineFromWhs(s.current_whs)
        }
        if (s.unit_cost > 0 && lineUnitCost === 0) {
          setLineUnitCost(s.unit_cost)
        }
      }
    } catch (err) {
      console.error("Auto lookup serial failed:", err)
    }
  }

  // ─── Search Lookups Dialog Actions ───
  const handleOpenF4Product = async () => {
    setF4ProductSearch(lineItemCode || "")
    setF4ProductOpen(true)
    setF4ProductLoading(true)
    try {
      const res = await getProductLookups(lineItemCode || "", lineFromWhs || undefined, 50)
      setF4ProductList(res || [])
    } catch (err) {
      console.error("Failed to load products for F4:", err)
      setF4ProductList([])
    } finally {
      setF4ProductLoading(false)
    }
  }

  const handleSearchF4Products = async (q: string) => {
    setF4ProductSearch(q)
    setF4ProductLoading(true)
    try {
      const res = await getProductLookups(q, lineFromWhs || undefined, 50)
      setF4ProductList(res || [])
    } catch (err) {
      console.error("Failed to search products:", err)
    } finally {
      setF4ProductLoading(false)
    }
  }

  const handleSelectF4Product = (p: ProductOption) => {
    setLineItemCode(p.item_code)
    setLineItemName(p.item_name)
    setLineUnit(p.unit || "ชิ้น")
    if (lineUnitCost === 0 && p.standard_cost > 0) {
      setLineUnitCost(p.standard_cost)
    }
    setF4ProductOpen(false)
  }

  const handleOpenF4Serial = async () => {
    setF4SerialSearch(lineSerialNo || "")
    setF4SerialOpen(true)
    setF4SerialLoading(true)
    try {
      const res = await getSerialLookups(lineSerialNo || "", lineFromWhs || undefined, 50)
      setF4SerialList(res || [])
    } catch (err) {
      console.error("Failed to load serials for F4:", err)
      setF4SerialList([])
    } finally {
      setF4SerialLoading(false)
    }
  }

  const handleSearchF4Serials = async (q: string) => {
    setF4SerialSearch(q)
    setF4SerialLoading(true)
    try {
      const res = await getSerialLookups(q, lineFromWhs || undefined, 50)
      setF4SerialList(res || [])
    } catch (err) {
      console.error("Failed to search serials:", err)
    } finally {
      setF4SerialLoading(false)
    }
  }

  const handleSelectF4Serial = (s: SerialOption) => {
    setLineSerialNo(s.serial_no)
    setLineEngineNo(s.engine_no || "")
    if (s.item_code) {
      setLineItemCode(s.item_code)
      setLineItemName(s.item_name || "")
    }
    if (s.color_code) {
      setLineColorCode(s.color_code)
      setLineColorName(s.color_name || "")
    }
    if (s.current_whs) {
      setLineFromWhs(s.current_whs)
    }
    if (s.unit_cost > 0 && lineUnitCost === 0) {
      setLineUnitCost(s.unit_cost)
    }
    setF4SerialOpen(false)
  }

  // ─── Add or Update Line in Step 2 ───
  const handleSaveLine = (e: React.FormEvent) => {
    e.preventDefault()
    if (!lineItemCode.trim()) {
      alert("กรุณาระบุรหัสสินค้า")
      return
    }
    if (lineQty <= 0) {
      alert("จำนวนต้องมากกว่า 0")
      return
    }

    const movObj = movements.find(m => m.code === lineMovCode)
    const fwObj = warehouses.find(w => w.code === lineFromWhs)
    const twObj = warehouses.find(w => w.code === lineToWhs)

    const newLine: WizardLineItem = {
      id: editingLineId || Math.random().toString(36).substring(2, 9),
      seq_no: editingLineId
        ? (wizardLines.find(l => l.id === editingLineId)?.seq_no || (wizardLines.length + 1) * 10)
        : (wizardLines.length + 1) * 10,
      movement_code: lineMovCode,
      movement_name: movObj ? movObj.name : lineMovCode,
      from_whs: lineFromWhs,
      from_whs_name: fwObj ? fwObj.name : lineFromWhs,
      to_whs: lineToWhs,
      to_whs_name: twObj ? twObj.name : lineToWhs,
      item_code: lineItemCode.trim(),
      item_name: lineItemName.trim() || lineItemCode.trim(),
      color_code: lineColorCode.trim(),
      color_name: lineColorName.trim(),
      serial_no: lineSerialNo.trim(),
      engine_no: lineEngineNo.trim(),
      qty: Number(lineQty),
      qty2: Number(lineQty2 || 0),
      unit: lineUnit || "ชิ้น",
      unit_cost: Number(lineUnitCost || 0),
      total_amount: Number(lineQty) * Number(lineUnitCost || 0),
      description: lineDescription.trim(),
      remarks_1: lineRemarks1.trim(),
      remarks_2: lineRemarks2.trim(),
    }

    if (editingLineId) {
      setWizardLines(prev => prev.map(l => l.id === editingLineId ? newLine : l))
    } else {
      setWizardLines(prev => [...prev, newLine])
    }

    resetLineForm(lineMovCode, lineFromWhs, lineToWhs)
  }

  const handleEditLine = (line: WizardLineItem) => {
    setEditingLineId(line.id)
    setLineMovCode(line.movement_code)
    setLineFromWhs(line.from_whs)
    setLineToWhs(line.to_whs)
    setLineItemCode(line.item_code)
    setLineItemName(line.item_name)
    setLineUnit(line.unit)
    setLineColorCode(line.color_code)
    setLineColorName(line.color_name)
    setLineSerialNo(line.serial_no)
    setLineEngineNo(line.engine_no)
    setLineQty(line.qty)
    setLineQty2(line.qty2)
    setLineUnitCost(line.unit_cost)
    setLineDescription(line.description)
    setLineRemarks1(line.remarks_1)
    setLineRemarks2(line.remarks_2)
    setWizardStep(2)
  }

  const handleDeleteLine = (id: string) => {
    if (confirm("ต้องการลบรายการนี้ใช่หรือไม่?")) {
      setWizardLines(prev => prev.filter(l => l.id !== id))
    }
  }

  // ─── Auto-Add Line Item if Filled when clicking "Next" ───
  const autoAddCurrentLineIfFilled = (): boolean => {
    if (!lineItemCode.trim()) return false
    if (lineQty <= 0) {
      alert("จำนวนสินค้าต้องมากกว่า 0")
      return false
    }

    const movObj = movements.find(m => m.code === lineMovCode)
    const fwObj = warehouses.find(w => w.code === lineFromWhs)
    const twObj = warehouses.find(w => w.code === lineToWhs)

    const newLine: WizardLineItem = {
      id: editingLineId || Math.random().toString(36).substring(2, 9),
      seq_no: editingLineId
        ? (wizardLines.find(l => l.id === editingLineId)?.seq_no || (wizardLines.length + 1) * 10)
        : (wizardLines.length + 1) * 10,
      movement_code: lineMovCode,
      movement_name: movObj ? movObj.name : lineMovCode,
      from_whs: lineFromWhs,
      from_whs_name: fwObj ? fwObj.name : lineFromWhs,
      to_whs: lineToWhs,
      to_whs_name: twObj ? twObj.name : lineToWhs,
      item_code: lineItemCode.trim(),
      item_name: lineItemName.trim() || lineItemCode.trim(),
      color_code: lineColorCode.trim(),
      color_name: lineColorName.trim(),
      serial_no: lineSerialNo.trim(),
      engine_no: lineEngineNo.trim(),
      qty: Number(lineQty),
      qty2: Number(lineQty2 || 0),
      unit: lineUnit || "ชิ้น",
      unit_cost: Number(lineUnitCost || 0),
      total_amount: Number(lineQty) * Number(lineUnitCost || 0),
      description: lineDescription.trim(),
      remarks_1: lineRemarks1.trim(),
      remarks_2: lineRemarks2.trim(),
    }

    if (editingLineId) {
      setWizardLines(prev => prev.map(l => l.id === editingLineId ? newLine : l))
    } else {
      setWizardLines(prev => [...prev, newLine])
    }
    resetLineForm(lineMovCode, lineFromWhs, lineToWhs)
    return true
  }

  // ─── Void Voucher (for Edit Mode) ───
  const handleVoidVoucher = async () => {
    if (!editDocNo) return
    const confirmed = confirm(`ยืนยันการยกเลิกเอกสารใบสำคัญ ${headerDocCode}/${editDocNo} หรือไม่?\n\nเมื่อยืนยันแล้ว สถานะเอกสารจะถูกเปลี่ยนเป็น Void`)
    if (!confirmed) return
    setSubmitting(true)
    try {
      await cancelICM110Voucher(headerDocCode, editDocNo)
      alert(`ยกเลิกเอกสาร ${headerDocCode}/${editDocNo} เรียบร้อยแล้ว`)
      setWizardOpen(false)
      fetchVouchers()
    } catch (err: any) {
      console.error("Failed to cancel voucher:", err)
      alert(`เกิดข้อผิดพลาดในการยกเลิกเอกสาร: ${err.message || err}`)
    } finally {
      setSubmitting(false)
    }
  }

  // ─── Step 4: Submit Voucher to Backend ───
  const handleSubmitVoucher = async () => {
    if (wizardLines.length === 0) {
      alert("กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        company_code: headerCompanyCode,
        branch_code: headerBranchCode,
        doc_code: headerDocCode,
        period: headerPeriod,
        doc_date: headerDocDate,
        description: headerDescription,
        from_whs: headerFromWhs,
        to_whs: headerToWhs,
        remarks_1: headerRemarks1,
        remarks_2: headerRemarks2,
        items: wizardLines.map(l => ({
          seq_no: l.seq_no,
          movement_code: l.movement_code,
          from_whs: l.from_whs,
          to_whs: l.to_whs,
          item_code: l.item_code,
          item_name: l.item_name,
          color_code: l.color_code,
          color_name: l.color_name,
          serial_no: l.serial_no,
          engine_no: l.engine_no,
          qty: l.qty,
          qty2: l.qty2,
          unit_cost: l.unit_cost,
          total_amount: l.total_amount,
          description: l.description,
          remarks_1: l.remarks_1,
          remarks_2: l.remarks_2,
        }))
      }

      const res = await createICM110Voucher(payload)
      alert(res.message || "บันทึกเอกสารสำเร็จเรียบร้อยแล้ว")
      setWizardOpen(false)
      fetchVouchers()

      // Prompt to open print preview
      if (confirm("ต้องการพิมพ์แบบฟอร์มเอกสารทันทีหรือไม่?")) {
        handleOpenPrintPreview({
          status: "A",
          company_code: headerCompanyCode,
          branch_code: headerBranchCode,
          doc_code: headerDocCode,
          doc_code_name: DOC_TYPES.find(d => d.code === headerDocCode)?.name || "",
          doc_no: res.doc_no,
          doc_date: res.doc_date,
          doc_date_formatted: res.doc_date_formatted,
          period: headerPeriod,
          movement_code: lineMovCode,
          movement_name: "",
          from_whs: headerFromWhs,
          from_whs_name: "",
          to_whs: headerToWhs,
          to_whs_name: "",
          item_count: wizardLines.length,
          total_qty: wizardLines.reduce((acc, l) => acc + l.qty, 0),
          total_amount: wizardLines.reduce((acc, l) => acc + l.total_amount, 0),
          description: headerDescription,
          remarks_1: headerRemarks1,
          remarks_2: headerRemarks2,
          user_id: "USER",
        })
      }
    } catch (err: any) {
      console.error("Failed to create ICM110 voucher:", err)
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
    } finally {
      setSubmitting(false)
    }
  }

  // ─── Isolated Hidden Iframe Printing (Rule 23) ───
  const handlePrintA4Iframe = () => {
    const printArea = document.getElementById("printable-area")
    if (!printArea) {
      alert("ไม่พบส่วนที่ต้องการพิมพ์")
      return
    }

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "794px"
    iframe.style.height = "1123px"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>พิมพ์เอกสาร ${printVoucherDetail?.header?.doc_code}-${printVoucherDetail?.header?.doc_no}</title>
          <style>
            @page { size: A4 portrait; margin: 8mm 10mm; }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            }
            body { margin: 0; padding: 0; background: #fff; color: #000; font-size: 11px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #333; padding: 4px 6px; }
            th { background-color: #f1f5f9; font-weight: bold; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-mono { font-family: monospace; }
            .font-bold { font-weight: bold; }
            .no-border td { border: none !important; }
            .summary-box { border: 1px solid #333; padding: 8px; margin-top: 8px; }
            .signatures { margin-top: 24px; page-break-inside: avoid; }
            .sig-col { width: 25%; text-align: center; vertical-align: top; border: 1px solid #444; padding: 10px 4px; }
          </style>
        </head>
        <body>
          ${printArea.innerHTML}
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        document.body.removeChild(iframe)
      }, 1000)
    }, 500)
  }

  // ─── Export Table to Excel ───
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "ICM110C",
      reportTitle: "ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง (Internal Stock Issue, Transfer & Adjustment)",
      params: {
        "รหัสเอกสาร": docCodeFilter || "ทั้งหมด",
        "คลังสินค้า": warehouseFilter || "ทั้งหมด",
        "งวด": periodFilter || "ทั้งหมด",
      },
      headers: [
        "รหัสเอกสาร",
        "ประเภทเอกสาร",
        "เลขที่เอกสาร",
        "วันที่เอกสาร",
        "งวด",
        "รหัสเคลื่อนไหว",
        "การเคลื่อนไหว",
        "คลังต้นทาง",
        "คลังปลายทาง",
        "จำนวนรายการ",
        "จำนวนรวม",
        "มูลค่ารวม",
        "คำอธิบาย",
        "สถานะ",
      ],
      rows: items.map(it => [
        it.doc_code,
        it.doc_code_name,
        it.doc_no,
        it.doc_date_formatted,
        it.period,
        it.movement_code,
        it.movement_name,
        it.from_whs_name || it.from_whs,
        it.to_whs_name || it.to_whs,
        it.item_count,
        it.total_qty,
        it.total_amount,
        it.description,
        it.status === "A" ? "Active" : "Inactive",
      ]),
    })
  }

  const activeDocName = DOC_TYPES.find(d => d.code === headerDocCode)?.name || headerDocCode

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* ─── 1. Compact Header (shrink-0) ─── */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 tracking-wide shrink-0">
              ICM110C
            </span>
            <div className="h-4 w-px bg-border shrink-0" />
            <h1 className="text-xs font-semibold text-foreground truncate">
              ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง
            </h1>
            <span className="text-[10px] text-muted-foreground hidden md:inline">
              (Internal Stock Adjustment, Issue & Transfer)
            </span>
            <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700 border-red-200 hidden sm:inline-flex">
              ISUZU
            </Badge>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={handleExportExcel}
              disabled={items.length === 0}
            >
              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
              <span>ส่งออก Excel</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => handleOpenPrintPreview()}
              disabled={!selectedRow}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
              <span>พิมพ์แบบฟอร์ม (F8)</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={fetchVouchers}
              title="รีเฟรช (F12)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* ─── 2. Balanced 2-Row Filter Bar (shrink-0) (Rule 20) ─── */}
      <div className="border-b bg-card/60 px-4 py-2 shrink-0 space-y-2 text-xs">
        {/* Row 1: Search + Date Range */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => handleFilterChange(setSearchQuery, e.target.value)}
              placeholder="ค้นหาเลขที่เอกสาร, รหัสสินค้า, เลขแชสซี, คำอธิบาย..."
              className="pl-8 h-7 text-xs bg-background"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] text-muted-foreground">ช่วงวันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={(val) => handleFilterChange(setDateFrom, val)}
              />
            </div>
            <span className="text-muted-foreground">-</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={(val) => handleFilterChange(setDateTo, val)}
              />
            </div>
            {(dateFrom || dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[10px] text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setDateFrom("")
                  setDateTo("")
                  setPage(1)
                }}
              >
                ล้างวันที่
              </Button>
            )}
          </div>
        </div>

        {/* Row 2: Doc Type + Warehouse Filter */}
        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-100 dark:border-slate-800/60 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">ประเภทเอกสาร:</span>
              <select
                value={docCodeFilter}
                onChange={(e) => handleFilterChange(setDocCodeFilter, e.target.value)}
                className="h-7 text-xs rounded border border-input bg-background px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
              >
                <option value="ALL">-- ทั้งหมด (211 - 222) --</option>
                {DOC_TYPES.map(d => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">คลังสินค้า:</span>
              <select
                value={warehouseFilter}
                onChange={(e) => handleFilterChange(setWarehouseFilter, e.target.value)}
                className="h-7 text-xs rounded border border-input bg-background px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
              >
                <option value="ALL">-- ทุกคลังสินค้า --</option>
                {warehouses.map(w => (
                  <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">งวด (MM/YY):</span>
              <Input
                value={periodFilter}
                onChange={(e) => handleFilterChange(setPeriodFilter, e.target.value)}
                placeholder="เช่น 10/26"
                className="w-20 h-7 text-xs text-center font-mono"
                maxLength={5}
              />
            </div>
          </div>

          {(docCodeFilter !== "ALL" || warehouseFilter !== "ALL" || searchQuery || dateFrom || dateTo || periodFilter) && (
            <Button
              variant="outline"
              size="sm"
              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground shrink-0"
              onClick={() => {
                setDocCodeFilter("ALL")
                setWarehouseFilter("ALL")
                setPeriodFilter("")
                setDateFrom("")
                setDateTo("")
                setSearchQuery("")
                setPage(1)
              }}
            >
              ล้างตัวกรองทั้งหมด
            </Button>
          )}
        </div>
      </div>

      {/* ─── 3. Subfile Table (flex-1 min-h-0 overflow-auto) (Rule 12 & 21) ─── */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="min-w-full">
          <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 border-b">
            <TableRow className="border-b hover:bg-transparent text-[11px]">
              <TableHead className="w-8 text-center px-1 font-semibold"></TableHead>
              <TableHead className="w-16 font-semibold">รหัส</TableHead>
              <TableHead className="w-24 font-semibold">เลขที่เอกสาร</TableHead>
              <TableHead className="w-20 font-semibold">วันที่</TableHead>
              <TableHead className="w-16 font-semibold">งวด</TableHead>
              <TableHead className="w-40 font-semibold">ประเภทการเคลื่อนไหว</TableHead>
              <TableHead className="w-24 font-semibold">คลังต้นทาง</TableHead>
              <TableHead className="w-24 font-semibold">คลังปลายทาง</TableHead>
              <TableHead className="w-16 text-right font-semibold">รายการ</TableHead>
              <TableHead className="w-20 text-right font-semibold">จำนวนรวม</TableHead>
              <TableHead className="w-28 text-right font-semibold">มูลค่ารวม (บาท)</TableHead>
              <TableHead className="font-semibold">คำอธิบาย / หมายเหตุ</TableHead>
              <TableHead className="w-16 text-center font-semibold">สถานะ</TableHead>
              <TableHead className="w-20 text-center font-semibold">จัดการ</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={14} className="text-center py-10 text-muted-foreground text-xs">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังโหลดข้อมูลเอกสาร ICM110...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={14} className="text-center py-10 text-muted-foreground text-xs">
                  ไม่พบรายการเอกสารตามเงื่อนไขที่ระบุ กดปุ่ม "เพิ่มเอกสารใหม่ (F1)" เพื่อสร้างรายการ
                </TableCell>
              </TableRow>
            ) : (
              items.map((row, idx) => {
                const isSelected = selectedRowIdx === idx
                return (
                  <TableRow
                    key={`${row.doc_code}-${row.doc_no}`}
                    onClick={() => {
                      setSelectedRowIdx(idx)
                      setSelectedRow(row)
                    }}
                    onDoubleClick={() => handleOpenEditWizard(row)}
                    className={cn(
                      "cursor-pointer text-xs border-b transition-colors select-none",
                      isSelected
                        ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                        : "hover:bg-muted/40"
                    )}
                    title="ดับเบิลคลิกเพื่อดู/แก้ไขรายละเอียดเอกสาร (Enter / F5)"
                  >
                    <TableCell className="text-center px-1 font-mono text-[10px] text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    <TableCell className="py-1.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1 py-0 h-4 font-mono font-bold",
                          row.doc_code === "211" && "bg-rose-50 text-rose-700 border-rose-200",
                          row.doc_code === "212" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                          row.doc_code === "213" && "bg-blue-50 text-blue-700 border-blue-200",
                          row.doc_code === "214" && "bg-amber-50 text-amber-700 border-amber-200",
                          row.doc_code === "221" && "bg-purple-50 text-purple-700 border-purple-200",
                          row.doc_code === "222" && "bg-indigo-50 text-indigo-700 border-indigo-200"
                        )}
                      >
                        {row.doc_code}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {row.doc_no}
                    </TableCell>
                    <TableCell className="py-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {row.doc_date_formatted}
                    </TableCell>
                    <TableCell className="py-1.5 font-mono text-[11px] text-muted-foreground">
                      {row.period}
                    </TableCell>
                    <TableCell className="py-1.5 truncate max-w-[160px]" title={row.movement_name}>
                      <span className="font-mono text-[10px] text-muted-foreground mr-1">[{row.movement_code}]</span>
                      <span>{row.movement_name || "-"}</span>
                    </TableCell>
                    <TableCell className="py-1.5 truncate max-w-[100px]" title={row.from_whs_name}>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{row.from_whs}</span>
                      {row.from_whs_name && <span className="text-[10px] text-muted-foreground ml-1">({row.from_whs_name})</span>}
                    </TableCell>
                    <TableCell className="py-1.5 truncate max-w-[100px]" title={row.to_whs_name}>
                      {row.to_whs ? (
                        <>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{row.to_whs}</span>
                          {row.to_whs_name && <span className="text-[10px] text-muted-foreground ml-1">({row.to_whs_name})</span>}
                        </>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="py-1.5 text-right font-mono">
                      {row.item_count}
                    </TableCell>
                    <TableCell className="py-1.5 text-right font-mono font-semibold">
                      {row.total_qty.toLocaleString()}
                    </TableCell>
                    <TableCell className="py-1.5 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                      {formatCurrency(row.total_amount)}
                    </TableCell>
                    <TableCell className="py-1.5 truncate max-w-[200px] text-muted-foreground" title={row.description}>
                      {row.description || row.remarks_1 || "-"}
                    </TableCell>
                    <TableCell className="py-1.5 text-center">
                      <Badge
                        variant={row.status === "A" ? "default" : "secondary"}
                        className={cn(
                          "text-[9px] px-1 py-0 h-3.5",
                          row.status === "A" ? "bg-emerald-600" : "bg-slate-400"
                        )}
                      >
                        {row.status === "A" ? "Active" : "Void"}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-1 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenPrintPreview(row)
                          }}
                          className="p-1 hover:bg-blue-100 rounded text-blue-600"
                          title="พิมพ์แบบฟอร์มเอกสาร (F8)"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEditWizard(row)
                          }}
                          className="p-1 hover:bg-slate-200 rounded text-slate-700"
                          title="ดู/แก้ไขรายละเอียดเอกสาร (Enter / F5)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ─── 4. Pinned Action & Pagination Footer Bar (shrink-0) (Rule 10 & 22) ─── */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40 text-xs">
          <div className="flex items-center gap-4 text-muted-foreground text-[11px]">
            <span>
              แสดง {items.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, totalCount)} จากทั้งหมด {totalCount} รายการ
            </span>
            <div className="h-3 w-px bg-border" />
            <span className="font-mono">จำนวนชิ้นรวมในหน้านี้: <strong className="text-foreground">{metrics.totalQty.toLocaleString()}</strong></span>
            <div className="h-3 w-px bg-border" />
            <span className="font-mono">มูลค่ารวมในหน้านี้: <strong className="text-rose-600">{formatCurrency(metrics.totalAmount)}</strong> บาท</span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              className="h-6 w-6"
              disabled={page <= 1}
              onClick={() => setPage(prev => Math.max(1, prev - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="text-[11px] font-mono px-2">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-6 w-6"
              disabled={page >= totalPages}
              onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Function Keys Bar */}
        <div className="flex items-center justify-between px-3 py-2 gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
              onClick={handleOpenNewWizard}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              <span>จัดทำเอกสารใหม่ (F1)</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => handleOpenEditWizard()}
              disabled={!selectedRow}
            >
              <Eye className="mr-1.5 h-3.5 w-3.5 text-slate-600" />
              <span>ดู/แก้ไข (F5)</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => handleOpenPrintPreview()}
              disabled={!selectedRow}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
              <span>พิมพ์เอกสาร (F8)</span>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            {/* Rule 10: ปุ่ม ออก (F3) ต้องอยู่มุมขวาสุดของ Footer Bar เสมอ */}
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => router.push("/inventory")}
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" />
              <span>ออก (F3)</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ─── 5. 4-Step Wizard Dialog for New Stock Voucher (SCRN01-04) ─── */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[92vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          {/* Fixed Wizard Header */}
          <div className="bg-slate-50 dark:bg-slate-900 border-b px-5 py-3 shrink-0">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                  ICM110C
                </span>
                <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isEditMode
                    ? `ตรวจสอบ/แก้ไขเอกสาร — ${activeDocName} เลขที่ ${editDocNo}`
                    : `บันทึกเอกสารรับ/เบิก/โอน สินค้าเข้าคลัง — ${activeDocName}`}
                </DialogTitle>
              </div>
              <Badge variant="outline" className="text-xs bg-white text-slate-700">
                งวดบัญชี: {headerPeriod}
              </Badge>
            </div>

            {/* Step Navigation Progress Indicator */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              {[
                { step: 1, title: "1. ข้อมูลหัวเอกสาร (SCRN01)", desc: "ประเภท, วันที่, คลัง" },
                { step: 2, title: "2. กรอกรายการสินค้า (SCRN03)", desc: "สินค้า, จำนวน, ต้นทุน" },
                { step: 3, title: `3. รายการย่อย (${wizardLines.length})`, desc: "ตรวจสอบ Subfile" },
                { step: 4, title: "4. สรุปยอดและยืนยัน (SCRN04)", desc: "ยืนยันบันทึกเอกสาร" },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setWizardStep(s.step)}
                  className={cn(
                    "text-left p-2 rounded border transition-all text-xs",
                    wizardStep === s.step
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                      : wizardStep > s.step
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 border-blue-200"
                      : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200"
                  )}
                >
                  <div className="font-bold truncate">{s.title}</div>
                  <div className={cn("text-[10px] truncate", wizardStep === s.step ? "text-blue-100" : "text-muted-foreground")}>
                    {s.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Internal Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 text-xs">
            {/* ─── STEP 1: Voucher Header (SCRN01 / SCRN02) ─── */}
            {wizardStep === 1 && (
              <div className="space-y-4 max-w-2xl mx-auto py-2">
                <div className="grid grid-cols-2 gap-4">
                  {/* Company Code (Rule 5: No isolated numbers, read-only dark red) */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      บริษัท
                    </label>
                    <Input
                      disabled
                      value="99 — บ.ระยองอีซูซุเซลส์ จก."
                      className="text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Branch Code (Rule 5: No isolated numbers) */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      สาขา
                    </label>
                    <select
                      value={headerBranchCode}
                      onChange={(e) => setHeaderBranchCode(e.target.value)}
                      className="w-full h-9 rounded border border-input bg-background px-3 py-1 text-xs font-semibold focus:ring-1 focus:ring-blue-500"
                    >
                      {branches.map(b => (
                        <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Document Type Selection */}
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    ประเภทเอกสาร (Document Code)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {DOC_TYPES.map(d => (
                      <div
                        key={d.code}
                        onClick={() => {
                          if (!isEditMode) handleDocCodeChange(d.code)
                        }}
                        className={cn(
                          "border rounded-md p-2.5 transition-all text-xs",
                          !isEditMode && "cursor-pointer",
                          headerDocCode === d.code
                            ? "border-blue-600 bg-blue-50/70 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200 ring-1 ring-blue-500"
                            : isEditMode
                            ? "border-slate-200 bg-slate-50 opacity-50 dark:border-slate-800"
                            : "border-slate-200 hover:bg-slate-50 dark:border-slate-800"
                        )}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{d.code}</span>
                          {headerDocCode === d.code && <Check className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                        <div className="text-[11px] font-medium truncate mt-0.5">{d.name.split("—")[1]?.trim()}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">{d.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  {/* Document Date */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      วันที่เอกสาร
                    </label>
                    <AS400DatePicker
                      value={headerDocDate}
                      onChange={setHeaderDocDate}
                      disabled={isEditMode}
                    />
                  </div>

                  {/* Period (MM/YY) */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      งวดบัญชี (MM/YY)
                    </label>
                    <Input
                      value={headerPeriod}
                      onChange={(e) => setHeaderPeriod(e.target.value)}
                      className="font-mono text-center"
                      maxLength={5}
                      disabled={isEditMode}
                    />
                  </div>

                  {/* Document Number (Auto or Edit) */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      เลขที่เอกสาร
                    </label>
                    <Input
                      disabled
                      value={isEditMode ? String(editDocNo) : "รันอัตโนมัติ (BIKNB1)"}
                      className={cn(
                        "bg-slate-50",
                        isEditMode
                          ? "font-mono font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          : "text-slate-500 italic"
                      )}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* From Warehouse */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      คลังต้นทาง (From Warehouse)
                    </label>
                    <select
                      disabled={isEditMode}
                      value={headerFromWhs}
                      onChange={(e) => {
                        setHeaderFromWhs(e.target.value)
                        setLineFromWhs(e.target.value)
                      }}
                      className="w-full h-9 rounded border border-input bg-background px-3 py-1 text-xs font-semibold focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:opacity-60"
                    >
                      {warehouses.map(w => (
                        <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* To Warehouse (Required for transfers / returns) */}
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      คลังปลายทาง (To Warehouse)
                      {headerDocCode === "211" || headerDocCode === "214" ? (
                        <span className="ml-1.5 text-[10px] font-normal text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border">
                          ไม่ต้องระบุ (ใช้เฉพาะใบโอนย้าย 221/222)
                        </span>
                      ) : null}
                    </label>
                    <select
                      disabled={isEditMode || headerDocCode === "211" || headerDocCode === "214"}
                      value={headerToWhs}
                      onChange={(e) => {
                        setHeaderToWhs(e.target.value)
                        setLineToWhs(e.target.value)
                      }}
                      className="w-full h-9 rounded border border-input bg-background px-3 py-1 text-xs font-semibold focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:opacity-60"
                    >
                      <option value="">
                        {headerDocCode === "211" || headerDocCode === "214"
                          ? "— ไม่ต้องระบุ (สำหรับใบเบิก / ปรับปรุงยอด) —"
                          : "-- ไม่ระบุ --"}
                      </option>
                      {warehouses.map(w => (
                        <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Description / Remarks */}
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    คำอธิบายรายการเอกสาร
                  </label>
                  <Input
                    value={headerDescription}
                    onChange={(e) => setHeaderDescription(e.target.value)}
                    maxLength={30}
                    placeholder=""
                  />
                  {/* Quick Remarks Chips */}
                  <div className="flex items-center gap-1.5 flex-wrap mt-2">
                    <span className="text-[10px] text-muted-foreground mr-1">ข้อความด่วน:</span>
                    {COMMON_REMARKS_CHIPS.slice(0, 4).map(chip => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setHeaderDescription(chip)}
                        className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-900 text-slate-700 dark:text-slate-300 border border-slate-200 transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 2: Line Item Form (SCRN03) ─── */}
            {wizardStep === 2 && (
              <div className="space-y-4 max-w-3xl mx-auto py-1">
                <form onSubmit={handleSaveLine} className="space-y-3">
                  <div className="bg-slate-50 dark:bg-slate-900 border rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between border-b pb-2 mb-2">
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Package className="w-4 h-4 text-blue-600" />
                        {editingLineId ? "แก้ไขรายการสินค้า" : "กรอกรายการสินค้าใหม่ (SCRN03)"}
                      </span>
                      {editingLineId && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 text-[10px]"
                          onClick={() => resetLineForm()}
                        >
                          ยกเลิกการแก้ไข
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      {/* Movement Code */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          รหัสการเคลื่อนไหว (Movement)
                        </label>
                        <select
                          value={lineMovCode}
                          onChange={(e) => setLineMovCode(e.target.value)}
                          className="w-full h-8 rounded border border-input bg-background px-2 text-xs font-semibold focus:ring-1 focus:ring-blue-500"
                        >
                          {movements.map(m => (
                            <option key={m.code} value={m.code}>{m.code} — {m.name}</option>
                          ))}
                        </select>
                      </div>

                      {/* From WH */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          คลังต้นทาง
                        </label>
                        <select
                          value={lineFromWhs}
                          onChange={(e) => setLineFromWhs(e.target.value)}
                          className="w-full h-8 rounded border border-input bg-background px-2 text-xs font-semibold focus:ring-1 focus:ring-blue-500"
                        >
                          {warehouses.map(w => (
                            <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                          ))}
                        </select>
                      </div>

                      {/* To WH */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          คลังปลายทาง
                        </label>
                        <select
                          disabled={headerDocCode === "211" || headerDocCode === "214"}
                          value={lineToWhs}
                          onChange={(e) => setLineToWhs(e.target.value)}
                          className="w-full h-8 rounded border border-input bg-background px-2 text-xs font-semibold focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:opacity-60"
                        >
                          <option value="">
                            {headerDocCode === "211" || headerDocCode === "214"
                              ? "— ไม่ต้องระบุ —"
                              : "-- ไม่ระบุ --"}
                          </option>
                          {warehouses.map(w => (
                            <option key={w.code} value={w.code}>{w.code} — {w.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      {/* Product Code with F4 Lookup Button & onBlur Auto-fill */}
                      <div className="col-span-1">
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          รหัสสินค้า (F4 ค้นหา)
                        </label>
                        <div className="flex items-center gap-1">
                          <Input
                            value={lineItemCode}
                            onChange={(e) => setLineItemCode(e.target.value)}
                            onBlur={(e) => handleProductBlur(e.target.value)}
                            className="font-mono h-8 text-xs font-bold"
                            maxLength={20}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 px-2 shrink-0 bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200"
                            onClick={handleOpenF4Product}
                            title="ค้นหาสินค้า (F4)"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Product Name (Locked Read-only dark red Rule 5) */}
                      <div className="col-span-2">
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          ชื่อสินค้า (ดึงจากทะเบียน)
                        </label>
                        <Input
                          disabled
                          value={lineItemName}
                          className="h-8 text-xs text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      {/* Serial / Chassis with F4 Serial button */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          เลขแชสซี / ซีเรียล <span className="text-[10px] font-normal text-muted-foreground">(ถ้ามี / F4 ค้นหา)</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <Input
                            value={lineSerialNo}
                            onChange={(e) => setLineSerialNo(e.target.value)}
                            onBlur={(e) => handleSerialBlur(e.target.value)}
                            className="font-mono h-8 text-xs"
                            maxLength={20}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 px-2 shrink-0 bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200"
                            onClick={handleOpenF4Serial}
                            title="ค้นหาเลขแชสซี/ซีเรียล (F4)"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Engine No */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          เลขเครื่องยนต์ <span className="text-[10px] font-normal text-muted-foreground">(ถ้ามี / ไม่บังคับ)</span>
                        </label>
                        <Input
                          value={lineEngineNo}
                          onChange={(e) => setLineEngineNo(e.target.value)}
                          className="font-mono h-8 text-xs"
                          maxLength={20}
                        />
                      </div>

                      {/* Color Code */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          รหัสสี
                        </label>
                        <Input
                          value={lineColorCode}
                          onChange={(e) => setLineColorCode(e.target.value)}
                          className="font-mono h-8 text-xs uppercase"
                          maxLength={4}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-3">
                      {/* Qty */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          จำนวน
                        </label>
                        <Input
                          type="number"
                          value={lineQty}
                          onChange={(e) => setLineQty(Number(e.target.value))}
                          onFocus={(e) => e.target.select()}
                          className="font-mono h-8 text-xs text-right font-bold"
                          min={1}
                        />
                      </div>

                      {/* Unit */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          หน่วยนับ
                        </label>
                        <Input
                          value={lineUnit}
                          onChange={(e) => setLineUnit(e.target.value)}
                          className="h-8 text-xs text-center"
                          maxLength={7}
                        />
                      </div>

                      {/* Unit Cost */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          ต้นทุนต่อหน่วย (บาท)
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          value={lineUnitCost}
                          onChange={(e) => setLineUnitCost(Number(e.target.value))}
                          onFocus={(e) => e.target.select()}
                          className="font-mono h-8 text-xs text-right font-semibold"
                        />
                      </div>

                      {/* Total Amount (Auto-calculated) */}
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          ยอดรวมเงิน (บาท)
                        </label>
                        <Input
                          disabled
                          value={formatCurrency(lineQty * lineUnitCost)}
                          className="font-mono h-8 text-xs text-right font-bold text-rose-600 bg-slate-50"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          หมายเหตุ 1
                        </label>
                        <Input
                          value={lineRemarks1}
                          onChange={(e) => setLineRemarks1(e.target.value)}
                          className="h-8 text-xs"
                          maxLength={30}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                          หมายเหตุ 2
                        </label>
                        <Input
                          value={lineRemarks2}
                          onChange={(e) => setLineRemarks2(e.target.value)}
                          className="h-8 text-xs"
                          maxLength={30}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t">
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <span>💡 กรอกเสร็จแล้วกด</span>
                        <strong className="text-blue-700 dark:text-blue-400 font-mono">Enter</strong>
                        <span>หรือคลิกปุ่ม</span>
                        <strong className="text-blue-700 dark:text-blue-400">"ถัดไป"</strong>
                        <span>ด้านล่าง เพื่อนำรายการลงเอกสาร</span>
                      </div>
                      <Button
                        type="submit"
                        size="sm"
                        className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        {editingLineId ? "บันทึกการแก้ไขรายการ" : "เพิ่มรายการลงเอกสาร (Enter)"}
                      </Button>
                    </div>
                  </div>
                </form>

                {/* Subfile Preview in Step 2 */}
                {wizardLines.length > 0 && (
                  <div className="border rounded-lg p-3 bg-white dark:bg-slate-900">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-slate-700">รายการในเอกสารขณะนี้ ({wizardLines.length} รายการ)</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 text-[11px] text-blue-600"
                        onClick={() => setWizardStep(3)}
                      >
                        ดูตารางเต็มและไปต่อขั้นตอนที่ 3 ➔
                      </Button>
                    </div>
                    <div className="max-h-40 overflow-y-auto border rounded">
                      <Table className="text-[11px]">
                        <TableHeader className="bg-slate-50 sticky top-0">
                          <TableRow>
                            <TableHead className="w-10">ลำดับ</TableHead>
                            <TableHead>รหัสสินค้า</TableHead>
                            <TableHead>ชื่อสินค้า</TableHead>
                            <TableHead className="text-right">จำนวน</TableHead>
                            <TableHead className="text-right">ยอดรวม (บาท)</TableHead>
                            <TableHead className="w-16 text-center">จัดการ</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {wizardLines.map((l, i) => (
                            <TableRow key={l.id}>
                              <TableCell className="font-mono text-center">{i + 1}</TableCell>
                              <TableCell className="font-mono font-bold">{l.item_code}</TableCell>
                              <TableCell className="truncate max-w-[200px]">{l.item_name}</TableCell>
                              <TableCell className="text-right font-mono font-semibold">{l.qty.toLocaleString()} {l.unit}</TableCell>
                              <TableCell className="text-right font-mono font-bold text-rose-600">{formatCurrency(l.total_amount)}</TableCell>
                              <TableCell className="text-center">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLine(l.id)}
                                  className="text-red-500 hover:text-red-700 p-0.5"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── STEP 3: Full Subfile Grid Review (SFL03) ─── */}
            {wizardStep === 3 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
                    รายการสินค้าที่บรรจุในเอกสาร ({wizardLines.length} รายการ)
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      resetLineForm()
                      setWizardStep(2)
                    }}
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    เพิ่มสินค้าเพิ่ม
                  </Button>
                </div>

                <div className="border rounded-lg overflow-hidden max-h-[360px] overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                      <TableRow className="text-[11px]">
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="w-20">รหัสเคลื่อนไหว</TableHead>
                        <TableHead className="w-24">คลัง (ต้น ➔ ปลาย)</TableHead>
                        <TableHead className="w-28">รหัสสินค้า</TableHead>
                        <TableHead>ชื่อสินค้า</TableHead>
                        <TableHead className="w-24">เลขแชสซี/ซีเรียล</TableHead>
                        <TableHead className="w-16 text-right">จำนวน</TableHead>
                        <TableHead className="w-16 text-center">หน่วย</TableHead>
                        <TableHead className="w-24 text-right">ต้นทุน/หน่วย</TableHead>
                        <TableHead className="w-28 text-right">ยอดรวม (บาท)</TableHead>
                        <TableHead className="w-16 text-center">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {wizardLines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={11} className="text-center py-8 text-muted-foreground text-xs">
                            ยังไม่มีรายการสินค้าในเอกสาร กรุณากดปุ่ม "เพิ่มสินค้าเพิ่ม"
                          </TableCell>
                        </TableRow>
                      ) : (
                        wizardLines.map((l, i) => (
                          <TableRow key={l.id} className="hover:bg-slate-50 border-b">
                            <TableCell className="text-center font-mono text-[11px]">{i + 1}</TableCell>
                            <TableCell className="font-mono text-[11px]">
                              <span className="font-bold">[{l.movement_code}]</span>
                            </TableCell>
                            <TableCell className="font-mono text-[11px]">
                              {l.from_whs} {l.to_whs ? `➔ ${l.to_whs}` : ""}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{l.item_code}</TableCell>
                            <TableCell className="truncate max-w-[180px]" title={l.item_name}>{l.item_name}</TableCell>
                            <TableCell className="font-mono text-[10px] truncate max-w-[100px]">{l.serial_no || "-"}</TableCell>
                            <TableCell className="text-right font-mono font-semibold">{l.qty.toLocaleString()}</TableCell>
                            <TableCell className="text-center text-[11px]">{l.unit}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(l.unit_cost)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-rose-600">{formatCurrency(l.total_amount)}</TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleEditLine(l)}
                                  className="p-1 hover:bg-slate-100 rounded text-slate-600"
                                  title="แก้ไขรายการ"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLine(l.id)}
                                  className="p-1 hover:bg-red-50 rounded text-red-600"
                                  title="ลบรายการ"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Subfile Summary Metrics */}
                <div className="bg-slate-50 dark:bg-slate-900 border rounded-lg p-3 flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    รวมทั้งสิ้น: <strong className="text-slate-800 dark:text-slate-200">{wizardLines.length}</strong> รายการ |
                    จำนวนรวม: <strong className="text-slate-800 dark:text-slate-200">{wizardLines.reduce((acc, l) => acc + l.qty, 0).toLocaleString()}</strong> ชิ้น
                  </div>
                  <div className="text-xs font-mono">
                    มูลค่าสุทธิรวม: <strong className="text-rose-600 text-sm font-bold">{formatCurrency(wizardLines.reduce((acc, l) => acc + l.total_amount, 0))}</strong> บาท
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 4: Summary & Confirmation (SCRN04) ─── */}
            {wizardStep === 4 && (
              <div className="space-y-4 max-w-2xl mx-auto py-2">
                <div className="border rounded-lg p-4 bg-slate-50/80 dark:bg-slate-900/60 space-y-3">
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 flex items-center justify-between">
                    <span>สรุปข้อมูลเอกสารก่อนยืนยัน</span>
                    <Badge variant="outline" className="bg-blue-100 text-blue-800">
                      {headerDocCode} — {DOC_TYPES.find(d => d.code === headerDocCode)?.name.split("—")[1]?.trim()}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-muted-foreground">บริษัท:</span>{" "}
                      <strong>99 — บ.ระยองอีซูซุเซลส์ จก.</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">สาขา:</span>{" "}
                      <strong>{headerBranchCode} — {branches.find(b => b.code === headerBranchCode)?.name || "สำนักงานใหญ่"}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">วันที่เอกสาร:</span>{" "}
                      <strong className="font-mono">{headerDocDate}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">งวดบัญชี:</span>{" "}
                      <strong className="font-mono">{headerPeriod}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">คลังต้นทาง:</span>{" "}
                      <strong>{headerFromWhs} ({warehouses.find(w => w.code === headerFromWhs)?.name || headerFromWhs})</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">คลังปลายทาง:</span>{" "}
                      <strong>{headerToWhs ? `${headerToWhs} (${warehouses.find(w => w.code === headerToWhs)?.name || headerToWhs})` : "-"}</strong>
                    </div>
                  </div>

                  {headerDescription && (
                    <div className="text-xs pt-1 border-t">
                      <span className="text-muted-foreground">คำอธิบายเอกสาร:</span>{" "}
                      <span>{headerDescription}</span>
                    </div>
                  )}
                </div>

                {/* Totals Card */}
                <div className="border border-blue-200 bg-blue-50/50 dark:bg-blue-950/20 rounded-lg p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">สรุปยอดรวมรายการสินค้า</div>
                    <div className="text-sm font-bold text-blue-900 dark:text-blue-100 mt-0.5">
                      {wizardLines.length} รายการ (จำนวน {wizardLines.reduce((acc, l) => acc + l.qty, 0).toLocaleString()} ชิ้น)
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[11px] text-muted-foreground">มูลค่ารวมสุทธิทั้งสิ้น</div>
                    <div className="text-lg font-bold text-rose-600">
                      {formatCurrency(wizardLines.reduce((acc, l) => acc + l.total_amount, 0))} บาท
                    </div>
                  </div>
                </div>

                {/* 4-Column Signature Preview (ICM111P) */}
                <div className="border rounded-lg p-3 bg-white dark:bg-slate-900">
                  <div className="text-[11px] text-muted-foreground mb-2 text-center">
                    การลงนามอนุมัติตามพิมพ์เขียว AS/400 (ICM111P)
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
                    <div className="border rounded p-2">
                      <div className="font-semibold text-slate-700">ผู้ขอเบิก/จัดทำ</div>
                      <div className="h-8 border-b border-dashed border-slate-300 my-2" />
                      <div className="text-muted-foreground">( .................... )</div>
                    </div>
                    <div className="border rounded p-2">
                      <div className="font-semibold text-slate-700">ผู้จ่ายของ/คลัง</div>
                      <div className="h-8 border-b border-dashed border-slate-300 my-2" />
                      <div className="text-muted-foreground">( .................... )</div>
                    </div>
                    <div className="border rounded p-2">
                      <div className="font-semibold text-slate-700">ผู้รับสินค้า/ตรวจ</div>
                      <div className="h-8 border-b border-dashed border-slate-300 my-2" />
                      <div className="text-muted-foreground">( .................... )</div>
                    </div>
                    <div className="border rounded p-2">
                      <div className="font-semibold text-slate-700">ผู้อนุมัติ</div>
                      <div className="h-8 border-b border-dashed border-slate-300 my-2" />
                      <div className="text-muted-foreground">( .................... )</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fixed Wizard Footer */}
          <div className="bg-slate-50 dark:bg-slate-900 border-t px-5 py-3 shrink-0 flex items-center justify-between">
            <div>
              {wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setWizardStep(prev => prev - 1)}
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  ย้อนกลับ
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setWizardOpen(false)}
              >
                ยกเลิก (F12)
              </Button>

              {wizardStep < 4 ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
                  onClick={() => {
                    if (wizardStep === 2) {
                      // If user entered product info in inputs, auto-save it to lines!
                      if (lineItemCode.trim()) {
                        const ok = autoAddCurrentLineIfFilled()
                        if (!ok) return
                        setWizardStep(3)
                        return
                      }
                      if (wizardLines.length === 0) {
                        alert("กรุณาเลือกรหัสสินค้าและเพิ่มรายการสินค้าอย่างน้อย 1 รายการ")
                        return
                      }
                    }
                    setWizardStep(prev => prev + 1)
                  }}
                >
                  ถัดไป (ขั้นตอนที่ {wizardStep + 1}) ➔
                </Button>
              ) : isEditMode ? (
                <div className="flex items-center gap-2">
                  {editVoucherStatus === "A" && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="h-8 text-xs font-semibold"
                      disabled={submitting}
                      onClick={handleVoidVoucher}
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1" />
                      ยกเลิกเอกสารนี้ (Void)
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                    onClick={() => {
                      setWizardOpen(false)
                      handleOpenPrintPreview({
                        doc_code: headerDocCode,
                        doc_no: editDocNo!,
                        company_code: headerCompanyCode,
                        branch_code: headerBranchCode,
                      } as any)
                    }}
                  >
                    <Printer className="w-3.5 h-3.5 mr-1" />
                    พิมพ์แบบฟอร์ม (F8)
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  disabled={submitting}
                  onClick={handleSubmitVoucher}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  {submitting ? "กำลังบันทึกข้อมูล..." : "ยืนยันและบันทึกเอกสาร (F9)"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── 6. Printable Voucher Dialog (ICM111P Official A4) ─── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent
          showClose={false}
          className="max-w-4xl max-h-[95vh] flex flex-col overflow-hidden p-0 gap-0"
        >
          {/* Print Toolbar */}
          <div className="bg-slate-800 text-white px-5 py-2.5 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-blue-400" />
              <DialogTitle className="text-xs font-semibold text-white">
                ตัวอย่างพิมพ์แบบฟอร์มเอกสาร (ICM111P) — {printVoucherDetail?.header?.doc_code_name}
              </DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="h-7 text-xs bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                onClick={handlePrintA4Iframe}
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์เอกสาร A4
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs border-slate-600 text-slate-300 hover:bg-slate-700 hover:text-white"
                onClick={() => setPrintModalOpen(false)}
              >
                ปิด (F3)
              </Button>
            </div>
          </div>

          {/* Paper View Container */}
          <div className="flex-1 overflow-y-auto bg-slate-200 p-6 flex justify-center">
            {printLoading ? (
              <div className="flex items-center justify-center p-12 text-xs text-muted-foreground">
                <RefreshCw className="w-5 h-5 animate-spin mr-2 text-blue-600" />
                กำลังเตรียมข้อมูลเอกสาร...
              </div>
            ) : printVoucherDetail ? (
              <div
                id="printable-area"
                className="bg-white text-slate-900 w-[794px] min-h-[1050px] p-8 shadow-2xl flex flex-col justify-between text-xs"
              >
                <div>
                  {/* Top Company Header */}
                  <div className="border-b-2 border-slate-900 pb-3 mb-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-base font-bold tracking-tight">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          สำนักงานใหญ่ 99 หมู่ 1 ถ.สุขุมวิท ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000
                        </div>
                        <div className="text-[11px] text-slate-500">เลขประจำตัวผู้เสียภาษี: 0215536000085</div>
                      </div>
                      <div className="text-right">
                        <div className="border-2 border-slate-900 px-3 py-1 font-bold text-sm bg-slate-50">
                          {printVoucherDetail.header.doc_code_name}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1 font-mono">
                          รหัสเอกสาร: {printVoucherDetail.header.doc_code}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Header Meta Box */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-400 p-3 bg-slate-50/50 mb-4 rounded">
                    <div className="space-y-1">
                      <div><span className="text-slate-500">เลขที่เอกสาร:</span> <strong className="font-mono text-sm">{printVoucherDetail.header.doc_code}-{printVoucherDetail.header.doc_no}</strong></div>
                      <div><span className="text-slate-500">วันที่เอกสาร:</span> <strong className="font-mono">{printVoucherDetail.header.doc_date_formatted}</strong></div>
                      <div><span className="text-slate-500">งวดบัญชี:</span> <strong className="font-mono">{printVoucherDetail.header.period}</strong></div>
                    </div>
                    <div className="space-y-1">
                      <div><span className="text-slate-500">การเคลื่อนไหว:</span> <strong>[{printVoucherDetail.header.movement_code}] {printVoucherDetail.header.movement_name}</strong></div>
                      <div><span className="text-slate-500">คลังต้นทาง:</span> <strong>{printVoucherDetail.header.from_whs} {printVoucherDetail.header.from_whs_name ? `(${printVoucherDetail.header.from_whs_name})` : ""}</strong></div>
                      {printVoucherDetail.header.to_whs && (
                        <div><span className="text-slate-500">คลังปลายทาง:</span> <strong>{printVoucherDetail.header.to_whs} {printVoucherDetail.header.to_whs_name ? `(${printVoucherDetail.header.to_whs_name})` : ""}</strong></div>
                      )}
                    </div>
                  </div>

                  {printVoucherDetail.header.description && (
                    <div className="mb-3 text-[11px] text-slate-700 bg-slate-50 p-2 border rounded">
                      <strong>หมายเหตุ/คำอธิบาย:</strong> {printVoucherDetail.header.description}
                    </div>
                  )}

                  {/* Line Items Table */}
                  <table className="w-full border-collapse border border-slate-400 text-xs mb-4">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-400 text-[11px]">
                        <th className="border border-slate-400 p-1.5 w-10 text-center">ลำดับ</th>
                        <th className="border border-slate-400 p-1.5 w-24">รหัสสินค้า</th>
                        <th className="border border-slate-400 p-1.5">รายการสินค้า / รายละเอียด</th>
                        <th className="border border-slate-400 p-1.5 w-24">แชสซี / ซีเรียล</th>
                        <th className="border border-slate-400 p-1.5 w-16 text-right">จำนวน</th>
                        <th className="border border-slate-400 p-1.5 w-14 text-center">หน่วย</th>
                        <th className="border border-slate-400 p-1.5 w-24 text-right">ราคา/หน่วย</th>
                        <th className="border border-slate-400 p-1.5 w-28 text-right">จำนวนเงิน (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {printVoucherDetail.items.map((it: ICM110LineItem, idx: number) => (
                        <tr key={idx} className="border-b border-slate-300">
                          <td className="border border-slate-300 p-1.5 text-center font-mono">{idx + 1}</td>
                          <td className="border border-slate-300 p-1.5 font-mono font-bold">{it.item_code}</td>
                          <td className="border border-slate-300 p-1.5">
                            <div className="font-semibold">{it.item_name}</div>
                            {it.remarks_1 && <div className="text-[10px] text-slate-500">{it.remarks_1}</div>}
                          </td>
                          <td className="border border-slate-300 p-1.5 font-mono text-[10px]">{it.serial_no || "-"}</td>
                          <td className="border border-slate-300 p-1.5 text-right font-mono font-semibold">{it.qty.toLocaleString()}</td>
                          <td className="border border-slate-300 p-1.5 text-center">{it.unit || "ชิ้น"}</td>
                          <td className="border border-slate-300 p-1.5 text-right font-mono">{formatCurrency(it.unit_cost)}</td>
                          <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">{formatCurrency(it.total_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 font-bold border-t-2 border-slate-400">
                        <td colSpan={4} className="border border-slate-400 p-2 text-right">
                          รวมยอดเงินทั้งสิ้น:
                        </td>
                        <td className="border border-slate-400 p-2 text-right font-mono">
                          {printVoucherDetail.header.total_qty.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 p-2 text-center">ชิ้น</td>
                        <td className="border border-slate-400 p-2"></td>
                        <td className="border border-slate-400 p-2 text-right font-mono text-sm text-slate-900">
                          {formatCurrency(printVoucherDetail.header.total_amount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Thai Baht Text Box */}
                  <div className="border border-slate-400 p-2 bg-slate-50 font-semibold mb-6 flex justify-between text-xs">
                    <span>( ตัวอักษร: )</span>
                    <span className="font-bold text-slate-800">
                      {thaiBahtText(printVoucherDetail.header.total_amount)}
                    </span>
                  </div>
                </div>

                {/* 4-Column Official Signatures (ICM111P) */}
                <div className="pt-4 border-t border-slate-400 signatures">
                  <div className="grid grid-cols-4 gap-3 text-center text-xs">
                    <div className="border border-slate-400 p-3 rounded">
                      <div className="font-bold text-slate-800">ผู้ขอเบิก / ผู้จัดทำ</div>
                      <div className="h-10 border-b border-dashed border-slate-400 my-3" />
                      <div className="text-[11px] text-slate-600">( ........................................ )</div>
                      <div className="text-[10px] text-slate-500 mt-1">วันที่ ....../......'......</div>
                    </div>
                    <div className="border border-slate-400 p-3 rounded">
                      <div className="font-bold text-slate-800">ผู้จ่ายของ / คลังสินค้า</div>
                      <div className="h-10 border-b border-dashed border-slate-400 my-3" />
                      <div className="text-[11px] text-slate-600">( ........................................ )</div>
                      <div className="text-[10px] text-slate-500 mt-1">วันที่ ....../......'......</div>
                    </div>
                    <div className="border border-slate-400 p-3 rounded">
                      <div className="font-bold text-slate-800">ผู้รับสินค้า / ตรวจสอบ</div>
                      <div className="h-10 border-b border-dashed border-slate-400 my-3" />
                      <div className="text-[11px] text-slate-600">( ........................................ )</div>
                      <div className="text-[10px] text-slate-500 mt-1">วันที่ ....../......'......</div>
                    </div>
                    <div className="border border-slate-400 p-3 rounded">
                      <div className="font-bold text-slate-800">ผู้มีอำนาจอนุมัติ</div>
                      <div className="h-10 border-b border-dashed border-slate-400 my-3" />
                      <div className="text-[11px] text-slate-600">( ........................................ )</div>
                      <div className="text-[10px] text-slate-500 mt-1">วันที่ ....../......'......</div>
                    </div>
                  </div>
                  <div className="text-[9px] text-slate-400 text-right mt-3 font-mono">
                    Report Reference: HTLLIB/ICM111P | Printed Date: {getTodayDateFormatted()}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── 7. F4 Product Lookup Modal (CTLPRD / SFLPRD) ─── */}
      <Dialog open={f4ProductOpen} onOpenChange={setF4ProductOpen}>
        <DialogContent
          showClose={false}
          className="max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden"
        >
          <div className="bg-slate-800 text-white px-4 py-2.5 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-400" />
              <DialogTitle className="text-xs font-semibold text-white">
                ค้นหารหัสสินค้า (CTLPRD / SFLPRD)
              </DialogTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-[11px] border-slate-600 text-slate-300"
              onClick={() => setF4ProductOpen(false)}
            >
              ปิด (F3)
            </Button>
          </div>

          <div className="p-3 border-b bg-slate-50">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={f4ProductSearch}
                onChange={(e) => handleSearchF4Products(e.target.value)}
                placeholder="พิมพ์รหัสสินค้า หรือ ชื่อสินค้าเพื่อค้นหา..."
                className="pl-8 h-8 text-xs bg-white"
                autoFocus
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {f4ProductLoading ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-blue-600" />
                กำลังค้นหาสินค้า...
              </div>
            ) : f4ProductList.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                ไม่พบสินค้าที่ตรงกับคำค้นหา
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 sticky top-0">
                  <TableRow className="text-[11px]">
                    <TableHead className="w-32">รหัสสินค้า</TableHead>
                    <TableHead>ชื่อสินค้า</TableHead>
                    <TableHead className="w-16 text-center">หน่วย</TableHead>
                    <TableHead className="w-20 text-right">คงเหลือ</TableHead>
                    <TableHead className="w-24 text-right">ต้นทุนมาตรฐาน</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {f4ProductList.map(p => (
                    <TableRow
                      key={p.item_code}
                      onClick={() => handleSelectF4Product(p)}
                      className="cursor-pointer hover:bg-blue-50/80 border-b"
                    >
                      <TableCell className="font-mono font-bold text-blue-700">{p.item_code}</TableCell>
                      <TableCell>{p.item_name}</TableCell>
                      <TableCell className="text-center text-muted-foreground">{p.unit}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{p.on_hand_qty.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-mono text-slate-700">{formatCurrency(p.standard_cost)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── 8. F4 Serial Lookup Modal (CTLSER / SFLSER) ─── */}
      <Dialog open={f4SerialOpen} onOpenChange={setF4SerialOpen}>
        <DialogContent
          showClose={false}
          className="max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden"
        >
          <div className="bg-slate-800 text-white px-4 py-2.5 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              <DialogTitle className="text-xs font-semibold text-white">
                ค้นหาหมายเลขซีเรียล / แชสซี (CTLSER / SFLSER)
              </DialogTitle>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-[11px] border-slate-600 text-slate-300"
              onClick={() => setF4SerialOpen(false)}
            >
              ปิด (F3)
            </Button>
          </div>

          <div className="p-3 border-b bg-slate-50">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={f4SerialSearch}
                onChange={(e) => handleSearchF4Serials(e.target.value)}
                placeholder="พิมพ์หมายเลขแชสซี, ซีเรียล, หรือ เลขเครื่องยนต์..."
                className="pl-8 h-8 text-xs bg-white"
                autoFocus
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {f4SerialLoading ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-purple-600" />
                กำลังค้นหาซีเรียล/แชสซี...
              </div>
            ) : f4SerialList.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                ไม่พบข้อมูลซีเรียลที่ตรงกับคำค้นหา
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 sticky top-0">
                  <TableRow className="text-[11px]">
                    <TableHead className="w-36">เลขแชสซี / ซีเรียล</TableHead>
                    <TableHead className="w-24">รหัสสินค้า</TableHead>
                    <TableHead>ชื่อสินค้า</TableHead>
                    <TableHead className="w-16">คลัง</TableHead>
                    <TableHead className="w-20 text-right">ต้นทุน (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {f4SerialList.map(s => (
                    <TableRow
                      key={s.serial_no}
                      onClick={() => handleSelectF4Serial(s)}
                      className="cursor-pointer hover:bg-purple-50/80 border-b"
                    >
                      <TableCell className="font-mono font-bold text-purple-700">{s.serial_no}</TableCell>
                      <TableCell className="font-mono text-muted-foreground">{s.item_code}</TableCell>
                      <TableCell className="truncate max-w-[150px]">{s.item_name}</TableCell>
                      <TableCell className="font-mono text-slate-700">{s.current_whs}</TableCell>
                      <TableCell className="text-right font-mono text-slate-700">{formatCurrency(s.unit_cost)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
