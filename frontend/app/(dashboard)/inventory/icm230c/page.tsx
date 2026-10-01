"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, FileSpreadsheet,
  ChevronLeft, ChevronRight, Plus, Calendar,
  Building2, Warehouse, Car, CheckCircle2,
  AlertCircle, X, ExternalLink, ArrowRight, Eye, Trash2, Truck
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

const PAGE_SIZE = 10

const getTodayDateFormatted = () => {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface ReceiveReturnItem {
  status: string | null
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  frame_no: string
  item_code: string
  item_name: string | null
  color_code: string | null
  color_name: string | null
  from_whs: string
  from_whs_name: string | null
  to_whs: string
  to_whs_name: string | null
  qty: number
  unit_cost: number
  total_amount: number
  transfer_amount: number
  ref_doc: string | null
  ref_date: number | null
  ref_date_formatted: string | null
  remarks_1: string | null
  remarks_2: string | null
  description: string | null
}

interface LookupOption {
  code: string
  name: string
}

interface ChassisOption {
  frame_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  unit_cost: number
}

interface ItemLineForm {
  frame_no: string
  item_code: string
  item_name: string
  engine_no: string
  color_code: string
  color_name: string
  from_whs: string
  to_whs: string
  qty: number
  unit_cost: number
  transfer_amount: number
  ref_doc: string
  ref_date: string
  remarks_1: string
  remarks_2: string
  description: string
}

export default function ICM230CPage() {
  const router = useRouter()

  // ── States: Data & List ──
  const [items, setItems] = useState<ReceiveReturnItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── States: Filters (2-Row Balanced Filter Bar per Rule 20) ──
  const [searchQuery, setSearchQuery] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("ALL")
  const [whsFilter, setWhsFilter] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")

  // ── States: Lookups ──
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [chassisList, setChassisList] = useState<ChassisOption[]>([])

  // ── States: Multi-Step Wizard Modal (Rule 13, 27 & 31) ──
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [saving, setSaving] = useState(false)

  // Wizard Header State (Step 1 - SCRN01 / SCRN06)
  const [wizCompany, setWizCompany] = useState("99")
  const [wizBranch, setWizBranch] = useState("00")
  const [wizDocCode, setWizDocCode] = useState("220")
  const [wizDocDate, setWizDocDate] = useState(getTodayDateFormatted())
  const [wizFromWhs, setWizFromWhs] = useState("W00")
  const [wizToWhs, setWizToWhs] = useState("GD1")
  const [wizDescription, setWizDescription] = useState("")
  const [wizDefaultTransport, setWizDefaultTransport] = useState(0)
  const [wizHeaderRemarks1, setWizHeaderRemarks1] = useState("")
  const [wizHeaderRemarks2, setWizHeaderRemarks2] = useState("")

  // Wizard Current Line Input State (Step 2 - SCRN02)
  const [lineFrameNo, setLineFrameNo] = useState("")
  const [lineItemCode, setLineItemCode] = useState("")
  const [lineItemName, setLineItemName] = useState("")
  const [lineEngineNo, setLineEngineNo] = useState("")
  const [lineColorCode, setLineColorCode] = useState("")
  const [lineColorName, setLineColorName] = useState("")
  const [lineQty, setLineQty] = useState(1)
  const [lineUnitCost, setLineUnitCost] = useState(0)
  const [lineTransferAmount, setLineTransferAmount] = useState(0)
  const [lineRefDoc, setLineRefDoc] = useState("")
  const [lineRefDate, setLineRefDate] = useState(getTodayDateFormatted())
  const [lineRemarks1, setLineRemarks1] = useState("")
  const [lineRemarks2, setLineRemarks2] = useState("")
  const [chassisLookupWarning, setChassisLookupWarning] = useState("")
  const [isLookingUpChassis, setIsLookingUpChassis] = useState(false)

  // Wizard Lines List (Step 3 - SFL03 Subfile)
  const [wizardItems, setWizardItems] = useState<ItemLineForm[]>([])

  // ── States: F4 Lookups & Print Dialog ──
  const [isChassisModalOpen, setIsChassisModalOpen] = useState(false)
  const [chassisSearchQuery, setChassisSearchQuery] = useState("")
  const [chassisWhsFilter, setChassisWhsFilter] = useState("W00")
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [printDoc, setPrintDoc] = useState<{
    header: any
    items: any[]
  } | null>(null)

  // ── 1. Fetch Lookups from backend ──
  const fetchLookups = useCallback(async () => {
    try {
      const [whRes, clRes] = await Promise.all([
        fetch("/api/v1/inv/lookups/warehouses"),
        fetch("/api/v1/inv/lookups/colors"),
      ])
      if (whRes.ok) {
        const whData = await whRes.json()
        setWarehouses(whData)
      }
      if (clRes.ok) {
        const clData = await clRes.json()
        setColors(clData)
      }
    } catch (e) {
      console.error("Error loading lookups:", e)
    }
  }, [])

  // ── 2. Fetch Chassis List for F4 Modal ──
  const fetchChassisList = useCallback(async (search = "", whs = "W00") => {
    try {
      const params = new URLSearchParams()
      if (search) params.append("search", search)
      if (whs && whs !== "ALL") params.append("whs", whs)
      params.append("limit", "100")
      const res = await fetch(`/api/v1/inv/lookups/chassis?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setChassisList(data)
      }
    } catch (e) {
      console.error("Error fetching chassis list:", e)
    }
  }, [])

  // ── 3. Fetch ICM230 Transfer List ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (docCodeFilter && docCodeFilter !== "ALL") params.append("doc_code", docCodeFilter)
      if (whsFilter && whsFilter !== "ALL") params.append("from_whs", whsFilter)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (searchQuery.trim()) params.append("search", searchQuery.trim())
      params.append("limit", "500")

      const res = await fetch(`/api/v1/inv/icm230?${params.toString()}`)
      if (!res.ok) throw new Error("Failed to load records")
      const data = await res.json()
      setItems(data.items || [])
    } catch (err) {
      console.error("Fetch data error:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [docCodeFilter, whsFilter, filterDateFrom, filterDateTo, searchQuery])

  useEffect(() => {
    fetchLookups()
    fetchData()
  }, [fetchLookups, fetchData])

  // Open F4 Chassis Lookup Modal
  const handleOpenChassisLookup = () => {
    setChassisSearchQuery("")
    setChassisWhsFilter(wizFromWhs || "W00")
    fetchChassisList("", wizFromWhs || "W00")
    setIsChassisModalOpen(true)
  }

  // Select a chassis from F4 Modal
  const handleSelectChassis = (c: ChassisOption) => {
    setLineFrameNo(c.frame_no)
    setLineItemCode(c.item_code)
    setLineItemName(c.item_name)
    const matchedColor = colors.find((x) => x.code === c.color_code)
    setLineColorCode(c.color_code || (matchedColor ? matchedColor.code : ""))
    setLineColorName(c.color_name || (matchedColor ? matchedColor.name : ""))
    setLineUnitCost(c.unit_cost || 0)
    setChassisLookupWarning("")
    setIsChassisModalOpen(false)
  }

  // Direct 2-Way Frame No Lookup (Auto-fill on blur or Enter)
  const handleFrameNoLookup = async (frameNoToSearch: string) => {
    const clean = frameNoToSearch.trim()
    if (!clean) {
      setChassisLookupWarning("")
      return
    }
    if (lineItemCode && lineFrameNo === clean) return

    setIsLookingUpChassis(true)
    setChassisLookupWarning("")
    try {
      const url = new URL("/api/v1/inv/lookups/chassis", window.location.origin)
      url.searchParams.set("search", clean)
      if (wizFromWhs && wizFromWhs !== "ALL") {
        url.searchParams.set("whs", wizFromWhs)
      }
      url.searchParams.set("limit", "10")
      const res = await fetch(url.toString())
      if (res.ok) {
        const data: ChassisOption[] = await res.json()
        const exact = data.find((c) => c.frame_no.toUpperCase() === clean.toUpperCase()) || (data.length === 1 ? data[0] : null)
        if (exact) {
          handleSelectChassis(exact)
          setChassisLookupWarning("")
        } else if (data.length > 1) {
          setChassisSearchQuery(clean)
          setIsChassisModalOpen(true)
          setChassisLookupWarning(`พบ ${data.length} รายการที่ใกล้เคียง กรุณาเลือกจากหน้าต่างค้นหา`)
        } else {
          setChassisLookupWarning(`⚠️ ไม่พบเลขคัสซี "${clean}" ในคลัง ${wizFromWhs || "W00"}`)
        }
      } else {
        setChassisLookupWarning("⚠️ เกิดข้อผิดพลาดในการตรวจสอบเลขคัสซี")
      }
    } catch (err) {
      console.error("Frame lookup error:", err)
    } finally {
      setIsLookingUpChassis(false)
    }
  }

  // Auto-fill color name when color code changes
  useEffect(() => {
    if (lineColorCode) {
      const found = colors.find((c) => c.code === lineColorCode)
      if (found) setLineColorName(found.name)
    }
  }, [lineColorCode, colors])

  // Update auto description in wizard header
  useEffect(() => {
    setWizDescription(`${wizToWhs} Rec. From ${wizFromWhs}`)
  }, [wizFromWhs, wizToWhs])

  // Pagination & Filtering
  const filteredItems = useMemo(() => {
    return items
  }, [items])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.qty || 0), 0)
  }, [filteredItems])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

  const totalTransfer = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.transfer_amount || 0), 0)
  }, [filteredItems])

  const resetLineForm = () => {
    setLineFrameNo("")
    setLineItemCode("")
    setLineItemName("")
    setLineEngineNo("")
    setLineColorCode("")
    setLineColorName("")
    setLineQty(1)
    setLineUnitCost(0)
    setLineTransferAmount(wizDefaultTransport || 0)
    setLineRefDoc("")
    setLineRefDate(getTodayDateFormatted())
    setLineRemarks1("")
    setLineRemarks2("")
    setChassisLookupWarning("")
    setIsLookingUpChassis(false)
  }

  // Add Item to Wizard Subfile List (Step 2 -> Step 3)
  const handleAddLineToWizard = () => {
    if (!lineFrameNo.trim()) {
      alert("กรุณาระบุเลขคัสซี/ตัวถัง (Frame No)")
      return
    }
    const newLine: ItemLineForm = {
      frame_no: lineFrameNo.trim(),
      item_code: lineItemCode.trim(),
      item_name: lineItemName.trim(),
      engine_no: lineEngineNo.trim(),
      color_code: lineColorCode.trim(),
      color_name: lineColorName.trim(),
      from_whs: wizFromWhs,
      to_whs: wizToWhs,
      qty: Number(lineQty) || 1,
      unit_cost: Number(lineUnitCost) || 0,
      transfer_amount: Number(lineTransferAmount) || 0,
      ref_doc: lineRefDoc.trim() || wizDocCode,
      ref_date: lineRefDate.trim() || wizDocDate,
      remarks_1: lineRemarks1.trim() || wizHeaderRemarks1,
      remarks_2: lineRemarks2.trim() || wizHeaderRemarks2,
      description: wizDescription.trim(),
    }

    setWizardItems((prev) => [...prev, newLine])
    resetLineForm()
  }

  const handleRemoveLineFromWizard = (index: number) => {
    setWizardItems((prev) => prev.filter((_, i) => i !== index))
  }

  // Submit / Save Wizard (Step 3 -> Backend)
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
        from_whs: wizFromWhs,
        to_whs: wizToWhs,
        transfer_amount: Number(wizDefaultTransport) || 0,
        remarks_1: wizHeaderRemarks1,
        remarks_2: wizHeaderRemarks2,
        description: wizDescription,
        items: wizardItems.map((it) => ({
          frame_no: it.frame_no,
          item_code: it.item_code,
          item_name: it.item_name,
          engine_no: it.engine_no,
          color_code: it.color_code,
          color_name: it.color_name,
          from_whs: it.from_whs,
          to_whs: it.to_whs,
          qty: it.qty,
          unit_cost: it.unit_cost,
          transfer_amount: it.transfer_amount,
          ref_doc: it.ref_doc,
          ref_date: it.ref_date,
          remarks_1: it.remarks_1,
          remarks_2: it.remarks_2,
          description: it.description,
        })),
      }

      const res = await fetch("/api/v1/inv/icm230", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
      }

      const result = await res.json()
      alert(result.message || "บันทึกรับรถจากอู่ต่อเติมสำเร็จ")

      // Set print modal ready for this document
      setPrintDoc({
        header: {
          company_code: wizCompany,
          branch_code: wizBranch,
          doc_code: wizDocCode,
          doc_no: result.doc_no,
          doc_date_formatted: wizDocDate,
          from_whs: wizFromWhs,
          from_whs_name: warehouses.find((w) => w.code === wizFromWhs)?.name || wizFromWhs,
          to_whs: wizToWhs,
          to_whs_name: warehouses.find((w) => w.code === wizToWhs)?.name || wizToWhs,
          description: wizDescription,
          total_qty: wizardItems.reduce((a, c) => a + c.qty, 0),
          total_amount: wizardItems.reduce((a, c) => a + c.qty * c.unit_cost, 0),
          total_transfer_amount: wizardItems.reduce((a, c) => a + c.transfer_amount, 0),
          remarks_1: wizHeaderRemarks1,
          remarks_2: wizHeaderRemarks2,
        },
        items: wizardItems,
      })

      // Move to step 4 (Printing / Confirmation)
      setWizardStep(4)
      fetchData()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  // Cancel Voucher action
  const handleCancelVoucher = async (item: ReceiveReturnItem) => {
    if (!confirm(`คุณต้องการยกเลิกเอกสารรับรถจากอู่ต่อเติมเลขที่ ${item.doc_code}/${item.doc_no} ใช่หรือไม่?`)) {
      return
    }
    try {
      const res = await fetch(`/api/v1/inv/icm230/${item.doc_code}/${item.doc_no}/cancel`, {
        method: "POST",
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      alert(`ยกเลิกเอกสาร ${item.doc_code}/${item.doc_no} เรียบร้อยแล้ว`)
      fetchData()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    }
  }

  // Open Print Preview for existing record
  const handleOpenPrintPreview = async (item: ReceiveReturnItem) => {
    try {
      const res = await fetch(`/api/v1/inv/icm230/${item.doc_code}/${item.doc_no}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายละเอียดเอกสารได้")
      const data = await res.json()
      setPrintDoc({
        header: data,
        items: data.items || [],
      })
      setIsPrintOpen(true)
    } catch (e: any) {
      alert(e.message || "ไม่สามารถเปิดดูเอกสารเพื่อพิมพ์ได้")
    }
  }

  // Reset & Open Wizard
  const handleOpenNewWizard = () => {
    setWizCompany("99")
    setWizBranch("00")
    setWizDocCode("220")
    setWizDocDate(getTodayDateFormatted())
    setWizFromWhs("W00")
    setWizToWhs("GD1")
    setWizDescription("")
    setWizDefaultTransport(0)
    setWizHeaderRemarks1("")
    setWizHeaderRemarks2("")
    setWizardItems([])
    resetLineForm()
    setWizardStep(1)
    setIsWizardOpen(true)
  }

  // Isolated Iframe A4 Print Execution (Rule 23)
  const handleExecutePrint = (elemId: string, titleDoc: string) => {
    const elem = document.getElementById(elemId)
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
          <title>${titleDoc}</title>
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
            .grid-cols-3 { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
            .grid-cols-4 { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
            .gap-4 { gap: 16px !important; }
            .space-y-1 > * + * { margin-top: 4px; }
            .space-y-4 > * + * { margin-top: 16px; }
            .p-1\\.5 { padding: 5px 7px !important; }
            .p-2 { padding: 6px 8px !important; }
            .p-3 { padding: 10px 12px !important; }
            .p-6 { padding: 16px !important; }
            .pb-3 { padding-bottom: 10px !important; }
            .pt-2 { padding-top: 6px !important; }
            .pt-8 { padding-top: 28px !important; }
            .mt-1 { margin-top: 4px !important; }
            .mt-6 { margin-top: 24px !important; }
            .mt-8 { margin-top: 30px !important; }
            .rounded { border-radius: 4px !important; }
            .border { border: 1px solid #cbd5e1 !important; }
            .border-b { border-bottom: 1px solid #cbd5e1 !important; }
            .border-t { border-top: 1px solid #cbd5e1 !important; }
            .bg-white { background-color: #ffffff !important; }
            .bg-slate-50 { background-color: #f8fafc !important; }
            .bg-slate-100 { background-color: #f1f5f9 !important; }
            .bg-blue-50 { background-color: #eff6ff !important; }
            .text-blue-700 { color: #1d4ed8 !important; }
            .text-blue-800 { color: #1e40af !important; }
            .text-blue-900 { color: #1e3a8a !important; }
            .text-amber-700 { color: #b45309 !important; }
            .text-amber-800 { color: #92400e !important; }
            .text-emerald-700 { color: #047857 !important; }
            .text-slate-400 { color: #94a3b8 !important; }
            .text-slate-500 { color: #64748b !important; }
            .text-slate-600 { color: #475569 !important; }
            .text-slate-700 { color: #334155 !important; }
            .text-slate-800 { color: #1e293b !important; }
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

  // Keyboard Shortcuts (F1, F3, F5, F6, F8, Enter, ArrowUp, ArrowDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isWizardOpen || isChassisModalOpen || isPrintOpen) {
        if (e.key === "Escape") {
          setIsWizardOpen(false)
          setIsChassisModalOpen(false)
          setIsPrintOpen(false)
        }
        return
      }

      if (e.key === "F1") {
        e.preventDefault()
        handleOpenNewWizard()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F8" || e.key === "Enter") {
        e.preventDefault()
        const base = (page - 1) * PAGE_SIZE
        const localIdx = selectedRowIndex !== null ? selectedRowIndex - base : 0
        const selected = currentPageItems[localIdx] || currentPageItems[0]
        if (selected) handleOpenPrintPreview(selected)
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          const base = (page - 1) * PAGE_SIZE
          const currentLocal = prev !== null ? prev - base : 0
          const nextLocal = Math.min(currentLocal + 1, currentPageItems.length - 1)
          return base + nextLocal
        })
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          const base = (page - 1) * PAGE_SIZE
          const currentLocal = prev !== null ? prev - base : 0
          const prevLocal = Math.max(currentLocal - 1, 0)
          return base + prevLocal
        })
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isWizardOpen, isChassisModalOpen, isPrintOpen, currentPageItems, selectedRowIndex, page, router, fetchData])

  // Export Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICM230C",
      reportTitle: "บันทึก/แก้ไข รับรถจากอู่ต่อเติม (Receive Return from Workshop)",
      params: {
        doc_code: docCodeFilter,
        from_whs: whsFilter,
        date_from: filterDateFrom,
        date_to: filterDateTo,
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "เอกสาร",
        "เลขคัสซี/ตัวถัง",
        "รหัสสินค้า",
        "รายละเอียดสินค้า",
        "สี",
        "จากอู่",
        "เข้าคลัง",
        "จำนวน",
        "ต้นทุน/หน่วย",
        "ค่าขนส่ง",
        "มูลค่ารวม (บาท)",
        "สถานะ",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        `${r.doc_code}/${r.doc_no}`,
        r.frame_no,
        r.item_code,
        r.item_name || "-",
        r.color_name || r.color_code || "-",
        r.from_whs,
        r.to_whs,
        r.qty,
        r.unit_cost,
        r.transfer_amount,
        r.total_amount,
        r.status === "A" ? "ปกติ" : "ยกเลิก",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนรับกลับ": `${totalQty} คัน`,
        "รวมค่าขนส่ง": totalTransfer,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* ── Header Title & Actions ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICM230C
            </span>
            <span className="text-sm font-bold text-slate-800">
              บันทึก/แก้ไข รับรถจากอู่ต่อเติม (Receive Return from Workshop)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              RECEIVE RETURN / WORKSHOP
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleOpenNewWizard}
              className="h-8 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
              title="จัดทำใบรับรถจากอู่ (F1)"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              จัดทำใบรับรถจากอู่ (F1)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-8 px-2.5 text-xs text-slate-600 border-slate-200"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-8 px-2.5 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              title="ส่งออก Excel"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              Excel
            </Button>
          </div>
        </div>

        {/* ── 2-Row Balanced Filter Bar (Rule 20) ── */}
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-col gap-2">
          {/* Row 1: Search, Doc Type, Warehouse */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                placeholder="ค้นหาเลขคัสซี, รหัสสินค้า, เลขที่เอกสาร, บันทึก..."
                className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-medium whitespace-nowrap">ประเภทเอกสาร:</span>
              <select
                value={docCodeFilter}
                onChange={(e) => { setDocCodeFilter(e.target.value); setPage(1); }}
                className="h-8 px-2 text-xs bg-white border border-slate-200 rounded shadow-sm"
              >
                <option value="ALL">ทั้งหมด (ทุกประเภท)</option>
                <option value="220">220 - รับสินค้าระหว่างคลัง (Receive Return)</option>
                <option value="221">221 - โอน/รับสินค้าระหว่างคลัง</option>
                <option value="222">222 - โอนสินค้าระหว่างสไตร์</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-medium whitespace-nowrap">คลังสินค้า:</span>
              <select
                value={whsFilter}
                onChange={(e) => { setWhsFilter(e.target.value); setPage(1); }}
                className="h-8 px-2 text-xs bg-white border border-slate-200 rounded shadow-sm max-w-[180px]"
              >
                <option value="ALL">ทุกคลังสินค้า</option>
                {warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} - {w.name}
                  </option>
                ))}
              </select>
            </div>

            {(searchQuery || docCodeFilter !== "ALL" || whsFilter !== "ALL" || filterDateFrom || filterDateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery("")
                  setDocCodeFilter("ALL")
                  setWhsFilter("ALL")
                  setFilterDateFrom("")
                  setFilterDateTo("")
                  setPage(1)
                }}
                className="h-8 px-2 text-xs text-slate-500 hover:text-slate-700"
              >
                ล้างตัวกรอง
              </Button>
            )}
          </div>

          {/* Row 2: Date Pickers and Quick Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-dashed border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 text-xs text-slate-600">
                <span className="font-medium whitespace-nowrap">ตั้งแต่วันที่:</span>
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                  placeholder="DD/MM/YY"
                  className="h-7 w-28 text-xs bg-white"
                />
              </div>

              <div className="flex items-center gap-1 text-xs text-slate-600">
                <span className="font-medium whitespace-nowrap">ถึงวันที่:</span>
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                  placeholder="DD/MM/YY"
                  className="h-7 w-28 text-xs bg-white"
                />
              </div>

              <div className="flex items-center gap-1 ml-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date()
                    const dd = String(today.getDate()).padStart(2, "0")
                    const mm = String(today.getMonth() + 1).padStart(2, "0")
                    const yy = String(today.getFullYear()).slice(-2)
                    setFilterDateFrom(`${dd}/${mm}/${yy}`)
                    setFilterDateTo(`${dd}/${mm}/${yy}`)
                    setPage(1)
                  }}
                  className="h-6 px-2 text-[11px] text-slate-600 border-slate-200"
                >
                  วันนี้
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date()
                    const mm = String(today.getMonth() + 1).padStart(2, "0")
                    const yy = String(today.getFullYear()).slice(-2)
                    setFilterDateFrom(`01/${mm}/${yy}`)
                    setFilterDateTo(`31/${mm}/${yy}`)
                    setPage(1)
                  }}
                  className="h-6 px-2 text-[11px] text-slate-600 border-slate-200"
                >
                  เดือนนี้
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded font-medium">
                💡 ดับเบิลคลิกแถว หรือกด Enter เพื่อพิมพ์ใบรับรถ (Voucher)
              </span>
              <div className="text-[11px] text-slate-500 font-mono">
                แสดง {currentPageItems.length} รายการ (พบ {filteredItems.length} ทั้งหมด)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Data Grid (SFL / SFL03) ── */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              <TableRow className="h-8">
                <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-20 font-bold">วันที่</TableHead>
                <TableHead className="w-24 font-bold">เลขที่เอกสาร</TableHead>
                <TableHead className="w-36 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                <TableHead className="w-20 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[140px] font-bold">รายละเอียดสินค้า</TableHead>
                <TableHead className="w-32 min-w-[120px] font-bold">สี</TableHead>
                <TableHead className="w-20 text-center font-bold">จากอู่</TableHead>
                <TableHead className="w-20 text-center font-bold">เข้าคลัง</TableHead>
                <TableHead className="w-12 text-right font-bold">จำนวน</TableHead>
                <TableHead className="w-24 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                <TableHead className="w-20 text-right font-bold text-amber-700">ค่าขนส่ง</TableHead>
                <TableHead className="w-28 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                <TableHead className="w-16 text-center font-bold">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-40 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลรับรถจากอู่ต่อเติมจาก AS/400 (BIKIT2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-40 text-center text-slate-400">
                    ไม่พบข้อมูลการรับรถจากอู่ต่อเติมตามเงื่อนไขที่กำหนด
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  const isCancelled = r.status === "I"

                  return (
                    <TableRow
                      key={`row-${r.doc_code}-${r.doc_no}-${r.seq_no}-${idx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      onDoubleClick={() => handleOpenPrintPreview(r)}
                      title="คลิกเพื่อเลือก / ดับเบิลคลิกเพื่อพิมพ์ใบรับรถ (Voucher) / กด Enter"
                      className={cn(
                        "h-8 py-1 px-2.5 cursor-pointer transition-colors select-none",
                        isCancelled
                          ? "bg-slate-50/60 opacity-60 line-through text-slate-400"
                          : isSelected
                            ? "bg-blue-50 text-blue-900 border-l-2 border-l-blue-600 font-semibold"
                            : "hover:bg-slate-50/80 text-slate-700"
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
                      <TableCell className="font-mono text-[11px] text-slate-600 py-1">
                        {r.item_code}
                      </TableCell>
                      <TableCell className="font-bold text-blue-800 truncate py-1">
                        {r.item_name || "-"}
                      </TableCell>
                      <TableCell className="w-32 min-w-[120px] py-1 text-slate-700 text-[11px] leading-tight break-words">
                        {r.color_name || r.color_code || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-amber-700 font-semibold py-1" title={r.from_whs_name ? `${r.from_whs} — ${r.from_whs_name}` : r.from_whs}>
                        <span>{r.from_whs}</span>
                        {r.from_whs_name && <span className="block text-[10px] text-slate-500 font-sans truncate max-w-[80px] mx-auto">{r.from_whs_name}</span>}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-blue-700 font-semibold py-1" title={r.to_whs_name ? `${r.to_whs} — ${r.to_whs_name}` : r.to_whs}>
                        <span>{r.to_whs}</span>
                        {r.to_whs_name && <span className="block text-[10px] text-slate-500 font-sans truncate max-w-[80px] mx-auto">{r.to_whs_name}</span>}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-blue-900 font-bold py-1">
                        {r.qty}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-800 py-1">
                        {formatCurrency(r.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-amber-800 font-semibold py-1">
                        {formatCurrency(r.transfer_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-blue-950 py-1">
                        {formatCurrency(r.total_amount)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        {isCancelled ? (
                          <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700 border-red-200">
                            ยกเลิก
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                            ปกติ
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenPrintPreview(r)}
                            title="พิมพ์ใบรับรถจากอู่ (ICM113)"
                            className="p-1 text-slate-500 hover:text-blue-600 rounded hover:bg-blue-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {!isCancelled && (
                            <button
                              onClick={() => handleCancelVoucher(r)}
                              title="ยกเลิกเอกสาร"
                              className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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
      </div>

      {/* ── Footer Bar & Summary Cards (Rule 27 & 31) ── */}
      <div className="p-2.5 bg-white border-t border-slate-200 shadow-sm sticky bottom-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Summary Boxes */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5 text-slate-600">
              <span>รายการที่เลือก:</span>
              <span className="font-mono font-bold text-blue-700">
                {selectedRowIndex !== null ? selectedRowIndex + 1 : 0}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-600">
              <span>รวมรับกลับ:</span>
              <span className="font-mono font-bold text-blue-900">
                {totalQty} คัน
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-600">
              <span>รวมค่าขนส่ง:</span>
              <span className="font-mono font-bold text-amber-700">
                {formatCurrency(totalTransfer)} บาท
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-600">
              <span>มูลค่ารวมทั้งสิ้น:</span>
              <span className="font-mono font-bold text-blue-700 text-sm">
                {formatCurrency(totalAmount)} บาท
              </span>
            </div>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(1)}
              className="h-7 px-2 text-xs"
            >
              หน้าแรก
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="text-xs font-mono text-slate-600 px-1">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(totalPages)}
              className="h-7 px-2 text-xs"
            >
              หน้าสุดท้าย
            </Button>

            <Button
              size="sm"
              onClick={() => router.push("/inventory")}
              className="h-7 px-3 text-xs bg-red-600 hover:bg-red-700 text-white font-semibold ml-2"
              title="ออกสู่เมนูหลัก (F3)"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          4-STEP WIZARD MODAL: บันทึกรับรถจากอู่ต่อเติม (SCRN01, SCRN02, SFL03, SCRN04/05)
      ───────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl">
          {/* Wizard Header Bar */}
          <div className="p-4 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-blue-200" />
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  จัดทำใบรับรถจากอู่ต่อเติม (Receive Return from Workshop)
                </DialogTitle>
                <div className="text-[11px] text-blue-200 font-mono">
                  ICM230 — Step {wizardStep} of 4:{" "}
                  {wizardStep === 1 && "กำหนดหัวเอกสารและคลังสินค้า"}
                  {wizardStep === 2 && "ระบุรายการรถยนต์และต้นทุน"}
                  {wizardStep === 3 && "ตรวจสอบสรุปและยืนยันการรับเข้าคลัง"}
                  {wizardStep === 4 && "พิมพ์แบบฟอร์มใบรับรถเข้าคลัง"}
                </div>
              </div>
            </div>
            <button
              onClick={() => setIsWizardOpen(false)}
              className="text-blue-200 hover:text-white rounded p-1"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Stepper Progress Bar */}
          <div className="bg-slate-100 px-6 py-2 border-b border-slate-200 flex items-center justify-between text-xs">
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep >= 1 ? "text-blue-700" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep >= 1 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-600")}>
                1
              </span>
              <span>หัวเอกสาร (SCRN01)</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep >= 2 ? "text-blue-700" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep >= 2 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-600")}>
                2
              </span>
              <span>รายการรถยนต์ (SCRN02)</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep >= 3 ? "text-blue-700" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep >= 3 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-600")}>
                3
              </span>
              <span>สรุปและบันทึก (SCRN04)</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep === 4 ? "text-emerald-700" : "text-slate-400")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep === 4 ? "bg-emerald-600 text-white" : "bg-slate-300 text-slate-600")}>
                4
              </span>
              <span>พิมพ์ใบรับรถ (ICM113)</span>
            </div>
          </div>

          {/* Wizard Body Content */}
          <div className="flex-1 p-5 overflow-y-auto">
            {/* ── STEP 1: หัวเอกสาร (SCRN01 / SCRN06) ── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">บริษัท</label>
                    <input
                      disabled
                      value={`${wizCompany} — บ.ระยองอีซูซุเซลส์ จก.`}
                      className="w-full h-8 px-2 text-xs bg-slate-200/80 rounded border border-slate-300 text-red-700 font-bold [&&]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">สาขา</label>
                    <input
                      disabled
                      value={`${wizBranch} — สำนักงานใหญ่`}
                      className="w-full h-8 px-2 text-xs bg-slate-200/80 rounded border border-slate-300 text-red-700 font-bold [&&]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">ประเภทเอกสาร</label>
                    <select
                      value={wizDocCode}
                      onChange={(e) => setWizDocCode(e.target.value)}
                      className="w-full h-8 px-2 text-xs bg-white rounded border border-slate-300 font-bold text-blue-700 shadow-sm"
                    >
                      <option value="220">220 — รับสินค้าระหว่างคลัง (Receive Return)</option>
                      <option value="221">221 — โอน/รับสินค้าระหว่างคลัง</option>
                      <option value="222">222 — โอนสินค้าระหว่างสไตร์</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 mb-1 block">วันที่เอกสาร</label>
                    <AS400DatePicker
                      value={wizDocDate}
                      onChange={setWizDocDate}
                      className="h-8 w-full text-xs font-mono font-bold bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* คลังสินค้า */}
                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                      <Warehouse className="h-4 w-4 text-blue-600" />
                      เส้นทางโอนย้ายสินค้า
                    </h4>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">จากอู่ต่อเติมต้นทาง</label>
                      <select
                        value={wizFromWhs}
                        onChange={(e) => setWizFromWhs(e.target.value)}
                        className="w-full h-8 px-2 text-xs bg-white rounded border border-slate-300 text-slate-800 font-semibold"
                      >
                        {warehouses.map((w) => (
                          <option key={`f-${w.code}`} value={w.code}>
                            {w.code} — {w.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">ไปยังคลังสินค้าปลายทาง</label>
                      <select
                        value={wizToWhs}
                        onChange={(e) => setWizToWhs(e.target.value)}
                        className="w-full h-8 px-2 text-xs bg-white rounded border border-slate-300 text-slate-800 font-semibold"
                      >
                        {warehouses.map((w) => (
                          <option key={`t-${w.code}`} value={w.code}>
                            {w.code} — {w.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">ค่าขนส่งรวม / ค่าบริการโอนย้าย (บาท)</label>
                      <AS400AmountInput
                        value={wizDefaultTransport}
                        onChange={setWizDefaultTransport}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">คำอธิบายรายการ</label>
                      <Input
                        maxLength={30}
                        value={wizDescription}
                        onChange={(e) => setWizDescription(e.target.value)}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                  </div>

                  {/* เอกสารอ้างอิงและบันทึก */}
                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                      <Building2 className="h-4 w-4 text-indigo-600" />
                      ข้อมูลอ้างอิงและบันทึกเพิ่มเติม
                    </h4>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1 block">เลขที่เอกสารอ้างอิง</label>
                        <Input
                          maxLength={15}
                          value={lineRefDoc}
                          onChange={(e) => setLineRefDoc(e.target.value)}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700 mb-1 block">วันที่เอกสารอ้างอิง</label>
                        <AS400DatePicker
                          value={lineRefDate}
                          onChange={setLineRefDate}
                          className="h-8 w-full text-xs font-mono bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">บันทึกเพิ่มเติม 1</label>
                      <Input
                        maxLength={30}
                        value={wizHeaderRemarks1}
                        onChange={(e) => setWizHeaderRemarks1(e.target.value)}
                        className="h-8 text-xs bg-white border-slate-300"
                      />
                      <div className="flex flex-wrap gap-1 pt-1">
                        {["ตรวจสภาพเรียบร้อย", "รับมอบรถจากอู่ต่อเติม", "ติดตั้งกระบะเรียบร้อย", "ทำสีใหม่เรียบร้อย"].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setWizHeaderRemarks1(chip)}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-800 rounded border border-slate-200 transition-colors cursor-pointer"
                          >
                            +{chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">บันทึกเพิ่มเติม 2</label>
                      <Input
                        maxLength={30}
                        value={wizHeaderRemarks2}
                        onChange={(e) => setWizHeaderRemarks2(e.target.value)}
                        className="h-8 text-xs bg-white border-slate-300"
                      />
                      <div className="flex flex-wrap gap-1 pt-1">
                        {["นำรถเข้าเก็บสต็อกพร้อมขาย", "พร้อมส่งมอบลูกค้า", "รอตรวจสอบเอกสาร", "ส่งมอบโชว์รูม"].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setWizHeaderRemarks2(chip)}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-800 rounded border border-slate-200 transition-colors cursor-pointer"
                          >
                            +{chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: ระบุรายการรถยนต์ (SCRN02 / SCRN03 / SFLSER) ── */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="bg-blue-50/70 p-3.5 rounded-lg border border-blue-200">
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-blue-200/60">
                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-blue-700" />
                      <span className="text-xs font-bold text-blue-900">
                        ป้อนรายการรถยนต์ที่จะรับคืนจากอู่ (Add Vehicle Line Item)
                      </span>
                    </div>

                    <Button
                      size="sm"
                      onClick={handleOpenChassisLookup}
                      className="h-7 px-2.5 text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium"
                    >
                      <Search className="h-3 w-3 mr-1" />
                      ค้นหาเลขคัสซีรถยนต์ในอู่ (F4 Lookup)
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>เลขคัสซี / เลขตัวถัง <span className="text-red-500">*</span></span>
                        {isLookingUpChassis && (
                          <span className="text-[11px] text-blue-600 flex items-center gap-1 font-normal">
                            <RefreshCw className="h-3 w-3 animate-spin" /> กำลังตรวจ...
                          </span>
                        )}
                      </label>
                      <div className="flex gap-1.5">
                        <Input
                          maxLength={20}
                          value={lineFrameNo}
                          onChange={(e) => {
                            setLineFrameNo(e.target.value)
                            setChassisLookupWarning("")
                          }}
                          onBlur={() => handleFrameNoLookup(lineFrameNo)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault()
                              handleFrameNoLookup(lineFrameNo)
                            }
                          }}
                          className="h-8 text-xs font-mono font-bold bg-white"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleOpenChassisLookup}
                          className="h-8 px-2 text-xs bg-white text-blue-700 border-slate-300 hover:bg-blue-50"
                        >
                          F4
                        </Button>
                      </div>
                      {chassisLookupWarning && (
                        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded mt-1">
                          {chassisLookupWarning}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>รหัสสินค้า</span>
                        <span className="text-[10px] text-slate-500 font-normal">ล็อกตามคัสซี</span>
                      </label>
                      <Input
                        value={lineItemCode}
                        readOnly
                        disabled
                        className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 block">รายละเอียดสินค้า</label>
                      <Input
                        maxLength={30}
                        value={lineItemName}
                        onChange={(e) => setLineItemName(e.target.value)}
                        className="h-8 text-xs bg-white border-slate-300"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>สีรถยนต์</span>
                        {lineColorCode && <span className="text-[10px] text-blue-600 font-normal">ดึงจากสต็อก</span>}
                      </label>
                      <select
                        value={lineColorCode}
                        onChange={(e) => setLineColorCode(e.target.value)}
                        className="w-full h-8 px-2 text-xs bg-white rounded border border-slate-300 text-slate-800"
                      >
                        <option value="">-- เลือกสีรถยนต์ --</option>
                        {colors.map((c) => (
                          <option key={`col-${c.code}`} value={c.code}>
                            {c.code} — {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>จำนวน (คัน)</span>
                        <span className="text-[10px] text-slate-500 font-normal">1 คัน/คัสซี</span>
                      </label>
                      <Input
                        value={1}
                        readOnly
                        disabled
                        className="h-8 text-xs text-center font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>ต้นทุนต่อหน่วย (บาท)</span>
                        <span className="text-[10px] text-slate-500 font-normal">จากสต็อกจริง</span>
                      </label>
                      <AS400AmountInput
                        value={lineUnitCost}
                        disabled
                        readOnly
                        className="border-slate-200 bg-slate-50 font-mono font-bold text-red-700 dark:text-red-400 cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 text-amber-700 mb-1 block">ค่าขนส่ง/ค่าบริการ (บาท)</label>
                      <AS400AmountInput
                        value={lineTransferAmount}
                        onChange={setLineTransferAmount}
                        className="border-amber-300 font-semibold text-amber-800"
                      />
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-blue-200/60 flex items-center justify-between">
                    <div className="text-xs text-slate-500">
                      มูลค่ารวมคันนี้:{" "}
                      <span className="font-mono font-bold text-blue-900 text-sm">
                        {formatCurrency(lineQty * lineUnitCost)} บาท
                      </span>
                    </div>

                    <Button
                      size="sm"
                      onClick={handleAddLineToWizard}
                      className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      เพิ่มรายการรถคันนี้ลงในใบรับ
                    </Button>
                  </div>
                </div>

                {/* Subfile Table (SFL03) */}
                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
                  <div className="p-2.5 bg-slate-100/90 font-bold text-xs text-slate-700 flex items-center justify-between">
                    <span>รายการรถยนต์ในเอกสารนี้ ({wizardItems.length} รายการ)</span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      รวมทั้งสิ้น: {formatCurrency(wizardItems.reduce((a, c) => a + c.qty * c.unit_cost, 0))} บาท
                    </span>
                  </div>

                  <Table>
                    <TableHeader className="bg-slate-50 text-[11px]">
                      <TableRow className="h-7">
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="w-40">เลขคัสซี/ตัวถัง</TableHead>
                        <TableHead className="w-24">รหัสสินค้า</TableHead>
                        <TableHead>รายละเอียดสินค้า</TableHead>
                        <TableHead className="w-24">สี</TableHead>
                        <TableHead className="w-16 text-right">จำนวน</TableHead>
                        <TableHead className="w-28 text-right">ต้นทุน/หน่วย</TableHead>
                        <TableHead className="w-32 text-right">มูลค่ารวม</TableHead>
                        <TableHead className="w-12 text-center"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs">
                      {wizardItems.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="h-24 text-center text-slate-400">
                            ยังไม่มีรายการรถยนต์ — กรุณาระบุเลขคัสซีด้านบนแล้วกด "เพิ่มรายการ"
                          </TableCell>
                        </TableRow>
                      ) : (
                        wizardItems.map((it, idx) => (
                          <TableRow key={`wiz-line-${idx}`} className="h-8">
                            <TableCell className="text-center font-mono text-slate-500 py-1">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-bold text-slate-900 py-1">{it.frame_no}</TableCell>
                            <TableCell className="font-mono text-slate-600 py-1">{it.item_code}</TableCell>
                            <TableCell className="font-bold text-blue-900 py-1">{it.item_name || "-"}</TableCell>
                            <TableCell className="py-1">{it.color_name || it.color_code}</TableCell>
                            <TableCell className="text-right font-mono font-bold py-1">{it.qty}</TableCell>
                            <TableCell className="text-right font-mono py-1">{formatCurrency(it.unit_cost)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-blue-950 py-1">
                              {formatCurrency(it.qty * it.unit_cost)}
                            </TableCell>
                            <TableCell className="text-center py-1">
                              <button
                                onClick={() => handleRemoveLineFromWizard(idx)}
                                className="text-red-500 hover:text-red-700 p-1 rounded"
                                title="ลบรายการนี้"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* ── STEP 3: ตรวจสอบสรุปและบันทึก (SCRN04 / SCRN05) ── */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-200">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm mb-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ยืนยันการบันทึกรับรถจากอู่ต่อเติมเข้าคลังสินค้า
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    ระบบจะทำการปรับปรุงสต็อกย้ายรถยนต์จากอู่ต้นทาง{" "}
                    <span className="font-mono font-bold text-amber-900">{wizFromWhs}</span> เข้าสู่คลังสินค้าปลายทาง{" "}
                    <span className="font-mono font-bold text-blue-950">{wizToWhs}</span> พร้อมออกเลขที่เอกสารใหม่ในตาราง{" "}
                    <code className="font-mono text-xs bg-emerald-100 px-1 py-0.5 rounded">BIKNB1</code> และบันทึกประวัติลงแฟ้ม{" "}
                    <code className="font-mono text-xs bg-emerald-100 px-1 py-0.5 rounded">BIKIT2</code> ตามระเบียบ AS/400
                  </p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white p-3.5 rounded-lg border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-0.5">ประเภทเอกสาร</span>
                    <span className="font-mono font-bold text-blue-700 text-sm">{wizDocCode} (Receive Return)</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">วันที่เอกสาร</span>
                    <span className="font-mono font-bold text-slate-800 text-sm">{wizDocDate}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">จากอู่ต้นทาง</span>
                    <span className="font-mono font-bold text-amber-700 text-sm">{wizFromWhs}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block mb-0.5">ไปยังคลังสินค้า</span>
                    <span className="font-mono font-bold text-blue-800 text-sm">{wizToWhs}</span>
                  </div>
                </div>

                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
                  <div className="p-2.5 bg-slate-100 font-bold text-xs text-slate-700">
                    รายการรถยนต์ทั้งหมด ({wizardItems.length} คัน)
                  </div>
                  <Table>
                    <TableHeader className="bg-slate-50 text-[11px]">
                      <TableRow className="h-7">
                        <TableHead className="w-10 text-center">ลำดับ</TableHead>
                        <TableHead className="w-44">เลขคัสซี</TableHead>
                        <TableHead>รุ่นสินค้า</TableHead>
                        <TableHead className="w-24">สี</TableHead>
                        <TableHead className="w-16 text-right">จำนวน</TableHead>
                        <TableHead className="w-28 text-right">ต้นทุน/คัน</TableHead>
                        <TableHead className="w-32 text-right">มูลค่ารวม</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs">
                      {wizardItems.map((it, idx) => (
                        <TableRow key={`confirm-${idx}`} className="h-8">
                          <TableCell className="text-center font-mono py-1">{idx + 1}</TableCell>
                          <TableCell className="font-mono font-bold py-1">{it.frame_no}</TableCell>
                          <TableCell className="py-1">{it.item_name || it.item_code}</TableCell>
                          <TableCell className="py-1">{it.color_name || it.color_code}</TableCell>
                          <TableCell className="text-right font-mono font-bold py-1">{it.qty}</TableCell>
                          <TableCell className="text-right font-mono py-1">{formatCurrency(it.unit_cost)}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-blue-900 py-1">
                            {formatCurrency(it.qty * it.unit_cost)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Grand Total Summary Box */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>คำอธิบาย: <span className="font-medium text-slate-900">{wizDescription}</span></div>
                    <div>บันทึก: <span className="font-medium text-slate-900">{wizHeaderRemarks1}</span></div>
                  </div>

                  <div className="text-right space-y-1">
                    <div className="text-xs text-slate-500">รวมมูลค่าสุทธิทั้งสิ้น:</div>
                    <div className="text-xl font-mono font-bold text-blue-900">
                      {formatCurrency(wizardItems.reduce((a, c) => a + c.qty * c.unit_cost, 0))} บาท
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 4: พิมพ์แบบฟอร์มใบรับรถเข้าคลัง (ICM113 / Voucher Print) ── */}
            {wizardStep === 4 && printDoc && (
              <div className="space-y-4">
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    บันทึกเอกสารรับรถจากอู่ต่อเติมสำเร็จ เลขที่เอกสาร: {printDoc.header.doc_code}/{printDoc.header.doc_no}
                  </div>

                  <Button
                    size="sm"
                    onClick={() => handleExecutePrint("step4-printable-voucher", `ใบสำคัญรับรถจากอู่ต่อเติม - ${printDoc.header.doc_code}/${printDoc.header.doc_no}`)}
                    className="h-7 px-3 text-xs bg-blue-700 hover:bg-blue-800 text-white font-semibold"
                  >
                    <Printer className="h-3.5 w-3.5 mr-1" />
                    พิมพ์ใบสำคัญรับเข้าคลัง (ICM113)
                  </Button>
                </div>

                {/* Printable Voucher Paper */}
                <div id="step4-printable-voucher" className="bg-white p-6 rounded-lg border border-slate-300 shadow-md text-xs font-mono text-slate-900 space-y-4">
                  <div className="border-b pb-3 flex justify-between items-start">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                      <p className="text-[11px] text-slate-600 font-sans">
                        สาขา {printDoc.header.branch_code} — สำนักงานใหญ่ | เลขประจำตัวผู้เสียภาษี 0105524005128
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                        ICM113 / ICM230
                      </span>
                      <h1 className="text-sm font-bold text-slate-900 mt-1">
                        ใบสำคัญรับรถจากอู่ต่อเติม
                      </h1>
                      <p className="text-[10px] text-slate-500 font-mono">
                        (RECEIVE RETURN FROM WORKSHOP VOUCHER)
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs pb-3 border-b border-slate-200 bg-slate-50 p-3 rounded">
                    <div className="space-y-1">
                      <div>เลขที่เอกสาร: <strong className="text-blue-800">{printDoc.header.doc_code}/{printDoc.header.doc_no}</strong></div>
                      <div>วันที่เอกสาร: <strong>{printDoc.header.doc_date_formatted}</strong></div>
                      <div>จากอู่ต่อเติม: <strong className="text-amber-700">{printDoc.header.from_whs} — {printDoc.header.from_whs_name || "อู่ต่อเติม"}</strong></div>
                      <div>ไปยังคลังสินค้า: <strong className="text-blue-700">{printDoc.header.to_whs} — {printDoc.header.to_whs_name || "คลังสินค้า"}</strong></div>
                    </div>
                    <div className="text-right space-y-1">
                      <div>บริษัท: <strong>{printDoc.header.company_code} (บ.ระยองอีซูซุเซลส์ จก.)</strong></div>
                      <div>สาขา: <strong>{printDoc.header.branch_code} (สำนักงานใหญ่)</strong></div>
                      <div>คำอธิบาย: <span>{printDoc.header.description || "-"}</span></div>
                      <div>บันทึก: <span>{printDoc.header.remarks_1 || "-"}</span></div>
                    </div>
                  </div>

                  {/* Voucher Items Table */}
                  <table className="w-full text-xs border border-slate-300 border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300">
                        <th className="p-1.5 border-r border-slate-300 text-center w-8">ลำดับ</th>
                        <th className="p-1.5 border-r border-slate-300 text-left w-36">เลขคัสซี/ตัวถัง</th>
                        <th className="p-1.5 border-r border-slate-300 text-left w-20">รหัสสินค้า</th>
                        <th className="p-1.5 border-r border-slate-300 text-left">รายละเอียดสินค้า</th>
                        <th className="p-1.5 border-r border-slate-300 text-center w-24">สี</th>
                        <th className="p-1.5 border-r border-slate-300 text-right w-12">จำนวน</th>
                        <th className="p-1.5 border-r border-slate-300 text-right w-24">ต้นทุน/คัน</th>
                        <th className="p-1.5 text-right w-28">มูลค่ารวม</th>
                      </tr>
                    </thead>
                    <tbody>
                      {printDoc.items.map((it: any, idx: number) => (
                        <tr key={`prt-${idx}`} className="border-b border-slate-200">
                          <td className="p-1.5 border-r border-slate-300 text-center">{idx + 1}</td>
                          <td className="p-1.5 border-r border-slate-300 font-bold">{it.frame_no}</td>
                          <td className="p-1.5 border-r border-slate-300">{it.item_code}</td>
                          <td className="p-1.5 border-r border-slate-300 font-bold">{it.item_name || "-"}</td>
                          <td className="p-1.5 border-r border-slate-300 text-center">{it.color_name || it.color_code || "-"}</td>
                          <td className="p-1.5 border-r border-slate-300 text-right font-bold">{it.qty}</td>
                          <td className="p-1.5 border-r border-slate-300 text-right">{formatCurrency(it.unit_cost)}</td>
                          <td className="p-1.5 text-right font-bold">{formatCurrency(it.qty * it.unit_cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 border-t-2 border-slate-400 font-bold">
                        <td colSpan={5} className="p-1.5 text-right border-r border-slate-300">รวมยอดสุทธิ:</td>
                        <td className="p-1.5 text-right border-r border-slate-300 font-bold">{printDoc.header.total_qty}</td>
                        <td className="p-1.5 border-r border-slate-300"></td>
                        <td className="p-1.5 text-right font-bold text-blue-900">{formatCurrency(printDoc.header.total_amount)}</td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Signatures: 4-Column Clean Table for Perfect Screen & Print Layout */}
                  <table className="signature-table" style={{ width: '100%', border: 'none', borderCollapse: 'collapse', marginTop: '36px' }}>
                    <tbody>
                      <tr>
                        <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                          <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                            <p className="font-semibold text-slate-800 text-[10px]">ผู้ส่งมอบรถ (อู่ต่อเติม)</p>
                            <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                          </div>
                        </td>
                        <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                          <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                            <p className="font-semibold text-slate-800 text-[10px]">ผู้ตรวจรับเข้าคลังสินค้า</p>
                            <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                          </div>
                        </td>
                        <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                          <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                            <p className="font-semibold text-slate-800 text-[10px]">ผู้ตรวจสอบสภาพรถ</p>
                            <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                          </div>
                        </td>
                        <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                          <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                            <p className="font-semibold text-slate-800 text-[10px]">ผู้อนุมัติรับโอนย้าย</p>
                            <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Wizard Footer Navigation */}
          <div className="p-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
            <div>
              {wizardStep > 1 && wizardStep < 4 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s - 1) as any)}
                  className="h-8 px-3 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  ย้อนกลับ
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsWizardOpen(false)}
                className="h-8 px-3 text-xs"
              >
                {wizardStep === 4 ? "ปิดหน้าต่าง" : "ยกเลิก"}
              </Button>

              {wizardStep < 3 && (
                <Button
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1) {
                      if (!wizDocDate) {
                        alert("กรุณาระบุวันที่เอกสาร")
                        return
                      }
                      setWizardStep(2)
                    } else if (wizardStep === 2) {
                      if (wizardItems.length === 0) {
                        alert("กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการก่อนดำเนินการต่อ")
                        return
                      }
                      setWizardStep(3)
                    }
                  }}
                  className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  ถัดไป
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              )}

              {wizardStep === 3 && (
                <Button
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveWizard}
                  className="h-8 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                      กำลังบันทึกเอกสาร...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      ยืนยันและสร้างใบรับรถ (F1)
                    </>
                  )}
                </Button>
              )}

              {wizardStep === 4 && (
                <Button
                  size="sm"
                  onClick={() => {
                    setIsWizardOpen(false)
                    fetchData()
                  }}
                  className="h-8 px-4 text-xs bg-blue-700 hover:bg-blue-800 text-white font-semibold"
                >
                  เสร็จสิ้น
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────────────────────
          F4 SEARCH MODAL: ค้นหาเลขคัสซีรถยนต์ในอู่ (SFLSER / CTLSER)
      ───────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="p-3.5 bg-slate-800 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-blue-300" />
              <DialogTitle className="text-sm font-bold text-white">
                ค้นหาเลขคัสซีรถยนต์ในอู่ต่อเติม (F4 Chassis Lookup — SFLSER)
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={chassisSearchQuery}
                onChange={(e) => {
                  setChassisSearchQuery(e.target.value)
                  fetchChassisList(e.target.value, chassisWhsFilter)
                }}
                placeholder="ค้นหาเลขคัสซี, รหัสรุ่น, ชื่อรุ่น..."
                className="h-8 pl-8 text-xs bg-white"
              />
            </div>

            <div className="flex items-center gap-1 text-xs text-slate-600">
              <span className="font-semibold whitespace-nowrap">คลังต้นทาง:</span>
              <select
                value={chassisWhsFilter}
                onChange={(e) => {
                  setChassisWhsFilter(e.target.value)
                  fetchChassisList(chassisSearchQuery, e.target.value)
                }}
                className="h-8 px-2 text-xs bg-white border border-slate-200 rounded"
              >
                <option value="ALL">ทุกคลัง</option>
                {warehouses.map((w) => (
                  <option key={`c-wh-${w.code}`} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-2">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px]">
                <TableRow className="h-7">
                  <TableHead className="w-10 text-center">เลือก</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-20">รหัสรุ่น</TableHead>
                  <TableHead>ชื่อรุ่นสินค้า</TableHead>
                  <TableHead className="w-20">สี</TableHead>
                  <TableHead className="w-16 text-center">คลังปัจจุบัน</TableHead>
                  <TableHead className="w-24 text-right">ต้นทุน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs">
                {chassisList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-28 text-center text-slate-400">
                      ไม่พบข้อมูลรถยนต์ในอู่ที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  chassisList.map((c, idx) => (
                    <TableRow
                      key={`chassis-${idx}`}
                      onClick={() => handleSelectChassis(c)}
                      className="h-8 hover:bg-blue-50 cursor-pointer transition-colors"
                    >
                      <TableCell className="text-center py-1">
                        <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-blue-600">
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-900 py-1">{c.frame_no}</TableCell>
                      <TableCell className="font-mono text-slate-600 py-1">{c.item_code}</TableCell>
                      <TableCell className="font-bold text-blue-900 py-1">{c.item_name || "-"}</TableCell>
                      <TableCell className="py-1">{c.color_name || c.color_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-amber-700 py-1">{c.current_whs}</TableCell>
                      <TableCell className="text-right font-mono py-1">{formatCurrency(c.unit_cost)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <DialogFooter className="p-2.5 bg-slate-100 border-t border-slate-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChassisModalOpen(false)}
              className="h-7 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────────────────────
          STANDALONE PRINT PREVIEW MODAL (เมื่อกดไอคอนเครื่องพิมพ์ในตาราง)
      ───────────────────────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="p-3 bg-slate-800 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-300" />
              <DialogTitle className="text-sm font-bold text-white">
                แบบฟอร์มใบสำคัญรับรถจากอู่ต่อเติม (ICM113 / ICM230)
              </DialogTitle>
            </div>
            <Button
              size="sm"
              onClick={() => handleExecutePrint("dialog-printable-voucher", `ใบสำคัญรับรถจากอู่ต่อเติม - ${printDoc?.header?.doc_code}/${printDoc?.header?.doc_no}`)}
              className="h-7 px-2.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              พิมพ์เอกสาร
            </Button>
          </DialogHeader>

          {printDoc && (
            <div className="flex-1 overflow-y-auto p-6 text-xs text-slate-900 space-y-4">
              <div id="dialog-printable-voucher" className="bg-white border border-slate-300 p-6 rounded shadow-xs text-xs space-y-4">
                <div className="border-b pb-3 flex justify-between items-start">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                    <p className="text-[11px] text-slate-600">
                      สาขา {printDoc.header.branch_code} — สำนักงานใหญ่ | เลขประจำตัวผู้เสียภาษี 0105524005128
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      ICM113 / ICM230
                    </span>
                    <h1 className="text-sm font-bold text-slate-900 mt-1">
                      ใบสำคัญรับรถจากอู่ต่อเติม
                    </h1>
                    <p className="text-[10px] text-slate-500 font-mono">
                      (RECEIVE RETURN FROM WORKSHOP VOUCHER)
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs pb-3 border-b border-slate-200 bg-slate-50 p-3 rounded">
                  <div className="space-y-1">
                    <div>เลขที่เอกสาร: <strong className="font-mono text-blue-800">{printDoc.header.doc_code}/{printDoc.header.doc_no}</strong></div>
                    <div>วันที่เอกสาร: <strong className="font-mono">{printDoc.header.doc_date_formatted}</strong></div>
                    <div>จากอู่ต่อเติม: <strong className="font-mono text-amber-700">{printDoc.header.from_whs} — {printDoc.header.from_whs_name || "อู่ต่อเติม"}</strong></div>
                    <div>ไปยังคลังสินค้า: <strong className="font-mono text-blue-700">{printDoc.header.to_whs} — {printDoc.header.to_whs_name || "คลังสินค้า"}</strong></div>
                  </div>
                  <div className="text-right space-y-1">
                    <div>บริษัท: <strong className="font-mono">{printDoc.header.company_code} (บ.ระยองอีซูซุเซลส์ จก.)</strong></div>
                    <div>สาขา: <strong className="font-mono">{printDoc.header.branch_code} (สำนักงานใหญ่)</strong></div>
                    <div>คำอธิบาย: <span>{printDoc.header.description || "-"}</span></div>
                    <div>บันทึก: <span>{printDoc.header.remarks_1 || "-"}</span></div>
                  </div>
                </div>

                <table className="w-full text-xs border border-slate-300 border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300">
                      <th className="p-1.5 border-r border-slate-300 text-center w-8">ลำดับ</th>
                      <th className="p-1.5 border-r border-slate-300 text-left w-36">เลขคัสซี/ตัวถัง</th>
                      <th className="p-1.5 border-r border-slate-300 text-left w-20">รหัสสินค้า</th>
                      <th className="p-1.5 border-r border-slate-300 text-left">รายละเอียดสินค้า</th>
                      <th className="p-1.5 border-r border-slate-300 text-center w-24">สี</th>
                      <th className="p-1.5 border-r border-slate-300 text-right w-12">จำนวน</th>
                      <th className="p-1.5 border-r border-slate-300 text-right w-24">ต้นทุน/คัน</th>
                      <th className="p-1.5 text-right w-28">มูลค่ารวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printDoc.items.map((it: any, idx: number) => (
                      <tr key={`print-row-${idx}`} className="border-b border-slate-200">
                        <td className="p-1.5 border-r border-slate-300 text-center">{idx + 1}</td>
                        <td className="p-1.5 border-r border-slate-300 font-bold">{it.frame_no}</td>
                        <td className="p-1.5 border-r border-slate-300">{it.item_code}</td>
                        <td className="p-1.5 border-r border-slate-300 font-bold">{it.item_name || "-"}</td>
                        <td className="p-1.5 border-r border-slate-300 text-center">{it.color_name || it.color_code || "-"}</td>
                        <td className="p-1.5 border-r border-slate-300 text-right font-bold">{it.qty}</td>
                        <td className="p-1.5 border-r border-slate-300 text-right">{formatCurrency(it.unit_cost)}</td>
                        <td className="p-1.5 text-right font-bold">{formatCurrency(it.qty * it.unit_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t-2 border-slate-400 font-bold">
                      <td colSpan={5} className="p-1.5 text-right border-r border-slate-300">รวมยอดสุทธิ:</td>
                      <td className="p-1.5 text-right border-r border-slate-300 font-bold">{printDoc.header.total_qty}</td>
                      <td className="p-1.5 border-r border-slate-300"></td>
                      <td className="p-1.5 text-right font-bold text-blue-900">{formatCurrency(printDoc.header.total_amount)}</td>
                    </tr>
                  </tfoot>
                </table>

                {/* Signatures: 4-Column Clean Table for Perfect Screen & Print Layout */}
                <table className="signature-table" style={{ width: '100%', border: 'none', borderCollapse: 'collapse', marginTop: '36px' }}>
                  <tbody>
                    <tr>
                      <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                        <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้ส่งมอบรถ (อู่ต่อเติม)</p>
                          <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                        </div>
                      </td>
                      <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                        <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้ตรวจรับเข้าคลังสินค้า</p>
                          <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                        </div>
                      </td>
                      <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                        <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้ตรวจสอบสภาพรถ</p>
                          <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                        </div>
                      </td>
                      <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                        <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้อนุมัติรับโอนย้าย</p>
                          <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <DialogFooter className="p-2.5 bg-slate-100 border-t border-slate-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintOpen(false)}
              className="h-7 text-xs"
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
