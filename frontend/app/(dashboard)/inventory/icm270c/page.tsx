"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Search, RefreshCw, Printer, FileSpreadsheet, LogOut, ChevronLeft, ChevronRight,
  Plus, Trash2, CheckCircle2, AlertCircle, Eye, Calendar, Sparkles, Building2, Truck, ShieldCheck, Car
} from "lucide-react"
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

interface CarrierReceiptItem {
  status: string | null
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  receipt_date: number
  receipt_date_formatted: string
  chassis_no: string
  frame_no: string
  engine_no: string | null
  item_code: string
  item_name: string | null
  vendor_code: string
  vendor_name: string | null
  warehouse: string
  warehouse_name: string | null
  color_code: string | null
  color_name: string | null
  received_qty: number
  unit_cost: number
  total_amount: number
  vat_percent: number
  vat_amount: number
  ref_delivery_no: string | null
  ref_doc_no: string | number | null
}

interface ItemLineForm {
  chassis_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  warehouse: string
  qty: number
  unit_cost: number
  total_amount: number
  vat_percent: number
  vat_amount: number
  ref_delivery_no: string
  ref_doc_no: string
  remarks_1: string
  remarks_2: string
  description: string
}

interface LookupOption {
  code: string
  name: string
  address1?: string
  address2?: string
}

interface ChassisOption {
  frame_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  unit_cost: number
  engine_no?: string
}

interface VoucherDetailData {
  doc_code: string
  doc_code_name: string
  doc_no: number
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  doc_date: number | null
  doc_date_formatted: string
  receipt_date: number | null
  receipt_date_formatted: string
  vendor_code: string
  vendor_name: string
  warehouse: string
  warehouse_name: string
  ref_delivery_no: string | null
  ref_doc_no: string | null
  total_qty: number
  total_net_amount: number
  total_vat_amount: number
  grand_total_amount: number
  items: CarrierReceiptItem[]
  signatures: { role: string; name: string; date: string }[]
}

const COMMON_REMARKS_CHIPS = [
  "สภาพรถสมบูรณ์ 100%",
  "อุปกรณ์ติดรถครบถ้วน (แม่แรง, ยางอะไหล่)",
  "รับจากเทรลเลอร์ Tri Petch",
  "ส่งตรวจสภาพ PDI ก่อนส่งมอบ",
  "พบรอยขูดขีดเล็กน้อย (บันทึกรับสภาพแล้ว)",
]

