"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, FileSpreadsheet,
  ChevronLeft, ChevronRight, Plus, Calendar,
  Building2, Warehouse, Car, CheckCircle2,
  AlertCircle, X, ExternalLink, ArrowRight, Eye, Trash2, Truck,
  ArrowLeftRight, Check, LogOut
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
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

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

const COMMON_REMARKS_CHIPS = [
  "สมุดรับประกันและเครื่องมือ ครบชุด",
  "โอนไปสาขาเพื่อรอส่งมอบลูกค้า",
  "โอนสต็อกรถยนต์จัดแสดงโชว์รูม",
  "โอนเปลี่ยนคลังจัดเก็บภายใน",
  "ตรวจสภาพรถและอุปกรณ์เรียบร้อย",
]

interface BranchTransferItem {
  status: string | null
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string | null
  color_code: string | null
  color_name: string | null
  from_whs: string
  from_whs_name: string | null
  to_whs: string
  to_whs_name: string | null
  dest_branch: string
  qty: number
  unit_cost: number
  total_amount: number
  freight_amount: number
  description: string | null
  remarks_1: string | null
  remarks_2: string | null
}

interface LookupOption {
  code: string
  name: string
  full_code?: string
}

interface ChassisOption {
  frame_no: string
  engine_no?: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  unit_cost: number
}

interface ItemLineForm {
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  from_whs: string
  to_whs: string
  dest_branch: string
  qty: number
  unit_cost: number
  freight_amount: number
  description: string
  remarks_1: string
  remarks_2: string
}

