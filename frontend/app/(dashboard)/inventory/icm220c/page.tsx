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

interface WorkshopTransferItem {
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

export default function ICM220CPage() {
  const router = useRouter()

  // ── States: Data & List ──
  const [items, setItems] = useState<WorkshopTransferItem[]>([])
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
  const [wizDocCode, setWizDocCode] = useState("222")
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
  const [selectedVoucherForPrint, setSelectedVoucherForPrint] = useState<any>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  // ── 1. Fetch Main Data (iszdta.BIKIT2) ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icm220", window.location.origin)
      if (docCodeFilter !== "ALL") {
        url.searchParams.set("doc_code", docCodeFilter)
      } else {
        url.searchParams.set("doc_code", "ALL")
      }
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
  }, [docCodeFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // ── 2. Fetch Lookups (Warehouses, Colors, Chassis) ──
  useEffect(() => {
    const fetchLookups = async () => {
      try {
        const [wRes, cRes] = await Promise.all([
          fetch("/api/v1/inv/lookups/warehouses"),
          fetch("/api/v1/inv/lookups/colors"),
        ])
        if (wRes.ok) setWarehouses(await wRes.json())
        if (cRes.ok) setColors(await cRes.json())
      } catch (err) {
        console.error("Failed to load inventory lookups", err)
      }
    }
    fetchLookups()
  }, [])

  // Fetch Chassis list (support warehouse filter e.g. W00 for workshop cars)
  const fetchChassisList = useCallback(async (whsParam: string, queryParam: string) => {
    try {
      const url = new URL("/api/v1/inv/lookups/chassis", window.location.origin)
      url.searchParams.set("limit", "150")
      if (whsParam && whsParam !== "ALL") {
        url.searchParams.set("whs", whsParam)
      }
      if (queryParam) {
        url.searchParams.set("search", queryParam)
      }
      const res = await fetch(url.toString())
      if (res.ok) {
        const data = await res.json()
        setChassisList(data)
      }
    } catch (err) {
      console.error("Failed to fetch chassis lookups", err)
    }
  }, [])

  useEffect(() => {
    if (isChassisModalOpen) {
      fetchChassisList(chassisWhsFilter, chassisSearchQuery)
    }
  }, [isChassisModalOpen, chassisWhsFilter, chassisSearchQuery, fetchChassisList])

  // ── 3. Client-side Filtering & Pagination ──
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (docCodeFilter !== "ALL") {
      result = result.filter((i) => i.doc_code === docCodeFilter)
    }
    if (whsFilter !== "ALL") {
      result = result.filter((i) => i.to_whs === whsFilter || i.from_whs === whsFilter)
    }
    if (filterDateFrom) {
      const parts = filterDateFrom.split("/")
      if (parts.length === 3) {
        const dFrom = parseInt(`${parts[2]}${parts[1]}${parts[0]}`, 10)
        result = result.filter((i) => i.doc_date >= dFrom)
      }
    }
    if (filterDateTo) {
      const parts = filterDateTo.split("/")
      if (parts.length === 3) {
        const dTo = parseInt(`${parts[2]}${parts[1]}${parts[0]}`, 10)
        result = result.filter((i) => i.doc_date <= dTo)
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.frame_no.toLowerCase().includes(q) ||
          i.item_code.toLowerCase().includes(q) ||
          (i.item_name && i.item_name.toLowerCase().includes(q)) ||
          i.doc_no.toString().includes(q) ||
          (i.ref_doc && i.ref_doc.toLowerCase().includes(q)) ||
          (i.description && i.description.toLowerCase().includes(q)) ||
          (i.remarks_1 && i.remarks_1.toLowerCase().includes(q))
      )
    }
    return result
  }, [items, docCodeFilter, whsFilter, filterDateFrom, filterDateTo, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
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

  const totalTransferAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.transfer_amount || 0), 0)
  }, [filteredItems])

  // ── 4. Keyboard Shortcuts Navigation (Rule 10, 21) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isWizardOpen || isChassisModalOpen || isPrintOpen) {
        if (e.key === "Escape" || e.key === "F12") {
          e.preventDefault()
          if (isChassisModalOpen) setIsChassisModalOpen(false)
          else if (isPrintOpen) setIsPrintOpen(false)
          else if (isWizardOpen) setIsWizardOpen(false)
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
      } else if (e.key === "F8") {
        e.preventDefault()
        const base = (page - 1) * PAGE_SIZE
        const localIdx = selectedRowIndex !== null ? selectedRowIndex - base : 0
        const selected = currentPageItems[localIdx] || currentPageItems[0]
        if (selected) handleOpenPrint(selected)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchData()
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
      } else if (e.key === "Enter") {
        e.preventDefault()
        const base = (page - 1) * PAGE_SIZE
        const localIdx = selectedRowIndex !== null ? selectedRowIndex - base : 0
        const selected = currentPageItems[localIdx] || currentPageItems[0]
        if (selected) handleOpenPrint(selected)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isWizardOpen, isChassisModalOpen, isPrintOpen, currentPageItems, selectedRowIndex, page, router, fetchData])

  // ── 5. Wizard Flow Handlers ──
  const handleOpenNewWizard = () => {
    setWizardStep(1)
    setWizCompany("99")
    setWizBranch("00")
    setWizDocCode("222")
    setWizDocDate(getTodayDateFormatted())
    setWizFromWhs("W00")
    setWizToWhs("GD1")
    setWizDescription("")
    setWizDefaultTransport(0)
    setWizHeaderRemarks1("")
    setWizHeaderRemarks2("")
    setWizardItems([])
    resetLineForm()
    setIsWizardOpen(true)
  }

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

  const handleSelectChassis = (ch: ChassisOption) => {
    setLineFrameNo(ch.frame_no)
    setLineItemCode(ch.item_code)
    setLineItemName(ch.item_name)
    const matchedColor = colors.find((c) => c.code === ch.color_code)
    setLineColorCode(ch.color_code || (matchedColor ? matchedColor.code : ""))
    setLineColorName(ch.color_name || (matchedColor ? matchedColor.name : ""))
    setLineUnitCost(ch.unit_cost || 0)
    setChassisLookupWarning("")
    setIsChassisModalOpen(false)
  }

  const handleFrameNoLookup = async (frameNoToSearch: string) => {
    const clean = frameNoToSearch.trim()
    if (!clean) {
      setChassisLookupWarning("")
      return
    }
    // If user already picked this chassis and it is filled, skip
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

  const handleAddLineToVoucher = () => {
    if (!lineFrameNo.trim()) {
      alert("กรุณาระบุเลขคัสซี/ตัวถัง")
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
      qty: lineQty,
      unit_cost: lineUnitCost,
      transfer_amount: lineTransferAmount,
      ref_doc: lineRefDoc.trim(),
      ref_date: lineRefDate.trim(),
      remarks_1: lineRemarks1.trim(),
      remarks_2: lineRemarks2.trim(),
      description: wizDescription.trim() || `${wizToWhs} Rec. From ${wizFromWhs}`,
    }
    setWizardItems((prev) => [...prev, newLine])
    resetLineForm()
    setWizardStep(3)
  }

  const handleRemoveLine = (idx: number) => {
    setWizardItems((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSaveVoucher = async () => {
    if (wizardItems.length === 0 && !lineFrameNo) {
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
        transfer_amount: wizDefaultTransport,
        remarks_1: wizHeaderRemarks1,
        remarks_2: wizHeaderRemarks2,
        description: wizDescription,
        items: wizardItems.length > 0 ? wizardItems : [
          {
            frame_no: lineFrameNo.trim(),
            item_code: lineItemCode.trim(),
            item_name: lineItemName.trim(),
            color_code: lineColorCode.trim(),
            from_whs: wizFromWhs,
            to_whs: wizToWhs,
            qty: lineQty,
            unit_cost: lineUnitCost,
            transfer_amount: lineTransferAmount,
            ref_doc: lineRefDoc.trim(),
            ref_date: lineRefDate.trim(),
            remarks_1: lineRemarks1.trim(),
            remarks_2: lineRemarks2.trim(),
            description: wizDescription.trim(),
          }
        ]
      }

      const res = await fetch("/api/v1/inv/icm220", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || "เกิดข้อผิดพลาดในการบันทึก")
      }

      setIsWizardOpen(false)
      fetchData()
      alert(`บันทึกสำเร็จ! เลขที่เอกสาร: ${data.doc_code}/${data.doc_no}`)
    } catch (err: any) {
      alert(`ข้อผิดพลาด: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  // ── 6. Print Voucher Handler (Rule 23 Isolated Iframe) ──
  const handleOpenPrint = async (item: WorkshopTransferItem) => {
    setLoadingPrint(true)
    setIsPrintOpen(true)
    try {
      const res = await fetch(`/api/v1/inv/icm220/${item.doc_code}/${item.doc_no}?company=${item.company_code}&branch=${item.branch_code}`)
      if (res.ok) {
        const dtl = await res.json()
        setSelectedVoucherForPrint(dtl)
      } else {
        setSelectedVoucherForPrint({
          company_code: item.company_code,
          branch_code: item.branch_code,
          doc_code: item.doc_code,
          doc_no: item.doc_no,
          doc_date_formatted: item.doc_date_formatted,
          from_whs: item.from_whs,
          from_whs_name: item.from_whs_name,
          to_whs: item.to_whs,
          to_whs_name: item.to_whs_name,
          total_qty: item.qty,
          total_amount: item.total_amount,
          total_transfer_amount: item.transfer_amount,
          items: [item]
        })
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingPrint(false)
    }
  }

  const handleExecutePrint = () => {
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
          <title>ใบโอนรถออกจากอู่ต่อเติม - ${selectedVoucherForPrint?.doc_code}/${selectedVoucherForPrint?.doc_no}</title>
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
            .space-y-4 > * + * { margin-top: 16px; }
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
            .text-amber-700 { color: #b45309 !important; }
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

  // ── 7. Export Excel Handler ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICM220C",
      reportTitle: "บันทึก/แก้ไข โอนรถออกจากอู่ต่อเติม (Workshop Transfer Out)",
      params: {
        "ประเภทเอกสาร": docCodeFilter,
        "คลังสินค้า": whsFilter,
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "เลขที่เอกสาร",
        "เลขคัสซี/ตัวถัง",
        "รหัสสินค้า",
        "รายละเอียดสินค้า",
        "สี",
        "จากคลัง",
        "ไปคลัง",
        "จำนวน",
        "ต้นทุน/หน่วย",
        "ค่าขนส่ง (บาท)",
        "มูลค่ารวม (บาท)",
        "บันทึกเพิ่มเติม 1",
        "บันทึกเพิ่มเติม 2",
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
        r.remarks_1 || "",
        r.remarks_2 || "",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนโอนออก": `${totalQty} คัน`,
        "รวมค่าขนส่งทั้งสิ้น": totalTransferAmount,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* ── 1. Top Bar / System Header (Standardized) ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICM220C
            </span>
            <span className="text-sm font-bold text-slate-800">
              บันทึก/แก้ไข โอนรถออกจากอู่ต่อเติม (Workshop Transfer Out)
            </span>
            <Badge variant="outline" className="text-[10px] text-amber-700 bg-amber-50 border-amber-200 font-mono">
              TRANSFER OUT / ISSUE
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleOpenNewWizard}
              className="h-8 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-sm gap-1.5"
              title="จัดทำใบโอนรถออกจากอู่ (F1)"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>จัดทำใบโอนรถออก (F1)</span>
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
              title="ส่งออกรายงาน Excel"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              Excel
            </Button>
          </div>
        </div>
      </div>

      {/* ── 2. 2-Row Balanced Filter Bar (Rule 20) ── */}
      <div className="p-3 bg-slate-100/70 border-b border-slate-200 space-y-2">
        {/* Row 1: Search & Dropdowns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div className="md:col-span-4 relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="ค้นหาเลขคัสซี, รหัสสินค้า, เลขที่เอกสาร, บันทึก..."
              className="h-8 pl-8 text-xs bg-white border-slate-300"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">ประเภทเอกสาร:</span>
            <select
              value={docCodeFilter}
              onChange={(e) => { setDocCodeFilter(e.target.value); setPage(1); }}
              className="h-8 text-xs bg-white border border-slate-300 rounded px-2 w-full text-slate-800 font-medium"
            >
              <option value="ALL">ทั้งหมด (ทุกประเภท)</option>
              <option value="222">222 — โอนรถออกจากอู่ต่อเติม (Issue Out)</option>
              <option value="221">221 — รับรถเข้าอู่ต่อเติม (Receive In)</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">คลังสินค้า:</span>
            <select
              value={whsFilter}
              onChange={(e) => { setWhsFilter(e.target.value); setPage(1); }}
              className="h-8 text-xs bg-white border border-slate-300 rounded px-2 w-full text-slate-800 font-medium"
            >
              <option value="ALL">ทุกคลังสินค้า</option>
              {warehouses.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("")
                setDocCodeFilter("ALL")
                setWhsFilter("ALL")
                setFilterDateFrom("")
                setFilterDateTo("")
                setPage(1)
              }}
              className="h-8 px-2 text-xs text-slate-600 bg-white hover:bg-slate-50 w-full"
            >
              ล้างตัวกรอง
            </Button>
          </div>
        </div>

        {/* Row 2: Date Filters & Quick Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600">ตั้งแต่วันที่:</span>
              <div className="w-36">
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600">ถึงวันที่:</span>
              <div className="w-36">
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const now = new Date()
                  const dd = String(now.getDate()).padStart(2, '0')
                  const mm = String(now.getMonth() + 1).padStart(2, '0')
                  const yy = String(now.getFullYear()).slice(-2)
                  const dStr = `${dd}/${mm}/${yy}`
                  setFilterDateFrom(dStr)
                  setFilterDateTo(dStr)
                  setPage(1)
                }}
                className="px-2 py-1 text-[11px] font-medium bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-300 rounded shadow-xs"
              >
                วันนี้
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date()
                  const mm = String(now.getMonth() + 1).padStart(2, '0')
                  const yy = String(now.getFullYear()).slice(-2)
                  setFilterDateFrom(`01/${mm}/${yy}`)
                  setFilterDateTo(`31/${mm}/${yy}`)
                  setPage(1)
                }}
                className="px-2 py-1 text-[11px] font-medium bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-300 rounded shadow-xs"
              >
                เดือนนี้
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded font-medium">
              💡 ดับเบิลคลิกแถว หรือกด Enter เพื่อพิมพ์ใบโอน (Voucher)
            </span>
            <div className="text-xs text-slate-500 font-mono">
              แสดง {filteredItems.length} รายการ (พบ {items.length} ทั้งหมด)
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. Main Data Table (10 Rows Bounded Viewport Rule 10 & 21) ── */}
      <div className="flex-1 p-3 flex flex-col">
        <div className="bg-white rounded border border-slate-200 shadow-sm flex flex-col overflow-hidden">
          <div className="overflow-x-auto h-[430px]">
            <Table>
              <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-20 font-bold">วันที่</TableHead>
                  <TableHead className="w-24 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-40 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-20 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[140px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-32 min-w-[120px] font-bold">สี</TableHead>
                  <TableHead className="w-20 text-center font-bold">จากคลัง</TableHead>
                  <TableHead className="w-20 text-center font-bold">ไปคลัง</TableHead>
                  <TableHead className="w-12 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-24 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-24 text-right font-bold text-amber-700">ค่าขนส่ง</TableHead>
                  <TableHead className="w-28 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                  <TableHead className="w-16 text-center font-bold">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-[12px] divide-y divide-slate-100">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-44 text-center text-slate-400">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                      กำลังดึงข้อมูลใบโอนรถออกจากอู่ต่อเติมจาก AS/400 (BIKIT2)...
                    </TableCell>
                  </TableRow>
                ) : currentPageItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-44 text-center text-slate-400">
                      ไม่พบข้อมูลใบโอนรถออกจากอู่ต่อเติมตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  currentPageItems.map((r, idx) => {
                    const actualIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelected = selectedRowIndex === actualIdx
                    return (
                      <TableRow
                        key={`row-${actualIdx}`}
                        onClick={() => setSelectedRowIndex(actualIdx)}
                        onDoubleClick={() => handleOpenPrint(r)}
                        title="คลิกเพื่อเลือก / ดับเบิลคลิกเพื่อพิมพ์ใบโอน (Voucher) / กด Enter"
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer transition-colors select-none",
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
                        <TableCell className="font-mono text-[11px] text-slate-900 font-semibold py-1">
                          {r.frame_no}
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-slate-600 py-1">
                          {r.item_code}
                        </TableCell>
                        <TableCell className="py-1 max-w-[180px] truncate" title={r.item_name || ""}>
                          {r.item_name || "-"}
                        </TableCell>
                        <TableCell className="w-32 min-w-[120px] py-1 text-slate-700 text-[11px] leading-tight break-words">
                          {r.color_name || r.color_code || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1 font-mono text-[11px] text-amber-700 font-medium" title={r.from_whs_name ? `${r.from_whs} — ${r.from_whs_name}` : r.from_whs}>
                          <span>{r.from_whs}</span>
                          {r.from_whs_name && <span className="block text-[10px] text-slate-500 font-sans truncate max-w-[80px] mx-auto">{r.from_whs_name}</span>}
                        </TableCell>
                        <TableCell className="text-center py-1 font-mono text-[11px] text-emerald-700 font-medium" title={r.to_whs_name ? `${r.to_whs} — ${r.to_whs_name}` : r.to_whs}>
                          <span>{r.to_whs}</span>
                          {r.to_whs_name && <span className="block text-[10px] text-slate-500 font-sans truncate max-w-[80px] mx-auto">{r.to_whs_name}</span>}
                        </TableCell>
                        <TableCell className="text-right py-1 font-mono">
                          {r.qty}
                        </TableCell>
                        <TableCell className="text-right py-1 font-mono text-slate-600">
                          {formatCurrency(r.unit_cost)}
                        </TableCell>
                        <TableCell className="text-right py-1 font-mono text-amber-700 font-medium">
                          {formatCurrency(r.transfer_amount)}
                        </TableCell>
                        <TableCell className="text-right py-1 font-mono font-bold text-slate-900">
                          {formatCurrency(r.total_amount)}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenPrint(r)
                            }}
                            className="h-6 w-6 p-0 text-slate-500 hover:text-blue-600"
                            title="พิมพ์ใบโอนรถออก (F8)"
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

          {/* ── 4. Bottom Summary Bar & Pagination & F3 Exit Button (Rule 10 & 21) ── */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Left: Summary Metrics */}
            <div className="flex flex-wrap items-center gap-4 text-slate-700 font-medium">
              <span>
                รายการที่เลือก: <strong className="font-mono text-blue-700">{selectedRowIndex !== null ? selectedRowIndex + 1 : "-"}</strong>
              </span>
              <span>
                รวมโอนออก: <strong className="font-mono text-slate-900">{totalQty}</strong> คัน
              </span>
              <span>
                รวมค่าขนส่ง: <strong className="font-mono text-amber-700">{formatCurrency(totalTransferAmount)}</strong> บาท
              </span>
              <span>
                มูลค่ารวมทั้งสิ้น: <strong className="font-mono text-blue-700 font-bold">{formatCurrency(totalAmount)}</strong> บาท
              </span>
            </div>

            {/* Center: Pagination Controls */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(1)}
                disabled={page <= 1}
                className="h-7 px-2 text-xs bg-white"
              >
                หน้าแรก
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-7 w-7 p-0 bg-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="font-mono text-xs px-2">
                หน้า {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-7 w-7 p-0 bg-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(totalPages)}
                disabled={page >= totalPages}
                className="h-7 px-2 text-xs bg-white"
              >
                หน้าสุดท้าย
              </Button>
            </div>

            {/* Right: Exit (F3) Button */}
            <div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => router.push("/inventory")}
                className="h-7 px-3 text-xs bg-red-600 hover:bg-red-700 text-white font-bold shadow-xs gap-1"
                title="ออกจากโปรแกรม กลับสู่เมนูสินค้าคงคลัง (F3)"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ── 5. Multi-Step Wizard Modal (ICM220S SCRN01/06 -> SCRN02 -> SFL03 -> SCRN03/04) ── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0 gap-0 bg-white border border-slate-300 shadow-2xl" showClose={false}>
          {/* Header */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-600 text-white font-bold">
                ICM220S
              </span>
              <h2 className="text-base font-bold">
                จัดทำใบโอนรถออกจากอู่ต่อเติม (Workshop Transfer Out Wizard)
              </h2>
            </div>
            <button
              onClick={() => setIsWizardOpen(false)}
              className="text-slate-400 hover:text-white p-1 rounded transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Stepper Progress */}
          <div className="px-6 py-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs">
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep === 1 ? "text-blue-700" : "text-slate-500")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep === 1 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-700")}>1</span>
              <span>หัวเอกสาร (SCRN01)</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep === 2 ? "text-blue-700" : "text-slate-500")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep === 2 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-700")}>2</span>
              <span>ระบุรถและค่าขนส่ง (SCRN02)</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep === 3 ? "text-blue-700" : "text-slate-500")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep === 3 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-700")}>3</span>
              <span>รายการรถในใบโอน (SFL03)</span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <div className={cn("flex items-center gap-1.5 font-semibold", wizardStep === 4 ? "text-blue-700" : "text-slate-500")}>
              <span className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[11px]", wizardStep === 4 ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-700")}>4</span>
              <span>สรุปและยืนยัน (SCRN03)</span>
            </div>
          </div>

          {/* Step 1: Voucher Header */}
          {wizardStep === 1 && (
            <div className="p-6 space-y-4">
              <div className="bg-blue-50/50 p-3 rounded border border-blue-100 text-xs text-blue-900">
                <strong>ขั้นตอนที่ 1: กำหนดหัวเอกสารการโอนรถออกจากอู่ต่อเติม</strong>
                <p className="mt-0.5 text-blue-700">
                  ระบบจะสร้างเลขที่เอกสาร 222/XXXXXX โดยอัตโนมัติตามเลขรันประจำเดือน (BIKNB1) เมื่อบันทึกเอกสาร
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">บริษัท</label>
                  <Input
                    value={`${wizCompany} — บ.ระยองอีซูซุเซลส์ จก.`}
                    disabled
                    className="h-8 text-xs bg-slate-100 font-mono text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">สาขา</label>
                  <Input
                    value={`${wizBranch} — สำนักงานใหญ่`}
                    disabled
                    className="h-8 text-xs bg-slate-100 font-mono text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">รหัสประเภทเอกสาร</label>
                  <Input
                    value={`${wizDocCode} (ใบโอนรถออกจากอู่ต่อเติม)`}
                    disabled
                    className="h-8 text-xs bg-slate-100 font-mono text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">วันที่เอกสาร</label>
                  <AS400DatePicker value={wizDocDate} onChange={setWizDocDate} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">จากคลังต้นทาง</label>
                  <select
                    value={wizFromWhs}
                    onChange={(e) => setWizFromWhs(e.target.value)}
                    className="h-8 text-xs bg-white border border-slate-300 rounded px-2 w-full text-slate-800 font-medium"
                  >
                    {warehouses.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">ไปคลังปลายทาง</label>
                  <select
                    value={wizToWhs}
                    onChange={(e) => {
                      setWizToWhs(e.target.value)
                      setWizDescription(`${e.target.value} Rec. From ${wizFromWhs}`)
                    }}
                    className="h-8 text-xs bg-white border border-slate-300 rounded px-2 w-full text-slate-800 font-medium"
                  >
                    {warehouses.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">ค่าขนส่งรวม / ค่าบริการโอนย้าย (บาท)</label>
                  <AS400AmountInput
                    value={wizDefaultTransport}
                    onChange={setWizDefaultTransport}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">คำอธิบายรายการ</label>
                  <Input
                    value={wizDescription}
                    onChange={(e) => setWizDescription(e.target.value)}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">บันทึกเพิ่มเติม 1</label>
                  <Input
                    value={wizHeaderRemarks1}
                    onChange={(e) => setWizHeaderRemarks1(e.target.value)}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">บันทึกเพิ่มเติม 2</label>
                  <Input
                    value={wizHeaderRemarks2}
                    onChange={(e) => setWizHeaderRemarks2(e.target.value)}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Vehicle Line Input */}
          {wizardStep === 2 && (
            <div className="p-6 space-y-4">
              <div className="bg-blue-50/50 p-3 rounded border border-blue-100 flex items-center justify-between text-xs text-blue-900">
                <div>
                  <strong>ขั้นตอนที่ 2: ระบุข้อมูลรถยนต์และค่าขนส่งที่ต้องการโอนออก (SCRN02)</strong>
                  <p className="mt-0.5 text-blue-700">
                    เลือกเลขคัสซีจากอู่ต่อเติม ({wizFromWhs}) หรือพิมพ์เลขตัวถังเพื่อดึงข้อมูลสินค้า
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsChassisModalOpen(true)}
                  className="h-7 text-xs bg-white text-blue-700 border-blue-300 hover:bg-blue-50 gap-1 font-semibold"
                >
                  <Search className="h-3.5 w-3.5" />
                  ค้นหาคัสซี (F4)
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1 col-span-2">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span>เลขคัสซี/ตัวถัง <span className="text-red-500">*</span></span>
                    {isLookingUpChassis && (
                      <span className="text-[11px] text-blue-600 flex items-center gap-1 font-normal">
                        <RefreshCw className="h-3 w-3 animate-spin" /> กำลังตรวจสอบข้อมูลรถ...
                      </span>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <Input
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
                      className="h-8 text-xs bg-white border-slate-300 font-mono font-semibold"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setIsChassisModalOpen(true)}
                      className="h-8 text-xs border-blue-300 whitespace-nowrap text-blue-700 hover:bg-blue-50 gap-1 font-medium"
                    >
                      <Search className="h-3.5 w-3.5" />
                      F4 ค้นหา
                    </Button>
                  </div>
                  {chassisLookupWarning && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded mt-1">
                      {chassisLookupWarning}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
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
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">รายละเอียดสินค้า</label>
                  <Input
                    value={lineItemName}
                    onChange={(e) => setLineItemName(e.target.value)}
                    maxLength={30}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span>สีรถยนต์</span>
                    {lineColorCode && <span className="text-[10px] text-blue-600 font-normal">ดึงจากสต็อก (เปลี่ยนได้)</span>}
                  </label>
                  <select
                    value={lineColorCode}
                    onChange={(e) => {
                      setLineColorCode(e.target.value)
                      const c = colors.find((x) => x.code === e.target.value)
                      if (c) setLineColorName(c.name)
                    }}
                    className="h-8 text-xs bg-white border border-slate-300 rounded px-2 w-full text-slate-800 font-medium"
                  >
                    <option value="">-- เลือกสีรถยนต์ --</option>
                    {colors.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span>จำนวนโอน</span>
                    <span className="text-[10px] text-slate-500 font-normal">1 คัน/คัสซี</span>
                  </label>
                  <Input
                    value={1}
                    readOnly
                    disabled
                    className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 text-center cursor-not-allowed [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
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
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 text-amber-700">ค่าขนส่ง/ค่าใช้จ่ายโอนย้าย (บาท)</label>
                  <AS400AmountInput
                    value={lineTransferAmount}
                    onChange={setLineTransferAmount}
                    className="border-amber-300 font-semibold text-amber-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">เลขที่เอกสารอ้างอิง</label>
                  <Input
                    value={lineRefDoc}
                    onChange={(e) => setLineRefDoc(e.target.value)}
                    maxLength={15}
                    className="h-8 text-xs bg-white border-slate-300 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">วันที่เอกสารอ้างอิง</label>
                  <AS400DatePicker value={lineRefDate} onChange={setLineRefDate} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">บันทึกเพิ่มเติม 1</label>
                  <Input
                    value={lineRemarks1}
                    onChange={(e) => setLineRemarks1(e.target.value)}
                    maxLength={30}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    {["ตรวจสภาพเรียบร้อย", "ต่อเติมกระบะสำเร็จ", "ติดตั้งตู้ทึบ", "ทำสีใหม่รอบคัน"].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setLineRemarks1(chip)}
                        className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-800 rounded border border-slate-200 transition-colors cursor-pointer"
                      >
                        +{chip}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">บันทึกเพิ่มเติม 2</label>
                  <Input
                    value={lineRemarks2}
                    onChange={(e) => setLineRemarks2(e.target.value)}
                    maxLength={30}
                    className="h-8 text-xs bg-white border-slate-300"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    {["ส่งมอบคลังสินค้า", "พร้อมจำหน่าย", "รอตรวจสอบเอกสาร", "ส่งมอบโชว์รูม"].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setLineRemarks2(chip)}
                        className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-800 rounded border border-slate-200 transition-colors cursor-pointer"
                      >
                        +{chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  onClick={handleAddLineToVoucher}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1 shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  เพิ่มรายการลงเอกสาร (+ Add Line)
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Voucher Items Subfile Grid */}
          {wizardStep === 3 && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    รายการรถยนต์ในใบโอนรถออก ({wizardItems.length} คัน)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    จากคลัง {wizFromWhs} ไปยัง {wizToWhs}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    resetLineForm()
                    setWizardStep(2)
                  }}
                  className="h-7 text-xs border-blue-300 text-blue-700 hover:bg-blue-50 gap-1 font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  เพิ่มรถอีกคัน (+ Add More)
                </Button>
              </div>

              <div className="border border-slate-200 rounded overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100 text-[11px]">
                    <TableRow className="h-8">
                      <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                      <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                      <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                      <TableHead className="min-w-[150px] font-bold">รายละเอียดสินค้า</TableHead>
                      <TableHead className="w-12 text-right font-bold">จำนวน</TableHead>
                      <TableHead className="w-24 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                      <TableHead className="w-24 text-right font-bold text-amber-700">ค่าขนส่ง</TableHead>
                      <TableHead className="w-28 text-right font-bold">รวมเงิน</TableHead>
                      <TableHead className="w-12 text-center font-bold">ลบ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-[12px] divide-y divide-slate-100">
                    {wizardItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="h-28 text-center text-slate-400">
                          ยังไม่มีรายการรถในเอกสาร กรุณากด "เพิ่มรถอีกคัน" เพื่อระบุรายการ
                        </TableCell>
                      </TableRow>
                    ) : (
                      wizardItems.map((it, idx) => (
                        <TableRow key={idx} className="h-8">
                          <TableCell className="text-center font-mono text-[11px] text-slate-500">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-semibold text-slate-900">
                            {it.frame_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-slate-600">
                            {it.item_code}
                          </TableCell>
                          <TableCell className="text-slate-800 truncate max-w-[180px]">
                            {it.item_name || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {it.qty}
                          </TableCell>
                          <TableCell className="text-right font-mono text-slate-600">
                            {formatCurrency(it.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-amber-700 font-medium">
                            {formatCurrency(it.transfer_amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-slate-900">
                            {formatCurrency(it.qty * it.unit_cost)}
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveLine(idx)}
                              className="h-6 w-6 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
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

              <div className="p-3 bg-slate-50 rounded border border-slate-200 flex justify-between items-center text-xs font-medium">
                <div>
                  รวมรายการ: <strong className="font-mono text-blue-700">{wizardItems.length}</strong> คัน
                </div>
                <div className="flex gap-4">
                  <span>
                    รวมค่าขนส่ง: <strong className="font-mono text-amber-700">
                      {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.transfer_amount, 0))}
                    </strong> บาท
                  </span>
                  <span>
                    มูลค่าสินค้ารวม: <strong className="font-mono text-blue-700 font-bold">
                      {formatCurrency(wizardItems.reduce((acc, cur) => acc + (cur.qty * cur.unit_cost), 0))}
                    </strong> บาท
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Summary & Confirm */}
          {wizardStep === 4 && (
            <div className="p-6 space-y-4">
              <div className="bg-emerald-50/60 p-3 rounded border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <strong>ขั้นตอนที่ 4: สรุปและยืนยันการจัดทำใบโอนรถออกจากอู่ต่อเติม (SCRN03/SCRN04)</strong>
                  <p className="mt-0.5 text-emerald-700">
                    โปรดตรวจสอบข้อมูลก่อนกดบันทึก ระบบจะตัดยอดโอนออกจากคลัง {wizFromWhs} ไปยังคลัง {wizToWhs}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                <div className="space-y-1">
                  <div>บริษัท: <strong className="font-mono">{wizCompany} — บ.ระยองอีซูซุเซลส์ จก.</strong></div>
                  <div>สาขา: <strong className="font-mono">{wizBranch} — สำนักงานใหญ่</strong></div>
                  <div>ประเภทเอกสาร: <strong className="font-mono text-blue-700">{wizDocCode} (ใบโอนรถออกจากอู่ต่อเติม)</strong></div>
                  <div>วันที่เอกสาร: <strong className="font-mono">{wizDocDate}</strong></div>
                </div>
                <div className="space-y-1">
                  <div>จากคลัง: <strong className="font-mono text-amber-700">{wizFromWhs} (อู่ต่อเติม)</strong></div>
                  <div>ไปยังคลัง: <strong className="font-mono text-emerald-700">{wizToWhs}</strong></div>
                  <div>คำอธิบาย: <span>{wizDescription}</span></div>
                </div>
              </div>

              <div className="border border-slate-200 rounded overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-100 text-[11px]">
                    <TableRow className="h-8">
                      <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                      <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                      <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                      <TableHead className="min-w-[150px] font-bold">รายละเอียดสินค้า</TableHead>
                      <TableHead className="w-12 text-right font-bold">จำนวน</TableHead>
                      <TableHead className="w-24 text-right font-bold text-amber-700">ค่าขนส่ง</TableHead>
                      <TableHead className="w-28 text-right font-bold">มูลค่ารวม</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-[12px] divide-y divide-slate-100">
                    {wizardItems.map((it, idx) => (
                      <TableRow key={idx} className="h-8">
                        <TableCell className="text-center font-mono text-[11px] text-slate-500">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-mono text-[11px] font-semibold text-slate-900">
                          {it.frame_no}
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-slate-600">
                          {it.item_code}
                        </TableCell>
                        <TableCell className="text-slate-800 truncate max-w-[180px]">
                          {it.item_name || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {it.qty}
                        </TableCell>
                        <TableCell className="text-right font-mono text-amber-700 font-medium">
                          {formatCurrency(it.transfer_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900">
                          {formatCurrency(it.qty * it.unit_cost)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded flex justify-between items-center text-xs">
                <span className="font-semibold text-blue-900">
                  รวมทั้งสิ้น: <strong className="font-mono text-base">{wizardItems.length}</strong> คัน
                </span>
                <div className="flex gap-4">
                  <span className="text-amber-800">
                    รวมค่าขนส่ง: <strong className="font-mono text-sm font-bold">
                      {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.transfer_amount, 0))}
                    </strong> บาท
                  </span>
                  <span className="text-blue-900">
                    มูลค่าสินค้ารวม: <strong className="font-mono text-base font-bold text-blue-700">
                      {formatCurrency(wizardItems.reduce((acc, cur) => acc + (cur.qty * cur.unit_cost), 0))}
                    </strong> บาท
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <div>
              {wizardStep > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s - 1) as any)}
                  className="h-8 text-xs bg-white text-slate-700"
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
                className="h-8 text-xs bg-white text-slate-600"
              >
                ยกเลิก (F12)
              </Button>

              {wizardStep < 4 ? (
                <Button
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1) {
                      setWizardStep(2)
                    } else if (wizardStep === 2) {
                      if (lineFrameNo) {
                        handleAddLineToVoucher()
                      } else if (wizardItems.length > 0) {
                        setWizardStep(3)
                      } else {
                        alert("กรุณาระบุเลขคัสซีเพื่อเพิ่มรายการ")
                      }
                    } else if (wizardStep === 3) {
                      if (wizardItems.length === 0) {
                        alert("กรุณาเพิ่มรายการรถยนต์อย่างน้อย 1 รายการ")
                        return
                      }
                      setWizardStep(4)
                    }
                  }}
                  className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium gap-1"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={handleSaveVoucher}
                  disabled={saving}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1 shadow-sm"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {saving ? "กำลังบันทึก..." : "ยืนยันการจัดทำใบโอนรถออก (F1 / Enter)"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── 6. F4 Chassis Lookup Modal (SFLSER / CTLSER) ── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] p-0 gap-0 bg-white border border-slate-300 shadow-2xl" showClose={false}>
          <div className="p-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-600 text-white font-bold">
                F4 LOOKUP
              </span>
              <h3 className="text-sm font-bold">ค้นหาเลขคัสซีรถยนต์ในคลัง (SFLSER)</h3>
            </div>
            <button
              onClick={() => setIsChassisModalOpen(false)}
              className="text-slate-400 hover:text-white p-1 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={chassisSearchQuery}
                onChange={(e) => setChassisSearchQuery(e.target.value)}
                placeholder="พิมพ์ค้นหาเลขคัสซี, รหัสสินค้า, ชื่อรุ่น..."
                className="h-8 pl-8 text-xs bg-white border-slate-300"
                autoFocus
              />
            </div>
            <select
              value={chassisWhsFilter}
              onChange={(e) => setChassisWhsFilter(e.target.value)}
              className="h-8 text-xs bg-white border border-slate-300 rounded px-2 text-slate-800 font-medium"
            >
              <option value="W00">อู่ต่อเติม (W00)</option>
              <option value="ALL">ทุกคลังสินค้า (ALL)</option>
            </select>
          </div>

          <div className="overflow-y-auto max-h-[400px]">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px] sticky top-0">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-48 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[150px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-20 font-bold">สี</TableHead>
                  <TableHead className="w-16 text-center font-bold">คลัง</TableHead>
                  <TableHead className="w-24 text-right font-bold">ต้นทุน</TableHead>
                  <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-[12px] divide-y divide-slate-100">
                {chassisList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-28 text-center text-slate-400">
                      ไม่พบรถยนต์ตามเงื่อนไขที่ค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  chassisList.map((ch, idx) => (
                    <TableRow
                      key={idx}
                      onClick={() => handleSelectChassis(ch)}
                      className="h-8 cursor-pointer hover:bg-blue-50 transition-colors"
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-blue-700">
                        {ch.frame_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-600">
                        {ch.item_code}
                      </TableCell>
                      <TableCell className="text-slate-800 truncate max-w-[150px]">
                        {ch.item_name || "-"}
                      </TableCell>
                      <TableCell className="text-slate-600 text-[11px]">
                        {ch.color_name || ch.color_code || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-amber-700 font-semibold">
                        {ch.current_whs}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-700">
                        {formatCurrency(ch.unit_cost)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectChassis(ch)
                          }}
                          className="h-6 px-2 text-[11px] text-blue-600 hover:text-blue-800 hover:bg-blue-100 font-semibold"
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

          <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs text-slate-600">
            <span>พบทั้งหมด <strong>{chassisList.length}</strong> รายการ</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChassisModalOpen(false)}
              className="h-7 text-xs bg-white"
            >
              ปิดหน้าต่าง (Esc)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── 7. Voucher Print Modal (Rule 23 Isolated Iframe Print) ── */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0 gap-0 bg-white border border-slate-300 shadow-2xl" showClose={false}>
          <div className="p-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-400" />
              <h3 className="text-sm font-bold">
                พิมพ์ใบโอนรถออกจากอู่ต่อเติม (Print Transfer Out Voucher)
              </h3>
            </div>
            <button
              onClick={() => setIsPrintOpen(false)}
              className="text-slate-400 hover:text-white p-1 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[70vh]">
            {loadingPrint ? (
              <div className="h-44 flex flex-col items-center justify-center text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin mb-2" />
                <span>กำลังโหลดข้อมูลเอกสาร...</span>
              </div>
            ) : selectedVoucherForPrint ? (
              <div id="printable-voucher" className="bg-white border border-slate-300 p-6 rounded shadow-xs text-xs space-y-4">
                {/* Header */}
                <div className="border-b pb-3 flex justify-between items-start">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                    <p className="text-[11px] text-slate-600">
                      สาขา {selectedVoucherForPrint.branch_code} — สำนักงานใหญ่ | เลขประจำตัวผู้เสียภาษี 0105524005128
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      ICM220
                    </span>
                    <h1 className="text-sm font-bold text-slate-900 mt-1">
                      ใบโอนรถออกจากอู่ต่อเติม
                    </h1>
                    <p className="text-[10px] text-slate-500 font-mono">
                      (WORKSHOP TRANSFER OUT VOUCHER)
                    </p>
                  </div>
                </div>

                {/* Metadata */}
                <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3 rounded border border-slate-200">
                  <div className="space-y-1">
                    <div>เลขที่เอกสาร: <strong className="font-mono text-blue-700">{selectedVoucherForPrint.doc_code}/{selectedVoucherForPrint.doc_no}</strong></div>
                    <div>วันที่เอกสาร: <strong className="font-mono">{selectedVoucherForPrint.doc_date_formatted}</strong></div>
                    <div>จากคลัง: <strong className="font-mono text-amber-700">{selectedVoucherForPrint.from_whs} {selectedVoucherForPrint.from_whs_name ? `(${selectedVoucherForPrint.from_whs_name})` : "(อู่ต่อเติม)"}</strong></div>
                  </div>
                  <div className="space-y-1 text-right">
                    <div>รหัสบริษัท: <strong className="font-mono">{selectedVoucherForPrint.company_code} (ระยองอีซูซุเซลส์)</strong> | สาขา: <strong className="font-mono">{selectedVoucherForPrint.branch_code}</strong></div>
                    <div>ไปคลัง: <strong className="font-mono text-emerald-700">{selectedVoucherForPrint.to_whs} {selectedVoucherForPrint.to_whs_name ? `(${selectedVoucherForPrint.to_whs_name})` : "(คลังหลัก)"}</strong></div>
                    <div>สถานะ: <strong className="text-emerald-700">สมบูรณ์ (Active)</strong></div>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="bg-slate-100 border-b border-slate-200 font-bold">
                      <tr>
                        <th className="p-2 text-center w-10">ลำดับ</th>
                        <th className="p-2 text-left w-40">เลขคัสซี/ตัวถัง</th>
                        <th className="p-2 text-left w-24">รหัสสินค้า</th>
                        <th className="p-2 text-left">รายละเอียดสินค้า</th>
                        <th className="p-2 text-center w-24">สี</th>
                        <th className="p-2 text-right w-14">จำนวน</th>
                        <th className="p-2 text-right w-24">ต้นทุน/หน่วย</th>
                        <th className="p-2 text-right w-24 text-amber-700">ค่าขนส่ง</th>
                        <th className="p-2 text-right w-28">มูลค่ารวม (บาท)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedVoucherForPrint.items?.map((it: any, idx: number) => (
                        <tr key={idx} className="h-7">
                          <td className="p-2 text-center font-mono text-slate-500">{idx + 1}</td>
                          <td className="p-2 font-mono font-semibold text-slate-900">{it.frame_no}</td>
                          <td className="p-2 font-mono text-slate-600">{it.item_code}</td>
                          <td className="p-2 text-slate-800">{it.item_name || "-"}</td>
                          <td className="p-2 text-center text-slate-600">{it.color_name || it.color_code || "-"}</td>
                          <td className="p-2 text-right font-mono">{it.qty}</td>
                          <td className="p-2 text-right font-mono text-slate-600">{formatCurrency(it.unit_cost)}</td>
                          <td className="p-2 text-right font-mono text-amber-700 font-medium">{formatCurrency(it.transfer_amount || 0)}</td>
                          <td className="p-2 text-right font-mono font-bold text-slate-900">{formatCurrency(it.total_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                      <tr>
                        <td colSpan={5} className="p-2 text-right">รวมทั้งสิ้น:</td>
                        <td className="p-2 text-right font-mono">{selectedVoucherForPrint.total_qty}</td>
                        <td className="p-2"></td>
                        <td className="p-2 text-right font-mono text-amber-700">
                          {formatCurrency(selectedVoucherForPrint.total_transfer_amount || 0)}
                        </td>
                        <td className="p-2 text-right font-mono text-blue-700">
                          {formatCurrency(selectedVoucherForPrint.total_amount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Signatures: 4-Column Clean Table for Perfect Screen & Print Layout */}
                <table className="signature-table" style={{ width: '100%', border: 'none', borderCollapse: 'collapse', marginTop: '36px' }}>
                  <tbody>
                    <tr>
                      <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                        <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้จ่ายโอน (อู่ต่อเติม)</p>
                          <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                        </div>
                      </td>
                      <td style={{ width: '25%', textAlign: 'center', border: 'none', verticalAlign: 'top', padding: '0 8px' }}>
                        <div style={{ borderTop: '1px solid #94a3b8', paddingTop: '6px' }}>
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้รับโอน (คลังปลายทาง)</p>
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
                          <p className="font-semibold text-slate-800 text-[10px]">ผู้อนุมัติโอนย้าย</p>
                          <p className="mt-8 text-slate-400 text-[10px]">วันที่ ...../...../.....</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
            <span className="text-xs text-slate-500">
              กดปุ่ม "สั่งพิมพ์" เพื่อพิมพ์เอกสารขนาด A4 ผ่านระบบพิมพ์มาตรฐาน
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintOpen(false)}
                className="h-8 text-xs bg-white"
              >
                ปิด (Esc)
              </Button>
              <Button
                size="sm"
                onClick={handleExecutePrint}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium gap-1 shadow-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print Voucher)
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