export default function ICM270CPage() {
  const router = useRouter()

  // ── States: Data & List ──
  const [items, setItems] = useState<CarrierReceiptItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── States: Filters ──
  const [searchQuery, setSearchQuery] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("611")
  const [vendorFilter, setVendorFilter] = useState("ALL")
  const [whsFilter, setWhsFilter] = useState("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")

  // ── States: Lookups ──
  const [warehouses, setWarehouses] = useState<LookupOption[]>([])
  const [vendors, setVendors] = useState<LookupOption[]>([])
  const [colors, setColors] = useState<LookupOption[]>([])
  const [chassisList, setChassisList] = useState<ChassisOption[]>([])

  // ── States: Multi-Step Wizard Modal ──
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [saving, setSaving] = useState(false)

  // Wizard Header State (Step 1 - SCRN00 / SCRN01)
  const [wizCompany] = useState("99")
  const [wizCompanyName] = useState("บ.ระยองอีซูซุเซลส์ จก.")
  const [wizBranch] = useState("00")
  const [wizBranchName] = useState("สำนักงานใหญ่")
  const [wizDocCode] = useState("611")
  const [wizDocDate, setWizDocDate] = useState(getTodayDateFormatted())
  const [wizReceiptDate, setWizReceiptDate] = useState(getTodayDateFormatted())
  const [wizVendorCode, setWizVendorCode] = useState("30001")
  const [wizWarehouse, setWizWarehouse] = useState("GD1")
  const [wizDeliveryNote, setWizDeliveryNote] = useState("")
  const [wizRefInvoice, setWizRefInvoice] = useState("")
  const [wizHeaderRemarks1, setWizHeaderRemarks1] = useState("")
  const [wizHeaderRemarks2, setWizHeaderRemarks2] = useState("")
  const [wizDescription, setWizDescription] = useState("รับรถจากขนส่งลงคลัง GD1")

  // Wizard Current Line Input State (Step 2 - SCRN02)
  const [lineChassisNo, setLineChassisNo] = useState("")
  const [lineEngineNo, setLineEngineNo] = useState("")
  const [lineItemCode, setLineItemCode] = useState("")
  const [lineItemName, setLineItemName] = useState("")
  const [lineColorCode, setLineColorCode] = useState("")
  const [lineColorName, setLineColorName] = useState("")
  const [lineWarehouse, setLineWarehouse] = useState("GD1")
  const [lineQty] = useState(1)
  const [lineUnitCost, setLineUnitCost] = useState(0)
  const [lineRefDelivery, setLineRefDelivery] = useState("")
  const [lineRefDoc, setLineRefDoc] = useState("")
  const [lineRemarks1, setLineRemarks1] = useState("")
  const [lineRemarks2, setLineRemarks2] = useState("")
  const [lineDescription, setLineDescription] = useState("")
  const [chassisLookupWarning, setChassisLookupWarning] = useState("")
  const [isLookingUpChassis, setIsLookingUpChassis] = useState(false)

  // Wizard Lines List (Step 3 - SFL03 Subfile)
  const [wizardItems, setWizardItems] = useState<ItemLineForm[]>([])

  // ── States: F4 Lookups Modals ──
  const [isChassisModalOpen, setIsChassisModalOpen] = useState(false)
  const [chassisSearchQuery, setChassisSearchQuery] = useState("")
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false)
  const [vendorSearchQuery, setVendorSearchQuery] = useState("")

  // ── States: Print Modal ──
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<VoucherDetailData | null>(null)
  const [loadingPrint, setLoadingPrint] = useState(false)

  // ── 1. Fetch Main List Data ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icm270", window.location.origin)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())
      if (docCodeFilter && docCodeFilter !== "ALL") url.searchParams.set("doc_code", docCodeFilter)
      url.searchParams.set("limit", "200")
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
  }, [searchQuery, docCodeFilter])

  // ── 2. Fetch Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const [whsRes, colRes, chsRes, venRes] = await Promise.all([
        fetch("/api/v1/inv/lookups/warehouses"),
        fetch("/api/v1/inv/lookups/colors"),
        fetch("/api/v1/inv/lookups/chassis?limit=300"),
        fetch("/api/v1/inv/lookups/vendors?limit=100"),
      ])
      if (whsRes.ok) setWarehouses(await whsRes.json())
      if (colRes.ok) setColors(await colRes.json())
      if (chsRes.ok) setChassisList(await chsRes.json())
      if (venRes.ok) setVendors(await venRes.json())
    } catch (err) {
      console.error("Failed to load lookups", err)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    fetchLookups()
  }, [fetchLookups])

  // ── 2-Way Chassis Lookup ──
  const handleSelectChassis = (opt: ChassisOption) => {
    setLineChassisNo(opt.frame_no)
    setLineItemCode(opt.item_code)
    setLineItemName(opt.item_name)
    setLineColorCode(opt.color_code || "")
    setLineColorName(opt.color_name || "")
    if (opt.engine_no) setLineEngineNo(opt.engine_no)
    if (opt.unit_cost > 0) setLineUnitCost(opt.unit_cost)
    setChassisLookupWarning("")
    setIsChassisModalOpen(false)
  }

  const handleChassisBlur = async () => {
    const clean = lineChassisNo.trim()
    if (!clean) {
      setChassisLookupWarning("")
      return
    }

    const localMatch = chassisList.find((c) => c.frame_no.toUpperCase() === clean.toUpperCase())
    if (localMatch) {
      handleSelectChassis(localMatch)
      return
    }

    try {
      setIsLookingUpChassis(true)
      const url = new URL("/api/v1/inv/lookups/chassis", window.location.origin)
      url.searchParams.set("search", clean)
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
          setChassisLookupWarning(`ℹ️ เลขคัสซี "${clean}" เป็นรถยนต์ใหม่ กรุณาระบุรหัสสินค้าและข้อมูลให้ครบถ้วน`)
        }
      } else {
        setChassisLookupWarning("⚠️ เกิดข้อผิดพลาดในการตรวจสอบเลขคัสซี")
      }
    } catch (err) {
      console.error("Chassis lookup error:", err)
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

  // Filtered Items for List Table
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (vendorFilter && vendorFilter !== "ALL") {
      result = result.filter((i) => i.vendor_code === vendorFilter)
    }
    if (whsFilter && whsFilter !== "ALL") {
      result = result.filter((i) => i.warehouse === whsFilter)
    }
    if (filterDateFrom.trim()) {
      result = result.filter((i) => (i.receipt_date_formatted || i.doc_date_formatted) >= filterDateFrom.trim())
    }
    if (filterDateTo.trim()) {
      result = result.filter((i) => (i.receipt_date_formatted || i.doc_date_formatted) <= filterDateTo.trim())
    }
    return result
  }, [items, vendorFilter, whsFilter, filterDateFrom, filterDateTo])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.received_qty || 0), 0)
  }, [filteredItems])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

  // ── Reset Line Form ──
  const resetLineForm = () => {
    setLineChassisNo("")
    setLineEngineNo("")
    setLineItemCode("")
    setLineItemName("")
    setLineColorCode("")
    setLineColorName("")
    setLineWarehouse(wizWarehouse || "GD1")
    setLineUnitCost(0)
    setLineRefDelivery(wizDeliveryNote || "")
    setLineRefDoc(wizRefInvoice || "")
    setLineRemarks1("")
    setLineRemarks2("")
    setLineDescription(wizDescription || "รับรถจากขนส่งลงคลัง GD1")
    setChassisLookupWarning("")
    setIsLookingUpChassis(false)
  }

  // ── Add Item to Wizard Subfile List (Step 2 -> Step 3) ──
  const handleAddLineToWizard = () => {
    if (!lineChassisNo.trim()) {
      alert("กรุณาระบุเลขคัสซี/ตัวถัง (Chassis No)")
      return
    }
    const cost = Number(lineUnitCost) || 0
    const net = Math.round((cost / 1.07) * 100) / 100
    const vat = Math.round((cost - net) * 100) / 100

    const newLine: ItemLineForm = {
      chassis_no: lineChassisNo.trim().toUpperCase(),
      engine_no: lineEngineNo.trim().toUpperCase(),
      item_code: lineItemCode.trim().toUpperCase(),
      item_name: lineItemName.trim(),
      color_code: lineColorCode.trim(),
      color_name: lineColorName.trim(),
      warehouse: lineWarehouse || wizWarehouse || "GD1",
      qty: 1,
      unit_cost: cost,
      total_amount: net,
      vat_percent: 7,
      vat_amount: vat,
      ref_delivery_no: lineRefDelivery.trim() || wizDeliveryNote.trim(),
      ref_doc_no: lineRefDoc.trim() || wizRefInvoice.trim(),
      remarks_1: lineRemarks1.trim() || wizHeaderRemarks1.trim(),
      remarks_2: lineRemarks2.trim() || wizHeaderRemarks2.trim(),
      description: lineDescription.trim() || wizDescription.trim(),
    }

    setWizardItems((prev) => [...prev, newLine])
    resetLineForm()
    setWizardStep(3)
  }

  const handleRemoveLineFromWizard = (index: number) => {
    setWizardItems((prev) => prev.filter((_, i) => i !== index))
  }

  // ── Open New Wizard (F1) ──
  const handleOpenNewWizard = () => {
    setWizardStep(1)
    setWizardItems([])
    setWizDocDate(getTodayDateFormatted())
    setWizReceiptDate(getTodayDateFormatted())
    setWizVendorCode("30001")
    setWizWarehouse("GD1")
    setWizDeliveryNote("")
    setWizRefInvoice("")
    setWizHeaderRemarks1("")
    setWizHeaderRemarks2("")
    setWizDescription("รับรถจากขนส่งลงคลัง GD1")
    resetLineForm()
    setIsWizardOpen(true)
  }

  // ── Save Carrier Receipt Voucher (F1 in Step 4) ──
  const handleSaveReceiptVoucher = async () => {
    if (wizardItems.length === 0) {
      alert("กรุณาระบุรายการรถยนต์อย่างน้อย 1 คัน")
      return
    }

    setSaving(true)
    try {
      const payload = {
        company_code: wizCompany,
        branch_code: wizBranch,
        doc_code: wizDocCode,
        doc_date: wizDocDate,
        receipt_date: wizReceiptDate,
        vendor_code: wizVendorCode,
        warehouse: wizWarehouse,
        ref_delivery_no: wizDeliveryNote,
        ref_doc_no: wizRefInvoice,
        remarks_1: wizHeaderRemarks1,
        remarks_2: wizHeaderRemarks2,
        description: wizDescription,
        items: wizardItems,
      }

      const res = await fetch("/api/v1/inv/icm270", {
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
      await fetchData()

      // Prompt to print immediately
      if (confirm(`บันทึกรับรถจากขนส่งเลขที่ ${result.doc_code}-${result.doc_no} เรียบร้อยแล้ว!\n\nต้องการดูตัวอย่างและพิมพ์ใบตรวจรับรถยนต์ทันทีหรือไม่?`)) {
        handleOpenPrintPreview({
          doc_code: result.doc_code,
          doc_no: result.doc_no,
        } as CarrierReceiptItem)
      }
    } catch (err: any) {
      alert(`⚠️ ${err.message || "เกิดข้อผิดพลาดในการบันทึก"}`)
    } finally {
      setSaving(false)
    }
  }

  // ── Open Print Preview Modal (Double-Click Row Standard) ──
  const handleOpenPrintPreview = async (item: CarrierReceiptItem) => {
    setLoadingPrint(true)
    setIsPrintOpen(true)
    try {
      const res = await fetch(`/api/v1/inv/icm270/${item.doc_code}/${item.doc_no}`)
      if (!res.ok) throw new Error("Failed to load voucher detail")
      const data: VoucherDetailData = await res.json()
      setPrintData(data)
    } catch (err) {
      console.error(err)
      alert("ไม่สามารถดึงข้อมูลสำหรับพิมพ์เอกสารได้")
      setIsPrintOpen(false)
    } finally {
      setLoadingPrint(false)
    }
  }

  // ── Isolated Iframe A4 Print ──
  const handlePrintVoucher = () => {
    const elem = document.getElementById("printable-carrier-voucher")
    if (!elem) return

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "none"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>ใบตรวจรับรถยนต์จากขนส่ง ${printData?.doc_code}-${printData?.doc_no}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm 15mm; }
            * { box-sizing: border-box; }
            body { font-family: "Sarabun", "Inter", -apple-system, sans-serif; font-size: 12px; color: #000; margin: 0; padding: 0; background: #fff; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            th, td { border: 1px solid #333; padding: 5px 6px; font-size: 11px; }
            th { background-color: #f1f5f9 !important; font-weight: bold; text-align: center; }
            .bg-slate-50 { background-color: #f8fafc !important; }
            .bg-blue-50 { background-color: #eff6ff !important; }
            .text-blue-700 { color: #1d4ed8 !important; }
            .text-right { text-align: right !important; }
            .text-center { text-align: center !important; }
            .text-left { text-align: left !important; }
            .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important; }
            .font-bold { font-weight: 700 !important; }
            .text-sm { font-size: 13px !important; }
            .text-xs { font-size: 11px !important; }
            .signature-table { width: 100% !important; border: none !important; border-collapse: collapse !important; margin-top: 36px !important; }
            .signature-table td { border: none !important; width: 25% !important; text-align: center !important; vertical-align: top !important; padding: 0 8px !important; }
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

  // ── Keyboard Shortcuts (F1, F3, F5, F6, F8, Enter, ArrowUp, ArrowDown) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isWizardOpen || isChassisModalOpen || isVendorModalOpen || isPrintOpen) {
        if (e.key === "Escape") {
          setIsWizardOpen(false)
          setIsChassisModalOpen(false)
          setIsVendorModalOpen(false)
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
  }, [isWizardOpen, isChassisModalOpen, isVendorModalOpen, isPrintOpen, currentPageItems, selectedRowIndex, page, router, fetchData])

  // ── Export Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICM270C",
      reportTitle: "ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท (Carrier Inward Delivery to Warehouse)",
      params: {
        doc_code: docCodeFilter,
        vendor: vendorFilter,
        warehouse: whsFilter,
      },
      headers: [
        "ลำดับ",
        "วันที่รับ",
        "เลขที่ใบรับรถ",
        "เลขคัสซี/ตัวถัง",
        "เลขเครื่องยนต์",
        "รหัสสินค้า",
        "รุ่นสินค้า",
        "สี",
        "ผู้จำหน่าย/ขนส่ง",
        "คลังปลายทาง",
        "จำนวน",
        "ราคาทุนรวมภาษี",
        "มูลค่าสุทธิ (ex-VAT)",
        "ภาษี 7%",
        "ใบส่งของ/กำกับ",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.receipt_date_formatted || r.doc_date_formatted,
        `${r.doc_code}-${r.doc_no}`,
        r.chassis_no || r.frame_no,
        r.engine_no || "-",
        r.item_code,
        r.item_name || "-",
        r.color_name || r.color_code || "-",
        r.vendor_name || r.vendor_code,
        r.warehouse_name || r.warehouse,
        r.received_qty,
        r.unit_cost,
        r.total_amount,
        r.vat_amount,
        r.ref_delivery_no || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนรับ": `${totalQty} คัน`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  const selectedVendorName = useMemo(() => {
    const v = vendors.find((x) => x.code === wizVendorCode)
    return v ? `${v.code} — ${v.name}` : wizVendorCode
  }, [vendors, wizVendorCode])

  const selectedWarehouseName = useMemo(() => {
    const w = warehouses.find((x) => x.code === wizWarehouse)
    return w ? `${w.code} — ${w.name}` : wizWarehouse
  }, [warehouses, wizWarehouse])

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* ── Top Header Bar ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICM270C
            </span>
            <span className="text-sm font-bold text-slate-800">
              ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท (Carrier Receipts to Warehouse)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              CARRIER DELIVERY (611)
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleOpenNewWizard}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
              title="สร้างใบรับรถจากขนส่งใหม่ (F1)"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              + รับรถจากขนส่ง (F1)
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

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200 hover:text-emerald-700"
              title="ส่งออก Excel (F6)"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              Excel (F6)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const base = (page - 1) * PAGE_SIZE
                const localIdx = selectedRowIndex !== null ? selectedRowIndex - base : 0
                const sel = currentPageItems[localIdx] || currentPageItems[0]
                if (sel) handleOpenPrintPreview(sel)
              }}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200 hover:text-blue-700"
              title="พิมพ์ใบรับรถที่เลือก (Enter / F8)"
            >
              <Printer className="h-3.5 w-3.5 mr-1 text-blue-600" />
              พิมพ์ (Enter)
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/inventory")}
              className="h-7 px-2 text-xs text-slate-500 hover:text-red-600"
              title="กลับเมนูสินค้าคงคลัง (F3)"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {/* ── Balanced Filter Bar (Rule 20) ── */}
      <div className="p-2.5 mx-3 mt-3 bg-white border border-slate-200 rounded-lg shadow-xs space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          {/* Search Input */}
          <div className="md:col-span-4 relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="ค้นหาคัสซี, สินค้า, ผู้จำหน่าย, ใบส่งของ..."
              className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
            />
          </div>

          {/* Doc Code Filter */}
          <div className="md:col-span-2">
            <select
              value={docCodeFilter}
              onChange={(e) => { setDocCodeFilter(e.target.value); setPage(1); }}
              className="w-full h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 font-medium"
            >
              <option value="611">611 — รับรถจากขนส่ง</option>
              <option value="ALL">ทุกประเภทเอกสาร</option>
            </select>
          </div>

          {/* Vendor Filter */}
          <div className="md:col-span-3">
            <select
              value={vendorFilter}
              onChange={(e) => { setVendorFilter(e.target.value); setPage(1); }}
              className="w-full h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700"
            >
              <option value="ALL">-- ทุกผู้จำหน่าย / ขนส่ง --</option>
              {vendors.map((v) => (
                <option key={v.code} value={v.code}>
                  {v.code} — {v.name}
                </option>
              ))}
            </select>
          </div>

          {/* Warehouse Filter */}
          <div className="md:col-span-3">
            <select
              value={whsFilter}
              onChange={(e) => { setWhsFilter(e.target.value); setPage(1); }}
              className="w-full h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700"
            >
              <option value="ALL">-- ทุกคลังรับเข้า --</option>
              {warehouses.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date Filter & Counters Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              ช่วงวันที่รับ:
            </span>
            <div className="w-28">
              <AS400DatePicker
                value={filterDateFrom}
                onChange={(val) => { setFilterDateFrom(val); setPage(1); }}
                placeholder="วว/ดด/ปป"
              />
            </div>
            <span className="text-slate-400">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={filterDateTo}
                onChange={(val) => { setFilterDateTo(val); setPage(1); }}
                placeholder="วว/ดด/ปป"
              />
            </div>
            {(filterDateFrom || filterDateTo || vendorFilter !== "ALL" || whsFilter !== "ALL" || searchQuery) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery("")
                  setVendorFilter("ALL")
                  setWhsFilter("ALL")
                  setFilterDateFrom("")
                  setFilterDateTo("")
                  setPage(1)
                }}
                className="h-6 px-2 text-[11px] text-slate-500 hover:text-red-600"
              >
                ล้างตัวกรอง
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-slate-600">
              พบข้อมูล: <strong className="text-blue-700 font-mono">{filteredItems.length}</strong> รายการ
            </span>
            <span className="text-slate-600">
              รวมจำนวนรับ: <strong className="text-emerald-700 font-mono">{totalQty}</strong> คัน
            </span>
            <span className="text-slate-600">
              มูลค่ารวม: <strong className="text-slate-900 font-mono">{formatCurrency(totalAmount)}</strong> บาท
            </span>
          </div>
        </div>
      </div>

      {/* ── Main Data Table ── */}
      <div className="flex-1 p-3">
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50 border-b border-slate-200">
              <TableRow className="text-xs">
                <TableHead className="w-10 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">วันที่รับ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">เลขที่ใบรับ</TableHead>
                <TableHead className="w-40 font-bold text-slate-700">เลขคัสซี / ตัวถัง</TableHead>
                <TableHead className="w-24 font-bold text-slate-700">เลขเครื่อง</TableHead>
                <TableHead className="w-20 font-bold text-slate-700">รหัสสินค้า</TableHead>
                <TableHead className="font-bold text-slate-700">รายละเอียดสินค้า / รุ่น</TableHead>
                <TableHead className="w-28 font-bold text-slate-700">สีรถ</TableHead>
                <TableHead className="w-36 font-bold text-slate-700">ผู้จำหน่าย / ขนส่ง</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">ลงคลัง</TableHead>
                <TableHead className="w-14 text-center font-bold text-slate-700">จำนวน</TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700">ราคาทุนรวม</TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700">มูลค่าสุทธิ</TableHead>
                <TableHead className="w-24 font-bold text-slate-700">ใบส่งของ/กำกับ</TableHead>
                <TableHead className="w-14 text-center font-bold text-slate-700">พิมพ์</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูลรับรถจากขนส่ง...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-32 text-center text-slate-400">
                    <AlertCircle className="h-6 w-6 mx-auto mb-2 text-slate-300" />
                    ไม่พบข้อมูลการรับรถจากขนส่งตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={`${r.doc_code}-${r.doc_no}-${r.seq_no || idx}`}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenPrintPreview(r)}
                      title="ดับเบิลคลิกเพื่อดูตัวอย่างและพิมพ์ใบตรวจรับรถยนต์ (Print Preview)"
                      className={cn(
                        "text-xs cursor-pointer transition-colors hover:bg-blue-50/60",
                        isSelected && "bg-blue-50/80 font-medium"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-400">
                        {globalIdx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {r.receipt_date_formatted || r.doc_date_formatted}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700">
                        {r.doc_code}-{r.doc_no}
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-slate-900">
                        {r.chassis_no || r.frame_no}
                      </TableCell>
                      <TableCell className="font-mono text-slate-600">
                        {r.engine_no || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-slate-700 font-semibold">
                        {r.item_code}
                      </TableCell>
                      <TableCell className="text-slate-800">
                        {r.item_name || "-"}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {r.color_name || r.color_code || "-"}
                      </TableCell>
                      <TableCell className="text-slate-700 truncate max-w-[140px]" title={r.vendor_name || r.vendor_code}>
                        {r.vendor_name || r.vendor_code}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-700">
                        {r.warehouse}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700">
                        {r.received_qty}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-800">
                        {formatCurrency(r.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-blue-700">
                        {formatCurrency(r.total_amount)}
                      </TableCell>
                      <TableCell className="font-mono text-slate-600">
                        {r.ref_delivery_no || "-"}
                      </TableCell>
                      <TableCell className="text-center p-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenPrintPreview(r)
                          }}
                          className="h-6 w-6 text-blue-600 hover:text-blue-800 hover:bg-blue-100"
                          title="ดูตัวอย่าง / พิมพ์เอกสาร"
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

          {/* Pagination Bar */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div>
              หน้าที่ <strong className="text-slate-900 font-mono">{page}</strong> จากทั้งสิ้น{" "}
              <strong className="text-slate-900 font-mono">{totalPages}</strong> หน้า (แสดงหน้าละ {PAGE_SIZE} แถว)
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
                className="h-7 px-2 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                ก่อนหน้า
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={page >= totalPages}
                className="h-7 px-2 text-xs"
              >
                ถัดไป
                <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Multi-Step Wizard Modal (Rule 13, 27 & 31) ── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-white shadow-2xl border border-slate-300">
          <DialogHeader className="p-4 bg-slate-900 text-white flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Truck className="h-5 w-5 text-blue-400" />
                รับรถยนต์จากขนส่ง ลงโกดังบริษัท (ICM270C — Wizard)
              </DialogTitle>
              <p className="text-xs text-slate-400 mt-0.5">
                ขั้นตอนการบันทึกตรวจรับรถยนต์ใหม่จากเทรลเลอร์/ผู้จำหน่าย เข้าคลังสินค้า
              </p>
            </div>
            <Badge className="bg-blue-600 text-white font-mono text-xs">
              ขั้นตอน {wizardStep} / 4
            </Badge>
          </DialogHeader>

          {/* Stepper Progress Bar */}
          <div className="grid grid-cols-4 bg-slate-100 border-b border-slate-200 text-xs">
            <button
              onClick={() => setWizardStep(1)}
              className={cn(
                "p-2.5 text-center font-medium transition-colors border-r border-slate-200",
                wizardStep === 1 ? "bg-white text-blue-700 font-bold border-b-2 border-b-blue-600" : "text-slate-500 hover:bg-slate-200/50"
              )}
            >
              1. หัวเอกสารรับรถ
            </button>
            <button
              onClick={() => setWizardStep(2)}
              className={cn(
                "p-2.5 text-center font-medium transition-colors border-r border-slate-200",
                wizardStep === 2 ? "bg-white text-blue-700 font-bold border-b-2 border-b-blue-600" : "text-slate-500 hover:bg-slate-200/50"
              )}
            >
              2. บันทึกคัสซี / รถ
            </button>
            <button
              onClick={() => setWizardStep(3)}
              className={cn(
                "p-2.5 text-center font-medium transition-colors border-r border-slate-200",
                wizardStep === 3 ? "bg-white text-blue-700 font-bold border-b-2 border-b-blue-600" : "text-slate-500 hover:bg-slate-200/50"
              )}
            >
              3. รายการในใบรับ ({wizardItems.length})
            </button>
            <button
              onClick={() => setWizardStep(4)}
              className={cn(
                "p-2.5 text-center font-medium transition-colors",
                wizardStep === 4 ? "bg-white text-blue-700 font-bold border-b-2 border-b-blue-600" : "text-slate-500 hover:bg-slate-200/50"
              )}
            >
              4. ยืนยันการบันทึก
            </button>
          </div>

          <div className="p-6 max-h-[70vh] overflow-y-auto space-y-4">
            {/* ── STEP 1: Header Info (SCRN00 / SCRN01) ── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-md text-xs text-blue-800 flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    ระบุข้อมูลการขนส่ง วันที่ตรวจรับ ผู้จำหน่าย และปลายทางคลังสินค้าที่จัดเก็บรถยนต์
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Company Display (Locked Red Read-only) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      บริษัท
                    </label>
                    <Input
                      disabled
                      value={`${wizCompany} — ${wizCompanyName}`}
                      className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Branch Display (Locked Red Read-only) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      สาขา
                    </label>
                    <Input
                      disabled
                      value={`${wizBranch} — ${wizBranchName}`}
                      className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Doc Code */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ประเภทเอกสาร
                    </label>
                    <Input
                      disabled
                      value="611 — รับรถยนต์จากขนส่ง ลงโกดังบริษัท"
                      className="h-8 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Warehouse */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      คลังสินค้าปลายทาง (ลงโกดัง)
                    </label>
                    <select
                      value={wizWarehouse}
                      onChange={(e) => {
                        setWizWarehouse(e.target.value)
                        setLineWarehouse(e.target.value)
                      }}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {warehouses.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Doc Date */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      วันที่เอกสาร
                    </label>
                    <AS400DatePicker
                      value={wizDocDate}
                      onChange={setWizDocDate}
                      placeholder="วว/ดด/ปป"
                    />
                  </div>

                  {/* Receipt Date */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      วันที่ตรวจรับรถจริง (R.V. Date)
                    </label>
                    <AS400DatePicker
                      value={wizReceiptDate}
                      onChange={setWizReceiptDate}
                      placeholder="วว/ดด/ปป"
                    />
                  </div>

                  {/* Vendor Code & Name */}
                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        ผู้จำหน่าย / บริษัทผู้ส่งมอบ (Vendor)
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsVendorModalOpen(true)}
                        className="h-5 px-1.5 text-[11px] text-blue-600 hover:text-blue-800"
                      >
                        <Search className="h-3 w-3 mr-1" />
                        ค้นหาผู้จำหน่าย (F4)
                      </Button>
                    </div>
                    <select
                      value={wizVendorCode}
                      onChange={(e) => setWizVendorCode(e.target.value)}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {vendors.map((v) => (
                        <option key={v.code} value={v.code}>
                          {v.code} — {v.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Delivery Note / Trailer Waybill */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      เลขที่ใบส่งของ / ใบตราส่งเทรลเลอร์ (Waybill)
                    </label>
                    <Input
                      maxLength={15}
                      value={wizDeliveryNote}
                      onChange={(e) => {
                        setWizDeliveryNote(e.target.value)
                        setLineRefDelivery(e.target.value)
                      }}
                      className="h-8 text-xs bg-white border-slate-300 font-mono"
                    />
                  </div>

                  {/* Ref Invoice / PO No */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      เลขที่ใบกำกับภาษี / ใบสั่งซื้อ (Ref PO / Inv)
                    </label>
                    <Input
                      maxLength={15}
                      value={wizRefInvoice}
                      onChange={(e) => {
                        setWizRefInvoice(e.target.value)
                        setLineRefDoc(e.target.value)
                      }}
                      className="h-8 text-xs bg-white border-slate-300 font-mono"
                    />
                  </div>

                  {/* Remarks 1 & 2 */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      บันทึกช่วยจำ 1
                    </label>
                    <Input
                      maxLength={30}
                      value={wizHeaderRemarks1}
                      onChange={(e) => setWizHeaderRemarks1(e.target.value)}
                      className="h-8 text-xs bg-white border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      บันทึกช่วยจำ 2
                    </label>
                    <Input
                      maxLength={30}
                      value={wizHeaderRemarks2}
                      onChange={(e) => setWizHeaderRemarks2(e.target.value)}
                      className="h-8 text-xs bg-white border-slate-300"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: Line Item Entry (SCRN02 / SFL03) ── */}
            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-800 flex items-start gap-2">
                  <Car className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    กรอกเลขคัสซีเพื่อตรวจสอบข้อมูลรถยนต์ หรือกด <strong>ค้นหาคัสซี (F4)</strong> เพื่อเลือกจากระบบ
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Chassis No (2-Way Lookup) */}
                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-800">
                        เลขคัสซี / ตัวถัง (Chassis / Frame No) *
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsChassisModalOpen(true)}
                        className="h-5 px-1.5 text-[11px] text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        <Search className="h-3 w-3 mr-1" />
                        ค้นหาคัสซีจากสต็อก (F4)
                      </Button>
                    </div>
                    <div className="relative">
                      <Input
                        maxLength={20}
                        value={lineChassisNo}
                        onChange={(e) => setLineChassisNo(e.target.value.toUpperCase())}
                        onBlur={handleChassisBlur}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleChassisBlur()
                          }
                        }}
                        placeholder=""
                        className="h-9 text-xs bg-white border-slate-300 font-mono font-bold tracking-wide pr-8"
                      />
                      {isLookingUpChassis && (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-600 absolute right-2.5 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                    {chassisLookupWarning && (
                      <p className="text-[11px] text-amber-700 mt-1 font-medium">
                        {chassisLookupWarning}
                      </p>
                    )}
                  </div>

                  {/* Engine No */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      เลขเครื่องยนต์ (Engine No)
                    </label>
                    <Input
                      maxLength={10}
                      value={lineEngineNo}
                      onChange={(e) => setLineEngineNo(e.target.value.toUpperCase())}
                      className="h-8 text-xs bg-white border-slate-300 font-mono"
                    />
                  </div>

                  {/* Warehouse */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      จัดเก็บเข้าคลัง
                    </label>
                    <select
                      value={lineWarehouse}
                      onChange={(e) => setLineWarehouse(e.target.value)}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md font-medium text-slate-800"
                    >
                      {warehouses.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Item Code (Locked Red) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      รหัสสินค้า / รุ่น (Product Code)
                    </label>
                    <Input
                      disabled={Boolean(lineItemCode && !chassisLookupWarning.includes("เป็นรถยนต์ใหม่"))}
                      value={lineItemCode}
                      onChange={(e) => setLineItemCode(e.target.value.toUpperCase())}
                      className={cn(
                        "h-8 text-xs font-bold font-mono",
                        lineItemCode ? "text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "bg-white border-slate-300"
                      )}
                    />
                  </div>

                  {/* Item Name (Locked Red) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      รายละเอียดรุ่นสินค้า
                    </label>
                    <Input
                      disabled={Boolean(lineItemName && !chassisLookupWarning.includes("เป็นรถยนต์ใหม่"))}
                      value={lineItemName}
                      onChange={(e) => setLineItemName(e.target.value)}
                      className={cn(
                        "h-8 text-xs font-bold",
                        lineItemName ? "text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "bg-white border-slate-300"
                      )}
                    />
                  </div>

                  {/* Color */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      รหัสสีและชื่อสี (Color)
                    </label>
                    <select
                      value={lineColorCode}
                      onChange={(e) => setLineColorCode(e.target.value)}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
                    >
                      <option value="">-- เลือกรหัสสี --</option>
                      {colors.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quantity (Locked 1 in Red) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      จำนวนรับ (คัน)
                    </label>
                    <Input
                      disabled
                      value={lineQty}
                      className="h-8 text-xs font-bold text-center text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Unit Cost Gross */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ราคาทุนรวมภาษี / ต่อคัน (บาท)
                    </label>
                    <AS400AmountInput
                      value={lineUnitCost}
                      onChange={setLineUnitCost}
                      className="h-8 text-xs bg-white border-slate-300 font-mono font-bold text-right"
                    />
                  </div>

                  {/* Net Ex-VAT & VAT Preview */}
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between text-xs font-mono">
                    <div>
                      <span className="text-slate-500">สุทธิ (ex-VAT): </span>
                      <strong className="text-blue-700 font-bold">
                        {formatCurrency(Math.round((lineUnitCost / 1.07) * 100) / 100)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">VAT 7%: </span>
                      <strong className="text-emerald-700 font-bold">
                        {formatCurrency(lineUnitCost - Math.round((lineUnitCost / 1.07) * 100) / 100)}
                      </strong>
                    </div>
                  </div>

                  {/* Line Ref Delivery No */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      เลขที่ใบส่งของสำหรับคันนี้
                    </label>
                    <Input
                      maxLength={15}
                      value={lineRefDelivery}
                      onChange={(e) => setLineRefDelivery(e.target.value)}
                      className="h-8 text-xs bg-white border-slate-300 font-mono"
                    />
                  </div>

                  {/* Line Ref PO */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      เลขที่ PO อ้างอิง
                    </label>
                    <Input
                      maxLength={15}
                      value={lineRefDoc}
                      onChange={(e) => setLineRefDoc(e.target.value)}
                      className="h-8 text-xs bg-white border-slate-300 font-mono"
                    />
                  </div>

                  {/* Inspection Remarks 1 & Quick Chips */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      บันทึกตรวจรับสภาพรถ 1
                    </label>
                    <Input
                      maxLength={30}
                      value={lineRemarks1}
                      onChange={(e) => setLineRemarks1(e.target.value)}
                      className="h-8 text-xs bg-white border-slate-300"
                    />
                    {/* Quick Chips Standard */}
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {COMMON_REMARKS_CHIPS.map((chip, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLineRemarks1(chip)}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 transition-colors border border-slate-200"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Inspection Remarks 2 */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      บันทึกตรวจรับสภาพรถ 2
                    </label>
                    <Input
                      maxLength={30}
                      value={lineRemarks2}
                      onChange={(e) => setLineRemarks2(e.target.value)}
                      className="h-8 text-xs bg-white border-slate-300"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    type="button"
                    onClick={handleAddLineToWizard}
                    className="h-8 px-4 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    + เพิ่มลงในใบรับรถ (Add Car to Voucher)
                  </Button>
                </div>
              </div>
            )}

            {/* ── STEP 3: Lines List in Voucher (SFL03 Subfile) ── */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-slate-800">
                    รายการรถยนต์ในใบตรวจรับ ({wizardItems.length} คัน)
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      resetLineForm()
                      setWizardStep(2)
                    }}
                    className="h-7 px-2.5 text-xs text-blue-700 border-blue-200 hover:bg-blue-50"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    + เพิ่มรถคันถัดไป
                  </Button>
                </div>

                {wizardItems.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 bg-slate-50 border border-dashed border-slate-300 rounded-lg">
                    <Car className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    ยังไม่มีรายการรถยนต์ในใบรับ กรุณากดปุ่ม <strong>"+ เพิ่มรถคันถัดไป"</strong> เพื่อบันทึกคัสซี
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow className="text-xs">
                          <TableHead className="w-10 text-center font-bold">#</TableHead>
                          <TableHead className="font-bold">เลขคัสซี / ตัวถัง</TableHead>
                          <TableHead className="font-bold">เลขเครื่องยนต์</TableHead>
                          <TableHead className="font-bold">รุ่นสินค้า</TableHead>
                          <TableHead className="font-bold">สี</TableHead>
                          <TableHead className="w-16 text-center font-bold">คลัง</TableHead>
                          <TableHead className="w-24 text-right font-bold">ราคาทุนรวม</TableHead>
                          <TableHead className="w-24 text-right font-bold">มูลค่าสุทธิ</TableHead>
                          <TableHead className="w-10 text-center font-bold"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {wizardItems.map((it, idx) => (
                          <TableRow key={idx} className="text-xs">
                            <TableCell className="text-center font-mono text-slate-400">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="font-mono font-bold text-slate-900">
                              {it.chassis_no}
                            </TableCell>
                            <TableCell className="font-mono text-slate-600">
                              {it.engine_no || "-"}
                            </TableCell>
                            <TableCell className="text-slate-800">
                              <span className="font-mono font-bold mr-1">{it.item_code}</span>
                              {it.item_name}
                            </TableCell>
                            <TableCell className="text-slate-700">
                              {it.color_name || it.color_code || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono font-bold">
                              {it.warehouse}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-slate-900">
                              {formatCurrency(it.unit_cost)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-blue-700">
                              {formatCurrency(it.total_amount)}
                            </TableCell>
                            <TableCell className="text-center p-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleRemoveLineFromWizard(idx)}
                                className="h-6 w-6 text-red-500 hover:text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {/* Subfile Summary Card */}
                {wizardItems.length > 0 && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between text-xs font-mono">
                    <div>
                      จำนวนรวม: <strong className="text-slate-900 font-bold">{wizardItems.length}</strong> คัน
                    </div>
                    <div>
                      มูลค่าสุทธิ (ex-VAT):{" "}
                      <strong className="text-blue-700 font-bold">
                        {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.total_amount, 0))}
                      </strong>{" "}
                      บาท
                    </div>
                    <div>
                      ภาษี 7%:{" "}
                      <strong className="text-emerald-700 font-bold">
                        {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.vat_amount, 0))}
                      </strong>{" "}
                      บาท
                    </div>
                    <div>
                      ยอดรวมทั้งสิ้น:{" "}
                      <strong className="text-slate-900 font-bold text-sm">
                        {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.unit_cost, 0))}
                      </strong>{" "}
                      บาท
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 4: Confirmation & Summary (SCRN03) ── */}
            {wizardStep === 4 && (
              <div className="space-y-4">
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    ตรวจสอบความถูกต้องของข้อมูลทั้งหมดก่อนกดบันทึก ระบบจะสร้างเลขที่ใบรับรถอัตโนมัติ (Doc No Running)
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <span className="text-slate-500">บริษัท: </span>
                      <strong className="text-slate-900">{wizCompany} — {wizCompanyName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">สาขา: </span>
                      <strong className="text-slate-900">{wizBranch} — {wizBranchName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">รหัสเอกสาร: </span>
                      <strong className="text-blue-700 font-mono">611 — รับรถยนต์จากขนส่ง</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่ตรวจรับ: </span>
                      <strong className="text-slate-900 font-mono">{wizReceiptDate}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">ผู้จำหน่าย/ขนส่ง: </span>
                      <strong className="text-slate-900">{selectedVendorName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">คลังปลายทาง: </span>
                      <strong className="text-slate-900">{selectedWarehouseName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">ใบส่งของ/ตราส่ง: </span>
                      <strong className="text-slate-900 font-mono">{wizDeliveryNote || "-"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">ใบกำกับ/PO: </span>
                      <strong className="text-slate-900 font-mono">{wizRefInvoice || "-"}</strong>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-slate-700 mb-1">
                      รายการรถยนต์ที่จะบันทึก ({wizardItems.length} คัน):
                    </div>
                    <div className="max-h-36 overflow-y-auto border border-slate-200 rounded bg-white p-2 space-y-1 font-mono text-[11px]">
                      {wizardItems.map((w, i) => (
                        <div key={i} className="flex justify-between items-center py-0.5 border-b border-slate-100 last:border-none">
                          <div>
                            <span className="text-slate-400 mr-2">{i + 1}.</span>
                            <span className="font-bold text-slate-900 mr-2">{w.chassis_no}</span>
                            {w.engine_no && <span className="text-blue-700 mr-2 font-semibold">[เครื่อง: {w.engine_no}]</span>}
                            <span className="text-slate-600 mr-2">[{w.item_code}]</span>
                            <span className="text-slate-500">{w.color_name}</span>
                          </div>
                          <div className="font-bold text-slate-800">
                            {formatCurrency(w.unit_cost)} บาท
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex justify-between items-center font-mono">
                    <span className="text-slate-600 font-bold">มูลค่ารวมทั้งสิ้น:</span>
                    <span className="text-base font-bold text-blue-700">
                      {formatCurrency(wizardItems.reduce((acc, cur) => acc + cur.unit_cost, 0))} บาท
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer / Navigation */}
          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
            <div>
              {wizardStep > 1 && (
                <Button
                  type="button"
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
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsWizardOpen(false)}
                className="h-8 px-3 text-xs text-slate-600"
              >
                ยกเลิก
              </Button>

              {wizardStep < 4 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (wizardStep === 1) setWizardStep(2)
                    else if (wizardStep === 2) {
                      if (lineChassisNo.trim()) handleAddLineToWizard()
                      else if (wizardItems.length > 0) setWizardStep(3)
                      else alert("กรุณาระบุเลขคัสซีรถยนต์")
                    } else if (wizardStep === 3) {
                      if (wizardItems.length === 0) alert("กรุณาระบุรายการรถยนต์อย่างน้อย 1 คัน")
                      else setWizardStep(4)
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
                  onClick={handleSaveReceiptVoucher}
                  className="h-8 px-5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      กำลังบันทึก...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                      ยืนยันและบันทึกใบรับรถ (F1)
                    </>
                  )}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── F4 Chassis Search Modal ── */}
      <Dialog open={isChassisModalOpen} onOpenChange={setIsChassisModalOpen}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="p-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-1.5">
              <Search className="h-4 w-4 text-blue-400" />
              ค้นหาเลขคัสซีรถยนต์ (Chassis Lookup — F4)
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={chassisSearchQuery}
                onChange={(e) => setChassisSearchQuery(e.target.value)}
                placeholder="พิมพ์เลขคัสซี, รหัสสินค้า, ชื่อรุ่น..."
                className="h-8 pl-8 text-xs bg-slate-50 border-slate-300"
              />
            </div>
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-md">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow className="text-xs">
                    <TableHead className="font-bold">เลขคัสซี / ตัวถัง</TableHead>
                    <TableHead className="font-bold">เลขเครื่องยนต์</TableHead>
                    <TableHead className="font-bold">รหัสสินค้า/รุ่น</TableHead>
                    <TableHead className="font-bold">สี</TableHead>
                    <TableHead className="text-right font-bold">ราคาทุน</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {chassisList
                    .filter((c) => {
                      if (!chassisSearchQuery.trim()) return true
                      const q = chassisSearchQuery.toLowerCase()
                      return (
                        c.frame_no.toLowerCase().includes(q) ||
                        (c.engine_no && c.engine_no.toLowerCase().includes(q)) ||
                        c.item_code.toLowerCase().includes(q) ||
                        c.item_name.toLowerCase().includes(q)
                      )
                    })
                    .slice(0, 50)
                    .map((opt, idx) => (
                      <TableRow
                        key={idx}
                        onClick={() => handleSelectChassis(opt)}
                        className="text-xs cursor-pointer hover:bg-blue-50 transition-colors"
                      >
                        <TableCell className="font-mono font-bold text-blue-700">
                          {opt.frame_no}
                        </TableCell>
                        <TableCell className="font-mono text-slate-600">
                          {opt.engine_no || "-"}
                        </TableCell>
                        <TableCell className="text-slate-800">
                          <span className="font-mono font-semibold mr-1">{opt.item_code}</span>
                          {opt.item_name}
                        </TableCell>
                        <TableCell className="text-slate-600">
                          {opt.color_name || opt.color_code || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-700">
                          {formatCurrency(opt.unit_cost)}
                        </TableCell>
                        <TableCell className="text-center p-1">
                          <Button size="sm" className="h-6 px-2 text-[10px] bg-blue-600 text-white">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 border-t border-slate-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChassisModalOpen(false)}
              className="h-7 px-3 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── F4 Vendor Search Modal ── */}
      <Dialog open={isVendorModalOpen} onOpenChange={setIsVendorModalOpen}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="p-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-blue-400" />
              ค้นหาผู้จำหน่าย / ขนส่ง (Vendor Lookup — F4)
            </DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={vendorSearchQuery}
                onChange={(e) => setVendorSearchQuery(e.target.value)}
                placeholder="พิมพ์รหัสหรือชื่อผู้จำหน่าย..."
                className="h-8 pl-8 text-xs bg-slate-50 border-slate-300"
              />
            </div>
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-md">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow className="text-xs">
                    <TableHead className="w-20 font-bold">รหัส</TableHead>
                    <TableHead className="font-bold">ชื่อผู้จำหน่าย / บริษัท</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendors
                    .filter((v) => {
                      if (!vendorSearchQuery.trim()) return true
                      const q = vendorSearchQuery.toLowerCase()
                      return v.code.toLowerCase().includes(q) || v.name.toLowerCase().includes(q)
                    })
                    .map((v, idx) => (
                      <TableRow
                        key={idx}
                        onClick={() => {
                          setWizVendorCode(v.code)
                          setIsVendorModalOpen(false)
                        }}
                        className="text-xs cursor-pointer hover:bg-blue-50 transition-colors"
                      >
                        <TableCell className="font-mono font-bold text-blue-700">
                          {v.code}
                        </TableCell>
                        <TableCell className="text-slate-800 font-medium">
                          {v.name}
                        </TableCell>
                        <TableCell className="text-center p-1">
                          <Button size="sm" className="h-6 px-2 text-[10px] bg-blue-600 text-white">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 border-t border-slate-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsVendorModalOpen(false)}
              className="h-7 px-3 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Voucher Print Preview Modal & Isolated Iframe Print ── */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="p-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-400" />
              พิมพ์ใบตรวจรับรถยนต์จากขนส่ง (Carrier Inward Receipt Voucher)
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handlePrintVoucher}
                className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                <Printer className="h-3.5 w-3.5 mr-1" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </DialogHeader>

          <div className="p-6 max-h-[75vh] overflow-y-auto bg-slate-100/60">
            {loadingPrint || !printData ? (
              <div className="p-12 text-center text-slate-400 bg-white border border-slate-200 rounded-lg">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                กำลังจัดเตรียมแบบฟอร์มพิมพ์ใบตรวจรับ...
              </div>
            ) : (
              <div
                id="printable-carrier-voucher"
                className="p-8 bg-white border border-slate-300 rounded shadow-md text-slate-900 max-w-3xl mx-auto"
              >
                {/* Header Section */}
                <div className="border-b-2 border-slate-900 pb-3 mb-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h1 className="text-lg font-bold text-slate-900 leading-tight">
                        {printData.company_name}
                      </h1>
                      <div className="text-xs text-slate-600 mt-0.5">
                        สาขา: {printData.branch_name} ({printData.branch_code}) | สำนักงานใหญ่
                      </div>
                      <div className="text-sm font-bold text-blue-800 mt-2 tracking-wide">
                        ใบตรวจรับรถยนต์จากขนส่ง ลงโกดังบริษัท
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        (CARRIER INWARD RECEIPT VOUCHER — {printData.doc_code})
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-sm font-bold text-slate-900">
                        เลขที่: <span className="text-blue-700">{printData.doc_code}-{printData.doc_no}</span>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 font-mono">
                        วันที่เอกสาร: {printData.doc_date_formatted}
                      </div>
                      <div className="text-xs text-slate-600 font-mono">
                        วันที่รับรถ: {printData.receipt_date_formatted}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs mb-4 pb-3 border-b border-slate-200">
                  <div>
                    <span className="text-slate-500">ผู้จำหน่าย / ขนส่ง: </span>
                    <strong className="text-slate-900">{printData.vendor_code} — {printData.vendor_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">คลังรับเข้า: </span>
                    <strong className="text-slate-900">{printData.warehouse} — {printData.warehouse_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เลขที่ใบตราส่ง/ส่งของ: </span>
                    <strong className="font-mono text-slate-900">{printData.ref_delivery_no || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เลขที่ใบกำกับ/PO: </span>
                    <strong className="font-mono text-slate-900">{printData.ref_doc_no || "-"}</strong>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-y border-slate-300">
                      <th className="py-1.5 px-2 text-center w-8">#</th>
                      <th className="py-1.5 px-2 text-left">เลขคัสซี / ตัวถัง</th>
                      <th className="py-1.5 px-2 text-left">เลขเครื่องยนต์</th>
                      <th className="py-1.5 px-2 text-left">รุ่นสินค้า / รายละเอียด</th>
                      <th className="py-1.5 px-2 text-left">สี</th>
                      <th className="py-1.5 px-2 text-center w-12">จำนวน</th>
                      <th className="py-1.5 px-2 text-right w-24">ราคาทุนรวม</th>
                      <th className="py-1.5 px-2 text-right w-24">มูลค่าสุทธิ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printData.items.map((it, idx) => (
                      <tr key={idx} className="border-b border-slate-200">
                        <td className="py-1.5 px-2 text-center font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-mono font-bold text-slate-900">{it.chassis_no}</td>
                        <td className="py-1.5 px-2 font-mono text-slate-600">{it.engine_no || "-"}</td>
                        <td className="py-1.5 px-2 text-slate-800">
                          <span className="font-mono font-semibold mr-1">{it.item_code}</span>
                          {it.item_name}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700">{it.color_name || it.color_code || "-"}</td>
                        <td className="py-1.5 px-2 text-center font-mono font-bold text-emerald-700">{it.received_qty}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold">{formatCurrency(it.unit_cost)}</td>
                        <td className="py-1.5 px-2 text-right font-mono text-blue-700">{formatCurrency(it.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Amount Totals */}
                <div className="mt-3 pt-2 border-t border-slate-300 flex justify-between items-start text-xs font-mono">
                  <div className="text-slate-500">
                    รวมทั้งสิ้น {printData.total_qty} คัน
                  </div>
                  <div className="space-y-1 text-right">
                    <div>
                      <span className="text-slate-500">มูลค่าสุทธิก่อนภาษี (ex-VAT): </span>
                      <strong className="text-slate-900">{formatCurrency(printData.total_net_amount)} บาท</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (VAT 7%): </span>
                      <strong className="text-emerald-700">{formatCurrency(printData.total_vat_amount)} บาท</strong>
                    </div>
                    <div className="text-sm font-bold pt-1 border-t border-slate-200">
                      <span className="text-slate-700">ยอดเงินรวมทั้งสิ้น: </span>
                      <span className="text-blue-800 font-bold">{formatCurrency(printData.grand_total_amount)} บาท</span>
                    </div>
                  </div>
                </div>

                {/* 4-Column Horizontal Signatures (AS/400 Enterprise Standard) */}
                <div className="mt-10 pt-4 border-t border-slate-200">
                  <table className="signature-table w-full">
                    <tbody>
                      <tr>
                        <td className="w-1/4 text-center">
                          <div className="text-xs font-semibold text-slate-700 mb-6">
                            พนักงานขับรถขนส่ง<br />(ผู้ส่งมอบ)
                          </div>
                          <div className="border-b border-slate-400 mx-2 mb-1"></div>
                          <div className="text-[11px] text-slate-500">(..................................................)</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">วันที่: ......./......./.......</div>
                        </td>
                        <td className="w-1/4 text-center">
                          <div className="text-xs font-semibold text-slate-700 mb-6">
                            เจ้าหน้าที่ตรวจสภาพรถ<br />(PDI ตรวจรับ)
                          </div>
                          <div className="border-b border-slate-400 mx-2 mb-1"></div>
                          <div className="text-[11px] text-slate-500">(..................................................)</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">วันที่: ......./......./.......</div>
                        </td>
                        <td className="w-1/4 text-center">
                          <div className="text-xs font-semibold text-slate-700 mb-6">
                            เจ้าหน้าที่คลังสินค้า<br />(ผู้รับมอบรถ)
                          </div>
                          <div className="border-b border-slate-400 mx-2 mb-1"></div>
                          <div className="text-[11px] text-slate-500">(..................................................)</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">วันที่: ......./......./.......</div>
                        </td>
                        <td className="w-1/4 text-center">
                          <div className="text-xs font-semibold text-slate-700 mb-6">
                            ผู้จัดการฝ่ายตรวจรับ<br />(ผู้อนุมัติ)
                          </div>
                          <div className="border-b border-slate-400 mx-2 mb-1"></div>
                          <div className="text-[11px] text-slate-500">(..................................................)</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">วันที่: ......./......./.......</div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-2.5 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
            <div className="text-xs text-slate-500">
              กดปุ่ม "สั่งพิมพ์" เพื่อพิมพ์เอกสารลงกระดาษ A4
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintOpen(false)}
                className="h-7 px-3 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={handlePrintVoucher}
                className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                <Printer className="h-3.5 w-3.5 mr-1" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