export default function ICM250CPage() {
  const router = useRouter()

  // ── States: Data & List ──
  const [items, setItems] = useState<BranchTransferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── States: Filters ──
  const [searchQuery, setSearchQuery] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("221")
  const [fromWhsFilter, setFromWhsFilter] = useState("ALL")
  const [toWhsFilter, setToWhsFilter] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")

  // ── States: Lookups ──
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [chassisList, setChassisList] = useState<ChassisOption[]>([])

  // ── States: Multi-Step Wizard Modal ──
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [saving, setSaving] = useState(false)

  // Wizard Header State (Step 1 - SCRN00 / SCRN01)
  const [wizCompany, setWizCompany] = useState("99")
  const [wizBranch, setWizBranch] = useState("00")
  const [wizDocCode, setWizDocCode] = useState("221")
  const [wizPeriod, setWizPeriod] = useState(getCurrentPeriod())
  const [wizDocDate, setWizDocDate] = useState(getTodayDateFormatted())
  const [wizFromWhs, setWizFromWhs] = useState("GD1")
  const [wizToWhs, setWizToWhs] = useState("W00")
  const [wizDestBranch, setWizDestBranch] = useState("W01")
  const [wizDescription, setWizDescription] = useState("")
  const [wizDefaultFreight, setWizDefaultFreight] = useState(0)
  const [wizHeaderRemarks1, setWizHeaderRemarks1] = useState("สมุดรับประกันและเครื่องมือ")
  const [wizHeaderRemarks2, setWizHeaderRemarks2] = useState("ครบชุด")

  // Wizard Current Line Input State (Step 2 - SCRN02)
  const [lineFrameNo, setLineFrameNo] = useState("")
  const [lineEngineNo, setLineEngineNo] = useState("")
  const [lineItemCode, setLineItemCode] = useState("")
  const [lineItemName, setLineItemName] = useState("")
  const [lineColorCode, setLineColorCode] = useState("")
  const [lineColorName, setLineColorName] = useState("")
  const [lineQty, setLineQty] = useState(1)
  const [lineUnitCost, setLineUnitCost] = useState(0)
  const [lineFreightAmount, setLineFreightAmount] = useState(0)
  const [lineRemarks1, setLineRemarks1] = useState("สมุดรับประกันและเครื่องมือ")
  const [lineRemarks2, setLineRemarks2] = useState("ครบชุด")
  const [lineDescription, setLineDescription] = useState("")
  const [chassisLookupWarning, setChassisLookupWarning] = useState("")
  const [isLookingUpChassis, setIsLookingUpChassis] = useState(false)

  // Wizard Lines List (Step 3 - SFL03 Subfile)
  const [wizardItems, setWizardItems] = useState<ItemLineForm[]>([])

  // ── States: F4 Lookups & Print Dialog ──
  const [isChassisModalOpen, setIsChassisModalOpen] = useState(false)
  const [chassisSearchQuery, setChassisSearchQuery] = useState("")
  const [chassisWhsFilter, setChassisWhsFilter] = useState("ALL")
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [selectedVoucherForPrint, setSelectedVoucherForPrint] = useState<any>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  // ── 1. Fetch Main Data (iszdta.BIKIT2) ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icm250", window.location.origin)
      if (docCodeFilter !== "ALL") {
        url.searchParams.set("doc_code", docCodeFilter)
      } else {
        url.searchParams.set("doc_code", "ALL")
      }
      if (fromWhsFilter !== "ALL") url.searchParams.set("from_whs", fromWhsFilter)
      if (toWhsFilter !== "ALL") url.searchParams.set("to_whs", toWhsFilter)
      if (filterDateFrom) url.searchParams.set("date_from", filterDateFrom)
      if (filterDateTo) url.searchParams.set("date_to", filterDateTo)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      url.searchParams.set("limit", "500")

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
      setSelectedRowIndex(0)
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [docCodeFilter, fromWhsFilter, toWhsFilter, filterDateFrom, filterDateTo, searchQuery])

  // ── 2. Fetch Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const [whRes, colRes, brnRes] = await Promise.all([
        fetch("/api/v1/inv/lookups/warehouses"),
        fetch("/api/v1/inv/lookups/colors"),
        fetch("/api/v1/inv/lookups/branches?company=99"),
      ])
      if (whRes.ok) {
        const whData = await whRes.json()
        setWarehouses(whData || [])
      }
      if (colRes.ok) {
        const colData = await colRes.json()
        setColors(colData || [])
      }
      if (brnRes.ok) {
        const brnData = await brnRes.json()
        setBranches(brnData || [])
      }
    } catch (e) {
      console.error("Failed to load lookups", e)
    }
  }, [])

  const fetchChassisList = useCallback(async (whs: string = "ALL") => {
    try {
      const url = new URL("/api/v1/inv/lookups/chassis", window.location.origin)
      if (whs !== "ALL") url.searchParams.set("whs", whs)
      url.searchParams.set("limit", "150")
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setChassisList(data || [])
      }
    } catch (e) {
      console.error("Failed to load chassis list", e)
    }
  }, [])

  useEffect(() => {
    fetchData()
    fetchLookups()
  }, [fetchData, fetchLookups])

  // Update auto-description when warehouses change
  useEffect(() => {
    if (wizToWhs && wizFromWhs) {
      setWizDescription(`${wizToWhs} Rec. From ${wizFromWhs}`)
    }
  }, [wizToWhs, wizFromWhs])

  // Filter items locally for fast UI response
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.frame_no.toLowerCase().includes(q) ||
          i.engine_no.toLowerCase().includes(q) ||
          i.item_code.toLowerCase().includes(q) ||
          (i.item_name && i.item_name.toLowerCase().includes(q)) ||
          i.doc_no.toString().includes(q)
      )
    }
    return result
  }, [items, searchQuery])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.qty || 0), 0)
  }, [filteredItems])

  const totalGoodsCost = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

  const totalFreight = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.freight_amount || 0), 0)
  }, [filteredItems])

  const grandTotal = useMemo(() => {
    return totalGoodsCost + totalFreight
  }, [totalGoodsCost, totalFreight])

  // ── 2-Way Chassis Driver Key Lookup ──
  const lookupChassisDetails = async (inputChassis: string) => {
    const cleanChassis = inputChassis.trim()
    if (!cleanChassis) return

    setIsLookingUpChassis(true)
    setChassisLookupWarning("")
    try {
      const url = new URL("/api/v1/inv/lookups/chassis", window.location.origin)
      url.searchParams.set("search", cleanChassis)
      url.searchParams.set("limit", "10")
      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Chassis lookup failed")
      const list = await res.json()

      const match = list.find((c: ChassisOption) => c.frame_no.toLowerCase() === cleanChassis.toLowerCase()) || list[0]
      if (match) {
        setLineFrameNo(match.frame_no)
        setLineEngineNo(match.engine_no || "")
        setLineItemCode(match.item_code)
        setLineItemName(match.item_name || "")
        setLineColorCode(match.color_code || "")
        setLineColorName(match.color_name || "")
        setLineUnitCost(Number(match.unit_cost) || 0)
        setLineFreightAmount(wizDefaultFreight || 0)
        setLineDescription(wizDescription || `${wizToWhs} Rec. From ${wizFromWhs}`)
      } else {
        setChassisLookupWarning(`ไม่พบเลขคัสซี "${cleanChassis}" ในทะเบียนรถคงเหลือ`)
      }
    } catch (err) {
      console.error(err)
      setChassisLookupWarning("เกิดข้อผิดพลาดในการตรวจสอบคัสซี")
    } finally {
      setIsLookingUpChassis(false)
    }
  }

  // ── Open Print Preview / Voucher Modal ──
  const handleOpenPrintPreview = async (item: BranchTransferItem) => {
    setLoadingPrint(true)
    setIsPrintOpen(true)
    try {
      const res = await fetch(`/api/v1/inv/icm250/${item.doc_code}/${item.doc_no}`)
      if (!res.ok) throw new Error("Failed to load voucher detail")
      const data = await res.json()
      setSelectedVoucherForPrint(data)
    } catch (err) {
      console.error(err)
      // Fallback
      setSelectedVoucherForPrint({
        doc_code: item.doc_code,
        doc_code_name: "โอนออกสินค้าระหว่างสาขา / คลังสินค้า",
        doc_no: item.doc_no,
        company_code: item.company_code || "99",
        company_name: "บ.ระยองอีซูซุเซลส์ จก.",
        branch_code: item.branch_code || "00",
        branch_name: "สำนักงานใหญ่",
        doc_date_formatted: item.doc_date_formatted,
        from_whs: item.from_whs,
        from_whs_name: item.from_whs_name || item.from_whs,
        to_whs: item.to_whs,
        to_whs_name: item.to_whs_name || item.to_whs,
        dest_branch: item.dest_branch,
        description: item.description,
        remarks_1: item.remarks_1,
        remarks_2: item.remarks_2,
        total_qty: item.qty,
        total_goods_cost: item.total_amount,
        total_freight_amount: item.freight_amount,
        grand_total_amount: item.total_amount + item.freight_amount,
        items: [item],
        signatures: [
          { role: "พนักงานผู้ขอโอน / เบิกสินค้า (ผู้ส่งมอบ)", name: "..................................................", date: "....../....../......" },
          { role: "พนักงานขับรถ / ขนส่ง (ผู้ควบคุมการขนย้าย)", name: "..................................................", date: "....../....../......" },
          { role: "เจ้าหน้าที่ตรวจนับคลังสินค้าต้นทาง", name: "..................................................", date: "....../....../......" },
          { role: "ผู้จัดการฝ่ายคลังสินค้า / ผู้มีอำนาจอนุมัติ", name: "..................................................", date: "....../....../......" },
        ],
      })
    } finally {
      setLoadingPrint(false)
    }
  }

  // ── Isolated Hidden Iframe Printing ──
  const printIframe = () => {
    const elem = document.getElementById("printable-voucher")
    if (!elem) return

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
          <title>ใบโอนออกสินค้าระหว่างสาขา - ${selectedVoucherForPrint?.doc_code}/${selectedVoucherForPrint?.doc_no}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
            body { margin: 0; padding: 12px; font-size: 11px; color: #0f172a; line-height: 1.4; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 5px 7px; font-size: 11px; }
            th { background-color: #f8fafc; font-weight: bold; }
            .flex { display: flex !important; }
            .justify-between { justify-content: space-between !important; }
            .items-start { align-items: flex-start !important; }
            .items-center { align-items: center !important; }
            .grid { display: grid !important; }
            .grid-cols-2 { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
            .grid-cols-4 { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
            .gap-4 { gap: 16px !important; }
            .space-y-1 > * + * { margin-top: 4px; }
            .p-3 { padding: 10px 12px !important; }
            .rounded { border-radius: 4px !important; }
            .border { border: 1px solid #cbd5e1 !important; }
            .border-b { border-bottom: 1px solid #cbd5e1 !important; }
            .border-t { border-top: 1px solid #cbd5e1 !important; }
            .bg-slate-50 { background-color: #f8fafc !important; }
            .bg-blue-50 { background-color: #eff6ff !important; }
            .text-blue-700 { color: #1d4ed8 !important; }
            .text-rose-700 { color: #be123c !important; }
            .text-slate-500 { color: #64748b !important; }
            .text-slate-700 { color: #334155 !important; }
            .text-slate-900 { color: #0f172a !important; }
            .text-right { text-align: right !important; }
            .text-center { text-align: center !important; }
            .text-left { text-align: left !important; }
            .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important; }
            .font-bold { font-weight: 700 !important; }
            .font-semibold { font-weight: 600 !important; }
            .text-sm { font-size: 13px !important; }
            .text-xs { font-size: 11px !important; }
            .signature-table { width: 100% !important; border: none !important; border-collapse: collapse !important; margin-top: 36px !important; }
            .signature-table td { border: none !important; width: 25% !important; text-align: center !important; vertical-align: top !important; padding: 0 10px !important; }
            .signature-table th { border: none !important; }
          </style>
        </head>
        <body>
          ${elem.innerHTML}
        </body>
      </html>
    `)
    doc.close()
    iframe.contentWindow?.focus()
    setTimeout(() => {
      iframe.contentWindow?.print()
      setTimeout(() => {
        document.body.removeChild(iframe)
      }, 500)
    }, 300)
  }

  // ── Keyboard Shortcuts (F1, F3, F5, F6, Enter, Arrows) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isWizardOpen || isPrintOpen || isChassisModalOpen) {
        if (e.key === "Escape") {
          e.preventDefault()
          if (isChassisModalOpen) setIsChassisModalOpen(false)
          else if (isPrintOpen) setIsPrintOpen(false)
          else if (isWizardOpen) setIsWizardOpen(false)
        }
        return
      }

      if (e.key === "F1") {
        e.preventDefault()
        handleOpenWizard()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          if (prev === null) return 0
          return Math.min(currentPageItems.length - 1, prev + 1)
        })
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          if (prev === null) return 0
          return Math.max(0, prev - 1)
        })
      } else if (e.key === "Enter" && selectedRowIndex !== null && currentPageItems[selectedRowIndex]) {
        e.preventDefault()
        handleOpenPrintPreview(currentPageItems[selectedRowIndex])
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isWizardOpen, isPrintOpen, isChassisModalOpen, selectedRowIndex, currentPageItems, router, fetchData])

  // ── Wizard Management ──
  const handleOpenWizard = () => {
    setWizardStep(1)
    setWizCompany("99")
    setWizBranch("00")
    setWizDocCode("221")
    setWizPeriod(getCurrentPeriod())
    setWizDocDate(getTodayDateFormatted())
    setWizFromWhs("GD1")
    setWizToWhs("W00")
    setWizDestBranch("W01")
    setWizDefaultFreight(0)
    setWizHeaderRemarks1("สมุดรับประกันและเครื่องมือ")
    setWizHeaderRemarks2("ครบชุด")
    setWizDescription("W00 Rec. From GD1")

    // Reset line input
    resetLineInput()
    setWizardItems([])
    setIsWizardOpen(true)
  }

  const resetLineInput = () => {
    setLineFrameNo("")
    setLineEngineNo("")
    setLineItemCode("")
    setLineItemName("")
    setLineColorCode("")
    setLineColorName("")
    setLineQty(1)
    setLineUnitCost(0)
    setLineFreightAmount(wizDefaultFreight || 0)
    setLineRemarks1(wizHeaderRemarks1 || "สมุดรับประกันและเครื่องมือ")
    setLineRemarks2(wizHeaderRemarks2 || "ครบชุด")
    setLineDescription(wizDescription || `${wizToWhs} Rec. From ${wizFromWhs}`)
    setChassisLookupWarning("")
  }

  const handleAddLineItem = () => {
    if (!lineFrameNo.trim()) {
      setChassisLookupWarning("กรุณาระบุเลขคัสซีรถยนต์")
      return
    }
    if (!lineItemCode.trim()) {
      setChassisLookupWarning("กรุณาระบุรหัสสินค้า")
      return
    }

    const newItem: ItemLineForm = {
      frame_no: lineFrameNo.trim(),
      engine_no: lineEngineNo.trim(),
      item_code: lineItemCode.trim(),
      item_name: lineItemName.trim(),
      color_code: lineColorCode.trim(),
      color_name: lineColorName.trim(),
      from_whs: wizFromWhs,
      to_whs: wizToWhs,
      dest_branch: wizDestBranch,
      qty: 1,
      unit_cost: lineUnitCost,
      freight_amount: lineFreightAmount,
      description: lineDescription || `${wizToWhs} Rec. From ${wizFromWhs}`,
      remarks_1: lineRemarks1,
      remarks_2: lineRemarks2,
    }

    setWizardItems((prev) => [...prev, newItem])
    resetLineInput()
    setWizardStep(3)
  }

  const handleRemoveWizardItem = (idx: number) => {
    setWizardItems((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSaveWizard = async () => {
    if (wizardItems.length === 0) {
      alert("กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")
      return
    }

    setSaving(true)
    try {
      const payload = {
        company_code: wizCompany,
        branch_code: wizBranch,
        doc_code: wizDocCode,
        doc_date: wizDocDate,
        period: wizPeriod,
        from_whs: wizFromWhs,
        to_whs: wizToWhs,
        dest_branch: wizDestBranch,
        freight_amount: wizDefaultFreight,
        remarks_1: wizHeaderRemarks1,
        remarks_2: wizHeaderRemarks2,
        description: wizDescription,
        items: wizardItems.map((it) => ({
          frame_no: it.frame_no,
          engine_no: it.engine_no,
          item_code: it.item_code,
          item_name: it.item_name,
          color_code: it.color_code,
          color_name: it.color_name,
          from_whs: it.from_whs,
          to_whs: it.to_whs,
          dest_branch: it.dest_branch,
          qty: it.qty,
          unit_cost: it.unit_cost,
          freight_amount: it.freight_amount,
          description: it.description,
          remarks_1: it.remarks_1,
          remarks_2: it.remarks_2,
        })),
      }

      const res = await fetch("/api/v1/inv/icm250", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "บันทึกข้อมูลไม่สำเร็จ")
      }

      const result = await res.json()
      setIsWizardOpen(false)
      fetchData()

      // Automatically open print preview for the newly generated voucher
      if (result.doc_code && result.doc_no) {
        handleOpenPrintPreview({
          status: "A",
          company_code: wizCompany,
          branch_code: wizBranch,
          doc_code: result.doc_code,
          doc_no: result.doc_no,
          seq_no: 10,
          doc_date: result.doc_date,
          doc_date_formatted: wizDocDate,
          frame_no: wizardItems[0]?.frame_no || "",
          engine_no: wizardItems[0]?.engine_no || "",
          item_code: wizardItems[0]?.item_code || "",
          item_name: wizardItems[0]?.item_name || "",
          color_code: wizardItems[0]?.color_code || "",
          color_name: wizardItems[0]?.color_name || "",
          from_whs: wizFromWhs,
          from_whs_name: warehouses.find((w) => w.code === wizFromWhs)?.name || wizFromWhs,
          to_whs: wizToWhs,
          to_whs_name: warehouses.find((w) => w.code === wizToWhs)?.name || wizToWhs,
          dest_branch: wizDestBranch,
          qty: wizardItems.reduce((acc, cur) => acc + cur.qty, 0),
          unit_cost: wizardItems[0]?.unit_cost || 0,
          total_amount: wizardItems.reduce((acc, cur) => acc + cur.qty * cur.unit_cost, 0),
          freight_amount: wizardItems.reduce((acc, cur) => acc + cur.freight_amount, 0),
          description: wizDescription,
          remarks_1: wizHeaderRemarks1,
          remarks_2: wizHeaderRemarks2,
        })
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Excel Export ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICM250C",
      reportTitle: "ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (Inter-branch Transfer Out)",
      params: {
        "รหัสเอกสาร": docCodeFilter,
        "คลังต้นทาง": fromWhsFilter,
        "คลังปลายทาง": toWhsFilter,
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "เอกสาร",
        "เลขคัสซี/ตัวถัง",
        "เลขเครื่องยนต์",
        "รหัสสินค้า",
        "รายละเอียดสินค้า",
        "สีรถ",
        "จากคลัง",
        "ไปคลัง",
        "สาขาปลายทาง",
        "จำนวน",
        "ราคาทุน/คัน",
        "ค่าขนย้าย",
        "มูลค่ารวม (บาท)",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        `${r.doc_code}/${r.doc_no}`,
        r.frame_no,
        r.engine_no || "-",
        r.item_code,
        r.item_name || "-",
        r.color_name || r.color_code || "-",
        r.from_whs_name || r.from_whs,
        r.to_whs_name || r.to_whs,
        r.dest_branch || "-",
        r.qty,
        r.unit_cost,
        r.freight_amount,
        r.total_amount,
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนโอนออก": `${totalQty} คัน`,
        "มูลค่าทุนรวม": totalGoodsCost,
        "ค่าขนย้ายรวม": totalFreight,
        "มูลค่ารวมทั้งสิ้น": grandTotal,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* ── Top Header Bar ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICM250C
            </span>
            <span className="text-sm font-bold text-slate-800">
              ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (Inter-branch Transfer Out)
            </span>
            <Badge variant="outline" className="text-[10px] text-amber-700 bg-amber-50 border-amber-200 font-mono">
              BRANCH TRANSFER OUT (DCD 221)
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleOpenWizard}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
              title="สร้างใบโอนออกสินค้าใหม่ (F1)"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              บันทึกโอนออกสินค้า (F1)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>
          </div>
        </div>

        {/* ── Filters Bar ── */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mt-2 pt-2 border-t border-slate-100 text-xs">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="ค้นหาคัสซี, เครื่อง, สินค้า..."
              className="h-7 pl-7 text-xs bg-slate-50 border-slate-200"
            />
          </div>

          <div>
            <select
              value={docCodeFilter}
              onChange={(e) => { setDocCodeFilter(e.target.value); setPage(1); }}
              className="w-full h-7 px-2 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700"
            >
              <option value="221">221 — โอนสินค้าระหว่างคลัง</option>
              <option value="212">212 — เบิกจ่ายสินค้า</option>
              <option value="ALL">ทุกรหัสเอกสาร (ALL)</option>
            </select>
          </div>

          <div>
            <select
              value={fromWhsFilter}
              onChange={(e) => { setFromWhsFilter(e.target.value); setPage(1); }}
              className="w-full h-7 px-2 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700"
            >
              <option value="ALL">จากคลัง: ทั้งหมด</option>
              {warehouses.map((w) => (
                <option key={`fwh-${w.code}`} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={toWhsFilter}
              onChange={(e) => { setToWhsFilter(e.target.value); setPage(1); }}
              className="w-full h-7 px-2 text-xs bg-slate-50 border border-slate-200 rounded text-slate-700"
            >
              <option value="ALL">ไปคลัง: ทั้งหมด</option>
              {warehouses.map((w) => (
                <option key={`twh-${w.code}`} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <AS400DatePicker
              value={filterDateFrom}
              onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
              placeholder="ตั้งแต่วันที่"
              className="h-7 text-xs"
            />
          </div>

          <div>
            <AS400DatePicker
              value={filterDateTo}
              onChange={(val) => { setFilterDateTo(val); setPage(1); }}
              placeholder="ถึงวันที่"
              className="h-7 text-xs"
            />
          </div>
        </div>
      </div>

      {/* ── Main Data Table ── */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              <TableRow className="h-8">
                <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-20 font-bold">วันที่</TableHead>
                <TableHead className="w-24 font-bold">เอกสาร</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                <TableHead className="w-24 font-bold">เลขเครื่องยนต์</TableHead>
                <TableHead className="w-20 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">ชื่อรุ่นสินค้า</TableHead>
                <TableHead className="w-24 font-bold">สีรถ</TableHead>
                <TableHead className="w-24 font-bold">จากคลัง</TableHead>
                <TableHead className="w-24 font-bold">ไปคลัง</TableHead>
                <TableHead className="w-16 text-center font-bold">สาขา</TableHead>
                <TableHead className="w-12 text-right font-bold">จำนวน</TableHead>
                <TableHead className="w-24 text-right font-bold">ราคาทุน/คัน</TableHead>
                <TableHead className="w-24 text-right font-bold">ค่าขนย้าย</TableHead>
                <TableHead className="w-28 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="w-12 text-center font-bold">พิมพ์</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={16} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลการโอนออกสินค้าระหว่างสาขาจาก AS/400 (BIKIT2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={16} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลการโอนออกสินค้าระหว่างสาขาตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === idx
                  return (
                    <TableRow
                      key={`row-${r.doc_code}-${r.doc_no}-${idx}`}
                      onClick={() => setSelectedRowIndex(idx)}
                      onDoubleClick={() => handleOpenPrintPreview(r)}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างและพิมพ์ใบโอนออกสินค้า"
                      className={cn(
                        "h-8 py-1 px-2.5 cursor-pointer transition-colors",
                        isSelected
                          ? "bg-blue-50 text-blue-900 border-l-2 border-l-blue-600 font-semibold"
                          : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                        {r.doc_date_formatted}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                        {r.doc_code}/{r.doc_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                        {r.frame_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                        {r.engine_no || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-800 py-1">
                        {r.item_code}
                      </TableCell>
                      <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[200px]" title={r.item_name || r.item_code}>
                        {r.item_name || r.item_code}
                      </TableCell>
                      <TableCell className="py-1 text-slate-700 truncate max-w-[100px]" title={r.color_name || r.color_code || ""}>
                        {r.color_name || r.color_code || "-"}
                      </TableCell>
                      <TableCell className="py-1 font-mono text-[11px] text-slate-600" title={r.from_whs_name || r.from_whs}>
                        {r.from_whs_name || r.from_whs}
                      </TableCell>
                      <TableCell className="py-1 font-mono text-[11px] font-bold text-emerald-700" title={r.to_whs_name || r.to_whs}>
                        {r.to_whs_name || r.to_whs}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.dest_branch || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-900 py-1">
                        {r.qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                        {formatCurrency(r.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                        {formatCurrency(r.freight_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                        {formatCurrency(r.total_amount)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenPrintPreview(r)
                          }}
                          className="h-6 w-6 p-0 text-slate-500 hover:text-blue-600"
                          title="พิมพ์ใบโอนออก"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ── Sticky Bottom Summary Bar ── */}
      <div className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 py-2 shadow-md flex items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-600">
          <span>
            จำนวน: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> รายการ
          </span>
          <span>
            รวมจำนวนโอนออก:{" "}
            <strong className="text-blue-700 font-mono">{totalQty.toLocaleString()}</strong> คัน
          </span>
          <span>
            ราคาทุนรวม:{" "}
            <strong className="text-slate-900 font-mono">{formatCurrency(totalGoodsCost)}</strong> บาท
          </span>
          <span>
            ค่าขนย้ายรวม:{" "}
            <strong className="text-amber-700 font-mono">{formatCurrency(totalFreight)}</strong> บาท
          </span>
          <span>
            มูลค่ารวมสุทธิ:{" "}
            <strong className="text-rose-700 font-mono">{formatCurrency(grandTotal)}</strong> บาท
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-mono text-slate-600 px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (F6)
          </Button>
          <Button
            size="sm"
            onClick={() => router.push("/inventory")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ── Multi-Step Wizard Modal (ICM250 Wizard) ── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="p-4 bg-slate-900 text-white flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  ICM250
                </span>
                <DialogTitle className="text-base font-bold text-white">
                  บันทึกการโอนออกสินค้าระหว่างสาขา (Inter-branch Transfer Out)
                </DialogTitle>
              </div>
              <Badge variant="outline" className="text-xs text-slate-300 border-slate-700 font-mono">
                ขั้นตอนที่ {wizardStep} / 4
              </Badge>
            </div>

            {/* Stepper Tabs */}
            <div className="flex items-center gap-1 mt-3 pt-3 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setWizardStep(1)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded transition-colors",
                  wizardStep === 1 ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-white"
                )}
              >
                <span>1. กำหนดหัวเอกสาร (SCRN00/01)</span>
              </button>
              <ArrowRight className="h-3 w-3 text-slate-600" />
              <button
                type="button"
                onClick={() => setWizardStep(2)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded transition-colors",
                  wizardStep === 2 ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-white"
                )}
              >
                <span>2. ป้อนรายการรถยนต์ (SCRN02)</span>
              </button>
              <ArrowRight className="h-3 w-3 text-slate-600" />
              <button
                type="button"
                onClick={() => setWizardStep(3)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded transition-colors",
                  wizardStep === 3 ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-white"
                )}
              >
                <span>3. รายการในเอกสาร ({wizardItems.length} คัน)</span>
              </button>
              <ArrowRight className="h-3 w-3 text-slate-600" />
              <button
                type="button"
                onClick={() => setWizardStep(4)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded transition-colors",
                  wizardStep === 4 ? "bg-blue-600 text-white font-bold" : "text-slate-400 hover:text-white"
                )}
              >
                <span>4. สรุปและยืนยัน (SCRN04)</span>
              </button>
            </div>
          </DialogHeader>

          <div className="flex-1 p-5 overflow-y-auto text-xs space-y-4">
            {/* ── STEP 1: กำหนดหัวเอกสาร (SCRN00 / SCRN01) ── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="bg-blue-50/50 border border-blue-100 rounded-lg p-3 text-slate-700">
                  <span className="font-semibold text-blue-900 block mb-1">
                    ข้อกำหนดส่วนหัวเอกสาร (AS/400 SCRN00 & SCRN01 Standard):
                  </span>
                  เลขที่เอกสารจะถูกสร้างแบบต่อเนื่อง (Auto Running) ตามตาราง BIKNB1 ของงวดบัญชีและสาขาที่เลือกโดยอัตโนมัติ
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">งวดบัญชี (MM/YY)</label>
                    <Input
                      value={wizPeriod}
                      onChange={(e) => setWizPeriod(e.target.value)}
                      maxLength={5}
                      className="h-8 font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">บริษัท</label>
                    <Input
                      value="99 — บ.ระยองอีซูซุเซลส์ จก."
                      disabled
                      className="h-8 text-xs font-bold text-red-700 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">สาขาต้นทาง</label>
                    <select
                      value={wizBranch}
                      onChange={(e) => setWizBranch(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded font-semibold text-slate-800"
                    >
                      <option value="00">00 — สำนักงานใหญ่</option>
                      <option value="01">01 — สาขาปลวกแดง</option>
                      <option value="02">02 — ศูนย์บริการซ่อมสี</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">รหัสเอกสาร</label>
                    <select
                      value={wizDocCode}
                      onChange={(e) => setWizDocCode(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded font-semibold text-blue-700"
                    >
                      <option value="221">221 — โอนสินค้าระหว่างคลัง</option>
                      <option value="212">212 — เบิกจ่ายสินค้า</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">วันที่เอกสาร (DD/MM/YY)</label>
                    <AS400DatePicker
                      value={wizDocDate}
                      onChange={setWizDocDate}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">ค่าขนย้ายเริ่มต้น (บาท/คัน)</label>
                    <AS400AmountInput
                      value={wizDefaultFreight}
                      onChange={setWizDefaultFreight}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">จากคลังสินค้าต้นทาง (From WH)</label>
                    <select
                      value={wizFromWhs}
                      onChange={(e) => setWizFromWhs(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded font-semibold text-slate-800"
                    >
                      {warehouses.map((w) => (
                        <option key={`fw-${w.code}`} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">ไปยังคลังสินค้าปลายทาง (To WH)</label>
                    <select
                      value={wizToWhs}
                      onChange={(e) => setWizToWhs(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded font-semibold text-emerald-700"
                    >
                      {warehouses.map((w) => (
                        <option key={`tw-${w.code}`} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">ไปยังสาขาปลายทาง (Branch)</label>
                    <select
                      value={wizDestBranch}
                      onChange={(e) => setWizDestBranch(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded font-semibold text-slate-800"
                    >
                      <option value="W01">W01 — สาขาปลวกแดง</option>
                      <option value="W00">W00 — สำนักงานใหญ่</option>
                      <option value="W02">W02 — ศูนย์บริการซ่อมสี</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">คำอธิบายเอกสาร (Description)</label>
                    <Input
                      value={wizDescription}
                      onChange={(e) => setWizDescription(e.target.value)}
                      maxLength={30}
                      className="h-8 text-xs bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">บันทึกช่วยจำ 1</label>
                      <Input
                        value={wizHeaderRemarks1}
                        onChange={(e) => setWizHeaderRemarks1(e.target.value)}
                        maxLength={30}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">บันทึกช่วยจำ 2</label>
                      <Input
                        value={wizHeaderRemarks2}
                        onChange={(e) => setWizHeaderRemarks2(e.target.value)}
                        maxLength={30}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                  </div>

                  {/* Common Remarks Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-slate-400">ข้อความช่วยจำด่วน:</span>
                    {COMMON_REMARKS_CHIPS.map((chip, idx) => (
                      <button
                        key={`chip-${idx}`}
                        type="button"
                        onClick={() => {
                          setWizHeaderRemarks1(chip.slice(0, 30))
                          setWizHeaderRemarks2(chip.length > 30 ? chip.slice(30, 60) : "")
                        }}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-600 text-[11px] border border-slate-200 transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: ป้อนรายการรถยนต์ (SCRN02) ── */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-slate-500">เส้นทางการโอนออก:</span>
                      <strong className="ml-2 font-mono text-blue-700">{wizFromWhs}</strong>
                      <span className="mx-2 text-slate-400">➔</span>
                      <strong className="font-mono text-emerald-700">{wizToWhs}</strong>
                      <span className="ml-3 text-slate-500">สาขาปลายทาง:</span>
                      <strong className="ml-1 font-mono text-slate-800">{wizDestBranch}</strong>
                    </div>
                    <Badge variant="outline" className="text-xs bg-white font-mono">
                      วันที่: {wizDocDate}
                    </Badge>
                  </div>
                </div>

                {/* Driver Key Chassis Input */}
                <div className="bg-white border border-blue-200 rounded-lg p-3.5 shadow-sm space-y-3">
                  <div>
                    <label className="block text-slate-700 mb-1 font-bold text-xs">
                      เลขคัสซี/ตัวถังรถยนต์ (Frame No) <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={lineFrameNo}
                        onChange={(e) => {
                          setLineFrameNo(e.target.value.toUpperCase())
                          setChassisLookupWarning("")
                        }}
                        onBlur={() => lookupChassisDetails(lineFrameNo)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            lookupChassisDetails(lineFrameNo)
                          }
                        }}
                        placeholder="พิมพ์หรือกดค้นหาเลขคัสซี..."
                        maxLength={20}
                        className="h-8 font-mono font-bold text-xs bg-white"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          fetchChassisList(wizFromWhs)
                          setIsChassisModalOpen(true)
                        }}
                        className="h-8 px-3 text-xs bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                        title="ค้นหาคัสซี (F4)"
                      >
                        <Search className="h-3.5 w-3.5 mr-1" />
                        ค้นหา (F4)
                      </Button>
                    </div>

                    {isLookingUpChassis && (
                      <span className="text-[11px] text-blue-600 flex items-center gap-1 mt-1">
                        <RefreshCw className="h-3 w-3 animate-spin" /> กำลังตรวจสอบข้อมูลคัสซี...
                      </span>
                    )}
                    {chassisLookupWarning && (
                      <span className="text-[11px] text-amber-600 flex items-center gap-1 mt-1 font-semibold">
                        <AlertCircle className="h-3.5 w-3.5" /> {chassisLookupWarning}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">เลขเครื่องยนต์</label>
                      <Input
                        value={lineEngineNo}
                        disabled
                        className="h-8 font-mono text-xs font-bold text-red-700 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">รหัสสินค้า</label>
                      <Input
                        value={lineItemCode}
                        disabled
                        className="h-8 font-mono text-xs font-bold text-red-700 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">รายละเอียดรุ่นสินค้า</label>
                    <Input
                      value={lineItemName}
                      disabled
                      className="h-8 text-xs font-bold text-red-700 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">สีรถยนต์</label>
                      <select
                        value={lineColorCode}
                        onChange={(e) => {
                          setLineColorCode(e.target.value)
                          const c = colors.find((x) => x.code === e.target.value)
                          if (c) setLineColorName(c.name)
                        }}
                        className="w-full h-8 px-2 text-xs bg-white border border-slate-200 rounded"
                      >
                        <option value="">-- เลือกสี --</option>
                        {colors.map((c) => (
                          <option key={`col-${c.code}`} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">ราคาทุนตามบัญชี (บาท/คัน)</label>
                      <AS400AmountInput
                        value={lineUnitCost}
                        onChange={setLineUnitCost}
                        disabled
                        className="h-8 text-xs font-mono font-bold text-red-700 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">ค่าขนย้ายรถยนต์ (บาท)</label>
                      <AS400AmountInput
                        value={lineFreightAmount}
                        onChange={setLineFreightAmount}
                        className="h-8 text-xs font-mono bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">บันทึกช่วยจำ 1</label>
                      <Input
                        value={lineRemarks1}
                        onChange={(e) => setLineRemarks1(e.target.value)}
                        maxLength={30}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1 font-semibold">บันทึกช่วยจำ 2</label>
                      <Input
                        value={lineRemarks2}
                        onChange={(e) => setLineRemarks2(e.target.value)}
                        maxLength={30}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      onClick={handleAddLineItem}
                      className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      เพิ่มรถยนต์คันนี้เข้าเอกสาร (Enter)
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: ตารางรายการรถยนต์ในเอกสาร (SFL03 Subfile) ── */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 text-sm">รายการรถยนต์ที่จะทำการโอนออก</span>
                    <Badge variant="outline" className="font-mono text-xs text-blue-700 bg-blue-50 border-blue-200">
                      {wizardItems.length} คัน
                    </Badge>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      resetLineInput()
                      setWizardStep(2)
                    }}
                    className="h-7 text-xs text-blue-600 border-blue-200 hover:bg-blue-50"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    + ป้อนรถยนต์เพิ่มอีกคัน
                  </Button>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
                  <Table>
                    <TableHeader className="bg-slate-50 text-[11px]">
                      <TableRow className="h-8">
                        <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                        <TableHead className="w-40 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                        <TableHead className="w-24 font-bold">เลขเครื่องยนต์</TableHead>
                        <TableHead className="w-20 font-bold">รหัสสินค้า</TableHead>
                        <TableHead className="min-w-[140px] font-bold">ชื่อรุ่นสินค้า</TableHead>
                        <TableHead className="w-20 font-bold">สีรถ</TableHead>
                        <TableHead className="w-24 text-right font-bold">ราคาทุน</TableHead>
                        <TableHead className="w-20 text-right font-bold">ค่าขนย้าย</TableHead>
                        <TableHead className="w-24 text-right font-bold">มูลค่ารวม</TableHead>
                        <TableHead className="w-12 text-center font-bold">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-[12px] divide-y divide-slate-100">
                      {wizardItems.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={10} className="h-24 text-center text-slate-400">
                            ยังไม่มีรายการรถยนต์ในเอกสาร กรุณากด &quot;ป้อนรถยนต์เพิ่มอีกคัน&quot;
                          </TableCell>
                        </TableRow>
                      ) : (
                        wizardItems.map((it, idx) => (
                          <TableRow key={`wiz-item-${idx}`} className="h-8 hover:bg-slate-50">
                            <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                              {it.frame_no}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                              {it.engine_no || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-800 py-1">
                              {it.item_code}
                            </TableCell>
                            <TableCell className="py-1 text-slate-900 truncate max-w-[180px]">
                              {it.item_name || it.item_code}
                            </TableCell>
                            <TableCell className="py-1 text-slate-700">
                              {it.color_name || it.color_code || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-[11px] text-slate-800 py-1">
                              {formatCurrency(it.unit_cost)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-[11px] text-slate-800 py-1">
                              {formatCurrency(it.freight_amount)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                              {formatCurrency(it.unit_cost + it.freight_amount)}
                            </TableCell>
                            <TableCell className="text-center py-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveWizardItem(idx)}
                                className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                {wizardItems.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      รวมรายการรถยนต์ทั้งหมด: <strong className="font-mono text-slate-900">{wizardItems.length}</strong> คัน
                    </span>
                    <div className="flex items-center gap-6">
                      <span>
                        ราคาทุนรวม:{" "}
                        <strong className="font-mono text-slate-900">
                          {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.unit_cost, 0))}
                        </strong>{" "}
                        บาท
                      </span>
                      <span>
                        ค่าขนย้ายรวม:{" "}
                        <strong className="font-mono text-amber-700">
                          {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.freight_amount, 0))}
                        </strong>{" "}
                        บาท
                      </span>
                      <span>
                        มูลค่าสุทธิ:{" "}
                        <strong className="font-mono text-rose-700 text-sm">
                          {formatCurrency(wizardItems.reduce((acc, cur) => acc + (cur.unit_cost + cur.freight_amount), 0))}
                        </strong>{" "}
                        บาท
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 4: สรุปและยืนยัน (SCRN04 Confirmation) ── */}
            {wizardStep === 4 && (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-emerald-900 text-xs">
                  <div className="flex items-center gap-2 font-bold mb-1">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ยืนยันการบันทึกการโอนออกสินค้าระหว่างสาขา (SCRN04 Accept & Continue)
                  </div>
                  ระบบจะทำการสร้างเลขที่เอกสารใหม่ใน BIKNB1 และบันทึกทั้ง Movement 01 (โอนออก) และ Movement 02 (โอนเข้าคลังปลายทาง) ลงตาราง BIKIT2 อย่างถูกต้องสมบูรณ์
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">รหัสเอกสาร:</span>
                    <strong className="font-mono text-blue-700 font-bold">{wizDocCode} — โอนสินค้าระหว่างคลัง</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">วันที่เอกสาร:</span>
                    <strong className="font-mono text-slate-800">{wizDocDate}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">จากคลังสินค้า:</span>
                    <strong className="font-mono text-slate-800">{wizFromWhs}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ไปยังคลังสินค้า:</span>
                    <strong className="font-mono text-emerald-700 font-bold">{wizToWhs} (สาขา {wizDestBranch})</strong>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <div className="p-2.5 bg-slate-100 font-semibold text-xs text-slate-700 border-b border-slate-200">
                    รายการรถยนต์ที่พร้อมโอนออก ({wizardItems.length} คัน)
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    <Table>
                      <TableBody className="text-xs">
                        {wizardItems.map((it, idx) => (
                          <TableRow key={`confirm-${idx}`} className="h-8">
                            <TableCell className="w-8 text-center text-slate-400">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-bold text-slate-900">{it.frame_no}</TableCell>
                            <TableCell className="font-mono text-slate-700">{it.engine_no || "-"}</TableCell>
                            <TableCell className="text-slate-800">{it.item_code} — {it.item_name}</TableCell>
                            <TableCell className="text-slate-600">{it.color_name || it.color_code}</TableCell>
                            <TableCell className="text-right font-mono font-semibold text-slate-800">
                              {formatCurrency(it.unit_cost)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-amber-700">
                              +{formatCurrency(it.freight_amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-600 dark:text-slate-400">จำนวนรถยนต์ทั้งหมด:</span>
                    <strong className="font-mono text-blue-700 dark:text-blue-400 text-sm ml-2">{wizardItems.length} คัน</strong>
                  </div>
                  <div className="flex items-center gap-6">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">ราคาทุนรวม:</span>
                      <strong className="font-mono ml-1 text-slate-900 dark:text-slate-100">
                        {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.unit_cost, 0))}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">ค่าขนย้ายรวม:</span>
                      <strong className="font-mono ml-1 text-amber-700 dark:text-amber-400">
                        {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.freight_amount, 0))}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">มูลค่ารวมสุทธิ:</span>
                      <strong className="font-mono ml-2 text-blue-700 dark:text-blue-400 text-sm font-bold">
                        {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.unit_cost + cur.freight_amount, 0))} บาท
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-shrink-0">
            <div>
              {wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s - 1) as any)}
                  className="h-8 text-xs text-slate-600"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  ย้อนกลับ
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsWizardOpen(false)}
                className="h-8 text-xs text-slate-500 hover:text-slate-700"
              >
                ยกเลิก (F12)
              </Button>

              {wizardStep < 4 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1) setWizardStep(2)
                    else if (wizardStep === 2) {
                      if (wizardItems.length > 0) setWizardStep(3)
                      else handleAddLineItem()
                    } else if (wizardStep === 3) {
                      if (wizardItems.length === 0) {
                        alert("กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")
                        return
                      }
                      setWizardStep(4)
                    }
                  }}
                  className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
                >
                  ถัดไป
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving || wizardItems.length === 0}
                  onClick={handleSaveWizard}
                  className="h-8 px-5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      กำลังบันทึกเอกสาร...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5 mr-1.5" />
                      ยืนยันการบันทึกเอกสาร (F1 Accept)
                    </>
                  )}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Search Chassis Dialog Modal (F4 Search) ── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="p-3 bg-slate-900 text-white flex-shrink-0">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
                <Search className="h-4 w-4 text-blue-400" />
                ค้นหาและเลือกรถยนต์คงคลัง (Chassis Lookup - SFLSER)
              </DialogTitle>
              <Badge variant="outline" className="text-xs text-slate-300 font-mono">
                {chassisList.length} รายการ
              </Badge>
            </div>
          </DialogHeader>

          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={chassisSearchQuery}
                onChange={(e) => setChassisSearchQuery(e.target.value)}
                placeholder="ค้นหาเลขคัสซี, เลขเครื่อง, รหัสสินค้า, ชื่อรุ่น..."
                className="h-8 pl-8 text-xs bg-white"
              />
            </div>

            <select
              value={chassisWhsFilter}
              onChange={(e) => {
                setChassisWhsFilter(e.target.value)
                fetchChassisList(e.target.value)
              }}
              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded"
            >
              <option value="ALL">ทุกคลังสินค้า</option>
              {warehouses.map((w) => (
                <option key={`ch-wh-${w.code}`} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px]">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center font-bold">เลือก</TableHead>
                  <TableHead className="w-40 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-24 font-bold">เลขเครื่องยนต์</TableHead>
                  <TableHead className="w-20 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[150px] font-bold">ชื่อรุ่นสินค้า</TableHead>
                  <TableHead className="w-20 font-bold">สีรถ</TableHead>
                  <TableHead className="w-16 font-bold">คลัง</TableHead>
                  <TableHead className="w-24 text-right font-bold">ราคาทุน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y divide-slate-100">
                {chassisList
                  .filter((c) => {
                    if (!chassisSearchQuery.trim()) return true
                    const q = chassisSearchQuery.toLowerCase().trim()
                    return (
                      c.frame_no.toLowerCase().includes(q) ||
                      (c.engine_no && c.engine_no.toLowerCase().includes(q)) ||
                      c.item_code.toLowerCase().includes(q) ||
                      (c.item_name && c.item_name.toLowerCase().includes(q))
                    )
                  })
                  .map((c, idx) => (
                    <TableRow
                      key={`chassis-pick-${idx}`}
                      onClick={() => {
                        setLineFrameNo(c.frame_no)
                        setLineEngineNo(c.engine_no || "")
                        setLineItemCode(c.item_code)
                        setLineItemName(c.item_name || "")
                        setLineColorCode(c.color_code || "")
                        setLineColorName(c.color_name || "")
                        setLineUnitCost(Number(c.unit_cost) || 0)
                        setLineFreightAmount(wizDefaultFreight || 0)
                        setLineDescription(wizDescription || `${wizToWhs} Rec. From ${wizFromWhs}`)
                        setIsChassisModalOpen(false)
                      }}
                      className="h-8 hover:bg-blue-50 cursor-pointer"
                    >
                      <TableCell className="text-center py-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-blue-600 hover:bg-blue-100"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-900 py-1">{c.frame_no}</TableCell>
                      <TableCell className="font-mono text-slate-700 py-1">{c.engine_no || "-"}</TableCell>
                      <TableCell className="font-mono text-slate-800 py-1">{c.item_code}</TableCell>
                      <TableCell className="py-1 text-slate-900 truncate max-w-[180px]">{c.item_name || c.item_code}</TableCell>
                      <TableCell className="py-1 text-slate-600">{c.color_name || c.color_code || "-"}</TableCell>
                      <TableCell className="font-mono py-1 text-slate-600">{c.current_whs}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-slate-900 py-1">
                        {formatCurrency(c.unit_cost)}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Voucher Print Preview Modal (4 Signatures) ── */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="p-3 bg-slate-900 text-white flex-shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-400" />
              <DialogTitle className="text-sm font-bold text-white">
                ตัวอย่างก่อนพิมพ์ใบโอนออกสินค้าระหว่างสาขา (Voucher Print Preview)
              </DialogTitle>
            </div>
            <Button
              size="sm"
              onClick={printIframe}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์ใบโอนออก
            </Button>
          </DialogHeader>

          <div className="flex-1 p-6 overflow-y-auto bg-slate-100 flex justify-center">
            {/* Printable Document Box */}
            <div
              id="printable-voucher"
              className="w-[794px] bg-white p-8 border border-slate-300 shadow-md text-slate-900 text-xs space-y-4"
            >
              {/* Voucher Header */}
              <div className="border-b border-slate-300 pb-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h1 className="text-base font-bold text-slate-900">
                      บ.ระยองอีซูซุเซลส์ จก. (สำนักงานใหญ่)
                    </h1>
                    <p className="text-xs text-slate-600 mt-0.5">
                      ระบบบริหารคลังสินค้าและยานพาหนะ (OpenSoft Inventory System)
                    </p>
                  </div>
                  <div className="text-right">
                    <h2 className="text-sm font-bold text-blue-700 uppercase tracking-wide">
                      ใบโอนออกสินค้าระหว่างสาขา / คลังสินค้า
                    </h2>
                    <p className="font-mono text-xs font-bold text-slate-800 mt-0.5">
                      เลขที่เอกสาร: {selectedVoucherForPrint?.doc_code}/{selectedVoucherForPrint?.doc_no}
                    </p>
                  </div>
                </div>
              </div>

              {/* Voucher Details Grid */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border border-slate-200 text-xs">
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">รหัสเอกสาร:</span>{" "}
                    <strong className="font-mono">{selectedVoucherForPrint?.doc_code} — {selectedVoucherForPrint?.doc_code_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่โอนออก:</span>{" "}
                    <strong className="font-mono">{selectedVoucherForPrint?.doc_date_formatted}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">คำอธิบายรายการ:</span>{" "}
                    <span>{selectedVoucherForPrint?.description || "-"}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">จากคลังต้นทาง:</span>{" "}
                    <strong>{selectedVoucherForPrint?.from_whs_name || selectedVoucherForPrint?.from_whs}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ไปยังคลังปลายทาง:</span>{" "}
                    <strong className="text-emerald-700">{selectedVoucherForPrint?.to_whs_name || selectedVoucherForPrint?.to_whs}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">สาขาปลายทาง:</span>{" "}
                    <strong className="font-mono">{selectedVoucherForPrint?.dest_branch || "-"}</strong>
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              <table className="w-full border-collapse border border-slate-300 text-xs mt-3">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-300 px-2 py-1.5 text-center w-10">ลำดับ</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left w-24">รหัสสินค้า</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">รายละเอียดสินค้า / รุ่น</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left w-40">เลขคัสซี/ตัวถัง</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left w-24">เลขเครื่องยนต์</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center w-20">สีรถ</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right w-12">จำนวน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right w-24">ราคาทุน/คัน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right w-20">ค่าขนย้าย</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right w-28">มูลค่ารวม (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedVoucherForPrint?.items?.map((it: any, idx: number) => (
                    <tr key={`v-it-${idx}`}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono font-semibold">{it.item_code}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{it.item_name || it.item_code}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono font-bold">{it.frame_no}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono text-slate-700">{it.engine_no || "-"}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{it.color_name || it.color_code || "-"}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">{it.qty}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatCurrency(it.unit_cost)}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatCurrency(it.freight_amount)}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">
                        {formatCurrency(it.total_amount + (it.freight_amount || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Total Summary Strip */}
              <div className="flex justify-between items-center bg-slate-50 border border-slate-300 p-3 rounded mt-2 text-xs">
                <div>
                  <span className="text-slate-500">รวมจำนวนรถยนต์ทั้งหมด:</span>{" "}
                  <strong className="font-mono text-sm ml-1 text-slate-900">{selectedVoucherForPrint?.total_qty} คัน</strong>
                </div>
                <div className="flex items-center gap-6">
                  <div>
                    <span className="text-slate-500">ราคาทุนรวม:</span>{" "}
                    <strong className="font-mono ml-1">{formatCurrency(selectedVoucherForPrint?.total_goods_cost)}</strong> บาท
                  </div>
                  <div>
                    <span className="text-slate-500">ค่าขนย้ายรวม:</span>{" "}
                    <strong className="font-mono ml-1 text-amber-700">{formatCurrency(selectedVoucherForPrint?.total_freight_amount)}</strong> บาท
                  </div>
                  <div>
                    <span className="text-slate-500 font-bold">มูลค่ารวมสุทธิ:</span>{" "}
                    <strong className="font-mono text-sm ml-1 text-rose-700 font-bold">
                      {formatCurrency(selectedVoucherForPrint?.grand_total_amount)}
                    </strong>{" "}
                    บาท
                  </div>
                </div>
              </div>

              {/* Remarks */}
              {(selectedVoucherForPrint?.remarks_1 || selectedVoucherForPrint?.remarks_2) && (
                <div className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                  <span className="font-semibold text-slate-600 block mb-0.5">หมายเหตุประกอบเอกสาร:</span>
                  <p className="text-slate-700">{selectedVoucherForPrint?.remarks_1} {selectedVoucherForPrint?.remarks_2}</p>
                </div>
              )}

              {/* 4 Signatures - 4 Columns Horizontally Side-by-Side */}
              <table className="signature-table w-full border-0 mt-8 text-xs">
                <tbody>
                  <tr>
                    {selectedVoucherForPrint?.signatures?.map((sig: any, idx: number) => (
                      <td key={`sig-${idx}`} className="text-center align-top px-2 w-1/4">
                        <p className="text-slate-700 mb-6 font-semibold">{sig.role}</p>
                        <p className="text-slate-400 mb-1">{sig.name}</p>
                        <p className="text-slate-400 text-[11px]">วันที่: {sig.date}</p>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintOpen(false)}
              className="h-8 text-xs text-slate-600"
            >
              ปิดหน้าต่าง
            </Button>
            <Button
              size="sm"
              onClick={printIframe}
              className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              พิมพ์ใบโอนออกสินค้า
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
