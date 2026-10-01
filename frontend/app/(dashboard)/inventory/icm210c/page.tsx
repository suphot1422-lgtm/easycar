"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, FileSpreadsheet,
  ChevronLeft, ChevronRight, Plus, Calendar,
  Building2, Warehouse, Car, CheckCircle2,
  AlertCircle, X, ExternalLink, ArrowRight, Eye, Trash2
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
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 10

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
  from_whs: string
  to_whs: string
  qty: number
  unit_cost: number
  total_amount: number
  ref_doc: string | null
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

export default function ICM210CPage() {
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

  // ── States: Multi-Step Wizard Modal (Rule 13 & 27) ──
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [saving, setSaving] = useState(false)

  // Wizard Header State (Step 1 - SCRN01 / SCRN06)
  const [wizCompany, setWizCompany] = useState("99")
  const [wizBranch, setWizBranch] = useState("00")
  const [wizDocCode, setWizDocCode] = useState("221")
  const [wizDocDate, setWizDocDate] = useState("01/10/26")
  const [wizFromWhs, setWizFromWhs] = useState("GD1")
  const [wizToWhs, setWizToWhs] = useState("W00")
  const [wizDescription, setWizDescription] = useState("W00 Rec. From GD1")

  // Wizard Current Line Input State (Step 2 - SCRN02)
  const [lineFrameNo, setLineFrameNo] = useState("")
  const [lineItemCode, setLineItemCode] = useState("")
  const [lineItemName, setLineItemName] = useState("")
  const [lineEngineNo, setLineEngineNo] = useState("")
  const [lineColorCode, setLineColorCode] = useState("DWP")
  const [lineColorName, setLineColorName] = useState("")
  const [lineQty, setLineQty] = useState(1)
  const [lineUnitCost, setLineUnitCost] = useState(815887.85)
  const [lineTransferAmount, setLineTransferAmount] = useState(0)
  const [lineRefDoc, setLineRefDoc] = useState("")
  const [lineRefDate, setLineRefDate] = useState("01/10/26")
  const [lineRemarks1, setLineRemarks1] = useState("สมุดรับประกันและเครื่องมือ")
  const [lineRemarks2, setLineRemarks2] = useState("ครบชุด")

  // Wizard Lines List (Step 3 - SFL03 Subfile)
  const [wizardItems, setWizardItems] = useState<ItemLineForm[]>([])

  // ── States: F4 Lookups & Print Dialog ──
  const [isChassisModalOpen, setIsChassisModalOpen] = useState(false)
  const [chassisSearchQuery, setChassisSearchQuery] = useState("")
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [selectedVoucherForPrint, setSelectedVoucherForPrint] = useState<any>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  // ── 1. Fetch Main Data (iszdta.BIKIT2) ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icm210", window.location.origin)
      if (docCodeFilter !== "ALL") {
        url.searchParams.set("doc_code", docCodeFilter)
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
        const [wRes, cRes, chRes] = await Promise.all([
          fetch("/api/v1/inv/lookups/warehouses"),
          fetch("/api/v1/inv/lookups/colors"),
          fetch("/api/v1/inv/lookups/chassis?limit=100"),
        ])
        if (wRes.ok) setWarehouses(await wRes.json())
        if (cRes.ok) setColors(await cRes.json())
        if (chRes.ok) setChassisList(await chRes.json())
      } catch (err) {
        console.error("Failed to load inventory lookups", err)
      }
    }
    fetchLookups()
  }, [])

  // ── 3. Client-side Filtering & Pagination ──
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (docCodeFilter !== "ALL") {
      result = result.filter((i) => i.doc_code === docCodeFilter)
    }
    if (whsFilter !== "ALL") {
      result = result.filter((i) => i.to_whs === whsFilter || i.from_whs === whsFilter)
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
          (i.description && i.description.toLowerCase().includes(q))
      )
    }
    return result
  }, [items, docCodeFilter, whsFilter, searchQuery])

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
        const selected = currentPageItems[selectedRowIndex ?? 0]
        if (selected) handleOpenPrint(selected)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          const next = (prev ?? 0) + 1
          return next < currentPageItems.length ? next : prev
        })
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedRowIndex((prev) => {
          const next = (prev ?? 0) - 1
          return next >= 0 ? next : 0
        })
      } else if (e.key === "Enter") {
        e.preventDefault()
        const selected = currentPageItems[selectedRowIndex ?? 0]
        if (selected) handleOpenPrint(selected)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isWizardOpen, isChassisModalOpen, isPrintOpen, currentPageItems, selectedRowIndex, router, fetchData])

  // ── 5. Wizard Flow Handlers ──
  const handleOpenNewWizard = () => {
    setWizardStep(1)
    setWizCompany("99")
    setWizBranch("00")
    setWizDocCode("221")
    setWizDocDate("01/10/26")
    setWizFromWhs("GD1")
    setWizToWhs("W00")
    setWizDescription("W00 Rec. From GD1")
    setWizardItems([])
    resetLineForm()
    setIsWizardOpen(true)
  }

  const resetLineForm = () => {
    setLineFrameNo("")
    setLineItemCode("")
    setLineItemName("")
    setLineEngineNo("")
    setLineColorCode("DWP")
    setLineColorName("")
    setLineQty(1)
    setLineUnitCost(815887.85)
    setLineTransferAmount(0)
    setLineRefDoc("")
    setLineRefDate("01/10/26")
    setLineRemarks1("สมุดรับประกันและเครื่องมือ")
    setLineRemarks2("ครบชุด")
  }

  const handleSelectChassis = (ch: ChassisOption) => {
    setLineFrameNo(ch.frame_no)
    setLineItemCode(ch.item_code)
    setLineItemName(ch.item_name)
    setLineColorCode(ch.color_code || "DWP")
    setLineColorName(ch.color_name || "")
    if (ch.current_whs) setWizFromWhs(ch.current_whs)
    if (ch.unit_cost > 0) setLineUnitCost(ch.unit_cost)
    setIsChassisModalOpen(false)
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

      const res = await fetch("/api/v1/inv/icm210", {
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
      const res = await fetch(`/api/v1/inv/icm210/${item.doc_code}/${item.doc_no}?company=${item.company_code}&branch=${item.branch_code}`)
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
          to_whs: item.to_whs,
          total_qty: item.qty,
          total_amount: item.total_amount,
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
          <title>ใบรับรถเข้าอู่ต่อเติม - ${selectedVoucherForPrint?.doc_code}/${selectedVoucherForPrint?.doc_no}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: sans-serif, monospace; }
            body { margin: 0; padding: 12px; font-size: 11px; color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 5px 7px; }
            th { background-color: #f8fafc; font-weight: bold; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .font-mono { font-family: monospace; }
            .font-bold { font-weight: bold; }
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
      }, 1000)
    }, 300)
  }

  // ── 7. Export to Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICM210C",
      reportTitle: "บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (Workshop Inward Transfer)",
      params: {
        "ประเภทเอกสาร": docCodeFilter,
        "คลัง": whsFilter,
      },
      headers: [
        "ลำดับ", "วันที่เอกสาร", "เอกสาร", "เลขคัสซี/ตัวถัง", "รหัสสินค้า",
        "รายละเอียดสินค้า", "จากคลัง", "ไปคลัง", "จำนวน", "ต้นทุน/หน่วย",
        "มูลค่ารวม (บาท)", "เอกสารอ้างอิง"
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        `${r.doc_code}/${r.doc_no}`,
        r.frame_no,
        r.item_code,
        r.item_name || "-",
        r.from_whs,
        r.to_whs,
        r.qty,
        r.unit_cost,
        r.total_amount,
        r.ref_doc || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนรับ": `${totalQty} คัน`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50 pb-16">
      
      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 1: Header Bar with ICM210C Badge & Refresh Button (F12)           */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICM210C
            </span>
            <span className="text-sm font-bold text-slate-800">
              บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (Workshop Transfer In)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              ENTRY
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200 flex items-center gap-1.5"
              title="รีเฟรชข้อมูล (F12)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 2: Balanced 2-Row Filter Bar (Rule 20)                            */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="mx-3 mt-3 p-3 bg-white border border-slate-200 rounded shadow-sm flex flex-col gap-2">
        {/* แถวที่ 1: ค้นหาข้อความหลัก + ตัวกรองช่วงวันที่ */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="ค้นหาเลขคัสซี, รหัสสินค้า, รุ่นรถ, เลขที่เอกสาร, อ้างอิง..."
              className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
              maxLength={50}
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">ช่วงวันที่:</span>
            <AS400DatePicker
              value={filterDateFrom}
              onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
              className="w-28 h-8 text-xs"
            />
            <span className="text-slate-400">ถึง</span>
            <AS400DatePicker
              value={filterDateTo}
              onChange={(val) => { setFilterDateTo(val); setPage(1); }}
              className="w-28 h-8 text-xs"
            />
            {(filterDateFrom || filterDateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setFilterDateFrom(""); setFilterDateTo(""); setPage(1); }}
                className="h-8 px-2 text-xs text-rose-600 hover:bg-rose-50"
              >
                ล้างวันที่
              </Button>
            )}
          </div>
        </div>

        {/* แถวที่ 2: Dropdown ตาม AS/400 DSPF (รหัสเอกสาร, คลังสินค้า) */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-slate-600 font-semibold">ประเภทเอกสาร:</span>
            <select
              value={docCodeFilter}
              onChange={(e) => { setDocCodeFilter(e.target.value); setPage(1); }}
              className="h-7 text-xs border border-slate-200 rounded px-2 bg-slate-50 text-slate-700"
            >
              <option value="ALL">-- เอกสารทั้งหมด --</option>
              <option value="221">221 - รับโอนเข้าอู่ต่อเติม</option>
              <option value="211">211 - ใบสั่งงานดัดแปลง</option>
              <option value="212">212 - โอนเข้าศูนย์บริการ</option>
            </select>

            <span className="text-slate-600 font-semibold ml-2">คลังสินค้า:</span>
            <select
              value={whsFilter}
              onChange={(e) => { setWhsFilter(e.target.value); setPage(1); }}
              className="h-7 text-xs border border-slate-200 rounded px-2 bg-slate-50 text-slate-700"
            >
              <option value="ALL">-- ทุกคลังสินค้า --</option>
              {warehouses.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} - {w.name}
                </option>
              ))}
            </select>
          </div>

          {(searchQuery || docCodeFilter !== "ALL" || whsFilter !== "ALL" || filterDateFrom || filterDateTo) && (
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
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200"
            >
              ล้างตัวกรองทั้งหมด
            </Button>
          )}
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 3: Bounded Viewport Table (Rule 12: 10 Rows per Page)             */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="mx-3 mt-3 flex-1 flex flex-col min-h-0 bg-white border border-slate-200 rounded shadow-sm overflow-hidden">
        <div className="text-[11px] text-slate-500 px-3 py-1.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
          <span>(ใช้ปุ่มลูกศรขึ้น/ลง เพื่อเลื่อนรายการ | ดับเบิลคลิกเพื่อเปิดดูและพิมพ์เอกสาร)</span>
          <span className="font-mono text-slate-400">Total: {filteredItems.length} records</span>
        </div>

        <div className="overflow-x-auto max-h-[calc(100vh-390px)] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              <TableRow className="h-8">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-20 font-bold">วันที่</TableHead>
                <TableHead className="w-24 font-bold text-center">เอกสาร</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[170px] font-bold">รายละเอียดสินค้า/รุ่นรถ</TableHead>
                <TableHead className="w-20 text-center font-bold">จากคลัง</TableHead>
                <TableHead className="w-20 text-center font-bold">ไปคลัง</TableHead>
                <TableHead className="w-16 text-right font-bold">จำนวน</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="w-28 font-bold">อ้างอิง</TableHead>
                <TableHead className="w-16 text-center font-bold">จัดการ</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-36 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    กำลังดึงข้อมูลรับรถเข้าอู่จาก AS/400 (BIKIT2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-36 text-center text-slate-400">
                    ไม่พบข้อมูลรับรถเข้าอู่ตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedRowIndex === idx

                  return (
                    <TableRow
                      key={`${item.doc_code}-${item.doc_no}-${item.seq_no}-${idx}`}
                      onClick={() => setSelectedRowIndex(idx)}
                      onDoubleClick={() => handleOpenPrint(item)}
                      className={cn(
                        "h-8 cursor-pointer transition-colors",
                        isSelected
                          ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                          : "hover:bg-slate-50/70"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500 py-1">
                        {globalIdx}
                      </TableCell>
                      <TableCell className="font-mono text-slate-700 py-1">
                        {item.doc_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 py-1">
                        {item.doc_code}/{item.doc_no}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-900 py-1">
                        {item.frame_no}
                      </TableCell>
                      <TableCell className="font-mono text-slate-600 py-1">
                        {item.item_code}
                      </TableCell>
                      <TableCell className="text-slate-800 py-1 truncate max-w-[200px]" title={item.item_name || item.item_code}>
                        {item.item_name || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-medium text-slate-600 py-1">
                        {item.from_whs}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 py-1">
                        {item.to_whs}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 py-1">
                        {item.qty}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-700 py-1">
                        {formatCurrency(item.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-rose-700 py-1">
                        {formatCurrency(item.total_amount)}
                      </TableCell>
                      <TableCell className="font-mono text-slate-500 py-1 truncate max-w-[120px]" title={item.ref_doc || ""}>
                        {item.ref_doc || "-"}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleOpenPrint(item); }}
                            className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="พิมพ์เอกสาร (F8)"
                          >
                            <Printer className="w-3.5 h-3.5" />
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

        {/* Pagination Bar (Rule 7, 12) */}
        <div className="p-2.5 bg-slate-50/80 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">
            แสดง {filteredItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, filteredItems.length)} จากทั้งหมด <span className="font-bold text-slate-900">{filteredItems.length}</span> รายการ
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedRowIndex(0); }}
              className="h-7 text-xs border-slate-300"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>ก่อนหน้า</span>
            </Button>
            <span className="px-2 font-medium font-mono text-slate-700">
              หน้า {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => { setPage((p) => Math.min(totalPages, p + 1)); setSelectedRowIndex(0); }}
              className="h-7 text-xs border-slate-300"
            >
              <span>ถัดไป</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 4: Locked Sticky Footer Bar (Rule 10, 22)                         */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-20 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-4 py-2 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 mr-4 min-w-0">
          <span className="text-slate-600">
            รวมจำนวนรับ: <span className="font-mono font-bold text-slate-900">{totalQty}</span> คัน
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-600">
            มูลค่ารวม:{" "}
            <span className="font-mono font-bold text-rose-700 text-sm">
              {formatCurrency(totalAmount)}
            </span>{" "}
            บาท
          </span>
          <span className="text-slate-300 hidden md:inline">|</span>
          <span className="text-slate-400 font-mono text-[11px] hidden md:inline">
            [F1] จัดทำใหม่ | [F5] รีเฟรช | [F8] พิมพ์ | [F3] ออก
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Primary Add Button (Rule 22: no duplicate ++) */}
          <Button
            type="button"
            size="sm"
            onClick={handleOpenNewWizard}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3.5 font-medium shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>จัดทำใบรับรถเข้าอู่ใหม่ (F1)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const selected = currentPageItems[selectedRowIndex ?? 0]
              if (selected) handleOpenPrint(selected)
            }}
            className="border-slate-300 text-slate-700 h-8 px-3 text-xs flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-indigo-600" />
            <span>พิมพ์ (F8)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="border-slate-300 text-slate-700 h-8 px-3 text-xs flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>ส่งออก Excel</span>
          </Button>

          {/* Global Exit Button (Rule 10) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/inventory")}
            className="border-slate-300 text-slate-700 h-8 px-4 text-xs hover:bg-slate-100"
          >
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Modal 1: 4-Step Transaction Wizard Dialog (Rule 13, 26, 27)               */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white">
          {/* Fixed Header */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 shrink-0 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                  ICM210
                </span>
                <DialogTitle className="text-base font-bold text-slate-900">
                  บันทึกรับรถเข้าอู่ต่อเติม (Workshop Inward Transfer)
                </DialogTitle>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                สร้างเอกสารการโอนย้ายรถยนต์เข้าอู่ต่อเติมตามสถาปัตยกรรม AS/400 Multi-Step Wizard
              </p>
            </div>

            {/* Step Indicators */}
            <div className="flex items-center gap-2">
              {[
                { step: 1, label: "หัวเอกสาร" },
                { step: 2, label: "รายละเอียดรถ" },
                { step: 3, label: "ตารางรถ" },
                { step: 4, label: "สรุปยืนยัน" },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setWizardStep(s.step as any)}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors",
                    wizardStep === s.step
                      ? "bg-indigo-600 text-white shadow-sm"
                      : wizardStep > s.step
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  )}
                >
                  <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
                    {s.step}
                  </span>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Internal Scrollable Content (Rule 9) */}
          <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
            {/* STEP 1: กำหนดหัวเอกสาร (SCRN01 / SCRN06) */}
            {wizardStep === 1 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="p-3 bg-blue-50/60 rounded border border-blue-200 flex items-center gap-2 text-blue-800 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  <span>ขั้นตอนที่ 1: กำหนดข้อมูลหัวเอกสาร, วันที่รับรถ, คลังต้นทาง และคลังปลายทาง</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="font-semibold text-slate-700">รหัสบริษัท (Company):</label>
                    <Input
                      value="99 - สำนักงานใหญ่"
                      disabled
                      className="mt-1 h-8 text-xs font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">รหัสสาขา (Branch):</label>
                    <Input
                      value="00 - สำนักงานใหญ่"
                      disabled
                      className="mt-1 h-8 text-xs font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">รหัสประเภทเอกสาร (Doc Code):</label>
                    <select
                      value={wizDocCode}
                      onChange={(e) => setWizDocCode(e.target.value)}
                      className="mt-1 w-full h-8 text-xs border border-slate-300 rounded px-2.5 bg-white"
                    >
                      <option value="221">221 - รับโอนเข้าอู่ต่อเติม</option>
                      <option value="211">211 - ใบสั่งงานดัดแปลง</option>
                      <option value="212">212 - โอนเข้าศูนย์บริการ</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">วันที่รับเอกสาร (DD/MM/YY):</label>
                    <div className="mt-1">
                      <AS400DatePicker
                        value={wizDocDate}
                        onChange={setWizDocDate}
                        className="w-full h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">จากคลังสินค้า (From Warehouse):</label>
                    <select
                      value={wizFromWhs}
                      onChange={(e) => {
                        setWizFromWhs(e.target.value)
                        setWizDescription(`${wizToWhs} Rec. From ${e.target.value}`)
                      }}
                      className="mt-1 w-full h-8 text-xs border border-slate-300 rounded px-2.5 bg-white"
                    >
                      {warehouses.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} - {w.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">ไปยังคลังสินค้า (To Warehouse - อู่):</label>
                    <select
                      value={wizToWhs}
                      onChange={(e) => {
                        setWizToWhs(e.target.value)
                        setWizDescription(`${e.target.value} Rec. From ${wizFromWhs}`)
                      }}
                      className="mt-1 w-full h-8 text-xs border border-slate-300 rounded px-2.5 bg-white"
                    >
                      {warehouses.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} - {w.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="font-semibold text-slate-700">คำอธิบายรายการ (Description):</label>
                    <Input
                      value={wizDescription}
                      onChange={(e) => setWizDescription(e.target.value)}
                      maxLength={30}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: รายละเอียดรถยนต์และการโอน (SCRN02) */}
            {wizardStep === 2 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="p-3 bg-amber-50/70 rounded border border-amber-200 flex items-center justify-between text-amber-900 font-medium">
                  <div className="flex items-center gap-2">
                    <Car className="w-4 h-4 text-amber-700" />
                    <span>ขั้นตอนที่ 2: ระบุรายละเอียดรถยนต์ (เลขคัสซี, รุ่นรถ, สี, ต้นทุน, และอ้างอิง)</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsChassisModalOpen(true)}
                    className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>ค้นหาคัสซีว่าง (F4)</span>
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="font-semibold text-slate-700">เลขคัสซี / ตัวถัง (Frame No):</label>
                    <div className="flex gap-2 mt-1">
                      <Input
                        value={lineFrameNo}
                        onChange={(e) => setLineFrameNo(e.target.value)}
                        placeholder="กรอกหรือเลือกคัสซี..."
                        maxLength={20}
                        className="h-8 text-xs font-mono font-bold"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsChassisModalOpen(true)}
                        className="h-8 px-3 text-xs border-slate-300"
                      >
                        ค้นหา (F4)
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">เลขเครื่องยนต์ (Engine No):</label>
                    <Input
                      value={lineEngineNo}
                      onChange={(e) => setLineEngineNo(e.target.value)}
                      maxLength={20}
                      className="mt-1 h-8 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">รหัสสินค้า / รหัสรุ่น:</label>
                    <Input
                      value={lineItemCode}
                      onChange={(e) => setLineItemCode(e.target.value)}
                      maxLength={18}
                      className="mt-1 h-8 text-xs font-mono"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="font-semibold text-slate-700">ชื่อสินค้า / รุ่นรถยนต์:</label>
                    <Input
                      value={lineItemName}
                      onChange={(e) => setLineItemName(e.target.value)}
                      maxLength={40}
                      className="mt-1 h-8 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">รหัสสีรถ (Color):</label>
                    <select
                      value={lineColorCode}
                      onChange={(e) => {
                        setLineColorCode(e.target.value)
                        const c = colors.find((x) => x.code === e.target.value)
                        if (c) setLineColorName(c.name)
                      }}
                      className="mt-1 w-full h-8 text-xs border border-slate-300 rounded px-2.5 bg-white"
                    >
                      {colors.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} - {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">จำนวนรับ (Qty):</label>
                    <Input
                      type="number"
                      value={lineQty}
                      onChange={(e) => setLineQty(Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="mt-1 h-8 text-xs text-right font-mono"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">ต้นทุนต่อหน่วย (บาท):</label>
                    <Input
                      type="number"
                      value={lineUnitCost}
                      onChange={(e) => setLineUnitCost(Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="mt-1 h-8 text-xs text-right font-mono font-bold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">ค่าต่อเติม / โอนย้าย (บาท):</label>
                    <Input
                      type="number"
                      value={lineTransferAmount}
                      onChange={(e) => setLineTransferAmount(Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      className="mt-1 h-8 text-xs text-right font-mono"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">เลขที่เอกสารอ้างอิง:</label>
                    <Input
                      value={lineRefDoc}
                      onChange={(e) => setLineRefDoc(e.target.value)}
                      maxLength={15}
                      className="mt-1 h-8 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">วันที่เอกสารอ้างอิง:</label>
                    <div className="mt-1">
                      <AS400DatePicker
                        value={lineRefDate}
                        onChange={setLineRefDate}
                        className="w-full h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700">หมายเหตุ 1:</label>
                    <Input
                      value={lineRemarks1}
                      onChange={(e) => setLineRemarks1(e.target.value)}
                      maxLength={30}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="font-semibold text-slate-700">หมายเหตุ 2:</label>
                    <Input
                      value={lineRemarks2}
                      onChange={(e) => setLineRemarks2(e.target.value)}
                      maxLength={30}
                      className="mt-1 h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    type="button"
                    onClick={handleAddLineToVoucher}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 px-4 flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มรถคันนี้เข้าในเอกสาร</span>
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 3: ตารางรายการรถในเอกสารนี้ (SFL03 Subfile Grid) */}
            {wizardStep === 3 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="p-3 bg-emerald-50 rounded border border-emerald-200 flex items-center justify-between text-emerald-900 font-medium">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>ขั้นตอนที่ 3: ตรวจสอบรายการรถยนต์ในเอกสาร (จำนวน {wizardItems.length} คัน)</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setWizardStep(2)}
                    className="h-7 text-xs border-emerald-300 text-emerald-800 bg-white"
                  >
                    + เพิ่มรถอีกคัน
                  </Button>
                </div>

                {wizardItems.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 bg-slate-50 border border-dashed rounded">
                    ยังไม่มีรายการรถยนต์ในเอกสาร กรุณากลับไปขั้นตอนที่ 2 เพื่อเพิ่มรถ
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-100 text-[11px]">
                        <TableRow className="h-8">
                          <TableHead className="w-10 text-center font-bold">ลำดับ</TableHead>
                          <TableHead className="font-bold">เลขคัสซี/ตัวถัง</TableHead>
                          <TableHead className="font-bold">รุ่นรถยนต์</TableHead>
                          <TableHead className="w-20 text-center font-bold">สี</TableHead>
                          <TableHead className="w-20 text-center font-bold">จากคลัง</TableHead>
                          <TableHead className="w-20 text-center font-bold">ไปคลัง</TableHead>
                          <TableHead className="w-16 text-right font-bold">จำนวน</TableHead>
                          <TableHead className="w-28 text-right font-bold">ต้นทุน (บาท)</TableHead>
                          <TableHead className="w-12 text-center font-bold">ลบ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs divide-y divide-slate-100">
                        {wizardItems.map((it, idx) => (
                          <TableRow key={idx} className="h-8">
                            <TableCell className="text-center font-mono text-slate-500 py-1">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-bold text-slate-900 py-1">{it.frame_no}</TableCell>
                            <TableCell className="text-slate-800 py-1">{it.item_name || it.item_code}</TableCell>
                            <TableCell className="text-center font-mono py-1">{it.color_code}</TableCell>
                            <TableCell className="text-center font-mono py-1">{it.from_whs}</TableCell>
                            <TableCell className="text-center font-mono font-bold text-emerald-700 py-1">{it.to_whs}</TableCell>
                            <TableCell className="text-right font-mono font-bold py-1">{it.qty}</TableCell>
                            <TableCell className="text-right font-mono text-slate-700 py-1">{formatCurrency(it.unit_cost)}</TableCell>
                            <TableCell className="text-center py-1">
                              <button
                                type="button"
                                onClick={() => handleRemoveLine(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}

            {/* STEP 4: สรุปและยืนยันการบันทึก (SCRN03) */}
            {wizardStep === 4 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="p-3 bg-indigo-50 rounded border border-indigo-200 flex items-center gap-2 text-indigo-900 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  <span>ขั้นตอนที่ 4: สรุปยอดรวมและยืนยันการจัดทำใบรับรถเข้าอู่</span>
                </div>

                <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded">
                  <div>
                    <span className="text-slate-500">ประเภทเอกสาร:</span>
                    <p className="font-bold text-slate-900">{wizDocCode} - รับโอนเข้าอู่ต่อเติม</p>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่เอกสาร:</span>
                    <p className="font-bold font-mono text-slate-900">{wizDocDate}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">คลังต้นทาง:</span>
                    <p className="font-bold font-mono text-slate-900">{wizFromWhs}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">คลังปลายทาง (อู่):</span>
                    <p className="font-bold font-mono text-emerald-700">{wizToWhs}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">รวมจำนวนรถที่รับ:</span>
                    <p className="text-base font-bold font-mono text-indigo-700">
                      {wizardItems.length > 0 ? wizardItems.reduce((acc, c) => acc + c.qty, 0) : lineQty} คัน
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">มูลค่าต้นทุนรวมทั้งสิ้น:</span>
                    <p className="text-base font-bold font-mono text-rose-700">
                      {formatCurrency(
                        wizardItems.length > 0
                          ? wizardItems.reduce((acc, c) => acc + c.qty * c.unit_cost, 0)
                          : lineQty * lineUnitCost
                      )}{" "}
                      บาท
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-500 text-center">
                  เมื่อกดยืนยันบันทึก ระบบจะรันเลขที่เอกสารให้อัตโนมัติจาก BIKNB1 และอัปเดตประวัติการเคลื่อนไหวลงใน BIKIT2
                </p>
              </div>
            )}
          </div>

          {/* Fixed Footer (Rule 9) */}
          <div className="p-3 bg-slate-50 border-t border-slate-200 shrink-0 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsWizardOpen(false)}
              className="h-8 text-xs border-slate-300"
            >
              ยกเลิก (F12)
            </Button>

            <div className="flex items-center gap-2">
              {wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWizardStep((s) => (s - 1) as any)}
                  className="h-8 text-xs border-slate-300"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  <span>ย้อนกลับ</span>
                </Button>
              )}

              {wizardStep < 4 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 2 && !lineFrameNo && wizardItems.length === 0) {
                      alert("กรุณาระบุเลขคัสซีรถยนต์")
                      return
                    }
                    if (wizardStep === 2 && lineFrameNo) {
                      handleAddLineToVoucher()
                    } else {
                      setWizardStep((s) => (s + 1) as any)
                    }
                  }}
                  className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  <span>ถัดไป</span>
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveVoucher}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4"
                >
                  {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกเอกสาร (Enter)"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Modal 2: F4 Lookup Chassis Dialog (ICM210S SFLSER)                        */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent showClose={false} className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white">
          <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0 flex items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-indigo-600" />
              <span>ค้นหาเลขคัสซี / ตัวถังรถยนต์ (F4 Lookup Chassis)</span>
            </DialogTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsChassisModalOpen(false)}
              className="h-7 w-7 p-0 rounded-full"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="p-3 border-b border-slate-100 shrink-0">
            <Input
              value={chassisSearchQuery}
              onChange={(e) => setChassisSearchQuery(e.target.value)}
              placeholder="พิมพ์ค้นหาเลขคัสซี หรือ รุ่นรถ..."
              className="h-8 text-xs"
            />
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px] sticky top-0 z-10">
                <TableRow className="h-7">
                  <TableHead className="font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="font-bold">รุ่นรถยนต์</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-20 text-center font-bold">คลังปัจจุบัน</TableHead>
                  <TableHead className="w-24 text-right font-bold">ต้นทุน (บาท)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs divide-y divide-slate-100">
                {chassisList
                  .filter((c) =>
                    !chassisSearchQuery.trim() ||
                    c.frame_no.toLowerCase().includes(chassisSearchQuery.toLowerCase()) ||
                    c.item_name.toLowerCase().includes(chassisSearchQuery.toLowerCase())
                  )
                  .map((ch, idx) => (
                    <TableRow
                      key={idx}
                      onClick={() => handleSelectChassis(ch)}
                      className="h-8 cursor-pointer hover:bg-indigo-50/80 transition-colors"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 py-1">{ch.frame_no}</TableCell>
                      <TableCell className="text-slate-800 py-1">{ch.item_name || ch.item_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{ch.color_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{ch.current_whs || "-"}</TableCell>
                      <TableCell className="text-right font-mono py-1">{formatCurrency(ch.unit_cost)}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>

          <div className="p-2.5 bg-slate-50 border-t border-slate-200 shrink-0 flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsChassisModalOpen(false)}
              className="h-7 text-xs"
            >
              ปิด (F12)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Modal 3: Print Voucher Dialog (Rule 23)                                   */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent showClose={false} className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white">
          <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-indigo-600" />
              <DialogTitle className="text-sm font-bold text-slate-900">
                พิมพ์ใบรับรถเข้าอู่ต่อเติม - {selectedVoucherForPrint?.doc_code}/{selectedVoucherForPrint?.doc_no}
              </DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleExecutePrint}
                className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>สั่งพิมพ์</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsPrintOpen(false)}
                className="h-7 text-xs border-slate-300"
              >
                ปิด (F3)
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 bg-slate-100 flex justify-center">
            <div
              id="printable-voucher"
              className="w-full max-w-2xl bg-white border border-slate-300 shadow p-6 text-xs text-slate-800 space-y-4"
            >
              {/* Report Header */}
              <div className="text-center border-b border-slate-300 pb-3 space-y-1">
                <h2 className="text-base font-bold tracking-wide">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                <h3 className="text-sm font-bold">ใบสำคัญรับรถเข้าอู่ต่อเติม / ดัดแปลง</h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  (WORKSHOP INWARD TRANSFER VOUCHER - ICM210)
                </p>
              </div>

              {/* Voucher Meta Info */}
              <div className="grid grid-cols-2 gap-2 text-xs py-2 border-b border-slate-200">
                <div>
                  <span className="font-semibold">เลขที่เอกสาร: </span>
                  <span className="font-mono font-bold text-indigo-700">
                    {selectedVoucherForPrint?.doc_code}/{selectedVoucherForPrint?.doc_no}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-semibold">วันที่: </span>
                  <span className="font-mono">{selectedVoucherForPrint?.doc_date_formatted}</span>
                </div>
                <div>
                  <span className="font-semibold">จากคลัง: </span>
                  <span className="font-mono font-semibold">
                    {selectedVoucherForPrint?.from_whs} - {selectedVoucherForPrint?.from_whs_name || "บจก.ยานสยามขนส่ง"}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-semibold">เข้าคลังอู่: </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {selectedVoucherForPrint?.to_whs} - {selectedVoucherForPrint?.to_whs_name || "ระยอง (อู่ต่อเติม)"}
                  </span>
                </div>
              </div>

              {/* Voucher Table */}
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 p-1.5 w-10 text-center font-bold">ลำดับ</th>
                    <th className="border border-slate-300 p-1.5 text-left font-bold">เลขคัสซี / ตัวถัง</th>
                    <th className="border border-slate-300 p-1.5 text-left font-bold">รุ่นรถยนต์</th>
                    <th className="border border-slate-300 p-1.5 w-16 text-center font-bold">สี</th>
                    <th className="border border-slate-300 p-1.5 w-16 text-right font-bold">จำนวน</th>
                    <th className="border border-slate-300 p-1.5 w-28 text-right font-bold">ต้นทุน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedVoucherForPrint?.items?.map((it: any, idx: number) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 p-1.5 font-mono font-bold">{it.frame_no}</td>
                      <td className="border border-slate-300 p-1.5">{it.item_name || it.item_code}</td>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">{it.color_code || "-"}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">{it.qty}</td>
                      <td className="border border-slate-300 p-1.5 text-right font-mono">
                        {formatCurrency(it.unit_cost || it.total_amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={4} className="border border-slate-300 p-2 text-right">
                      รวมทั้งสิ้น:
                    </td>
                    <td className="border border-slate-300 p-2 text-right font-mono">
                      {selectedVoucherForPrint?.total_qty || 1} คัน
                    </td>
                    <td className="border border-slate-300 p-2 text-right font-mono text-rose-700">
                      {formatCurrency(selectedVoucherForPrint?.total_amount || 0)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-4 pt-12 text-center text-[11px]">
                <div className="space-y-8">
                  <div className="border-b border-slate-400 w-3/4 mx-auto" />
                  <p>ผู้ส่งมอบรถยนต์ (ขนส่ง)</p>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-slate-400 w-3/4 mx-auto" />
                  <p>ผู้รับมอบรถยนต์ (ช่างอู่)</p>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-slate-400 w-3/4 mx-auto" />
                  <p>ผู้จัดการฝ่ายคลัง / อนุมัติ</p>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
