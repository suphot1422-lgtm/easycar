"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, FileSpreadsheet,
  ChevronLeft, ChevronRight, Plus, Calendar,
  Building2, Warehouse, Car, CheckCircle2,
  AlertCircle, ExternalLink, ArrowRight, Eye, Trash2, Truck,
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
  "ตรวจรับรถยนต์สภาพเรียบร้อย อุปกรณ์ครบ",
  "รับโอนจากสาขาเพื่อรอส่งมอบลูกค้า",
  "รับโอนสต็อกรถยนต์จัดแสดงโชว์รูม",
  "รับโอนเปลี่ยนคลังจัดเก็บภายใน",
  "สมุดรับประกันและเครื่องมือ ครบชุด",
]

interface BranchTransferInItem {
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
  ref_doc_no: string | null
  ref_doc_date: number | null
  ref_doc_date_formatted: string | null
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

export default function ICM260CPage() {
  const router = useRouter()

  // ── States: Data & List ──
  const [items, setItems] = useState<BranchTransferInItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [page, setPage] = useState(1)

  // ── States: Filters ──
  const [searchQuery, setSearchQuery] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("ALL")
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

  // Wizard Header State (Step 1 - SCRN00 / SCRN01 / SCRN06)
  const [wizCompany, setWizCompany] = useState("99")
  const [wizBranch, setWizBranch] = useState("00")
  const [wizDocCode, setWizDocCode] = useState("220")
  const [wizPeriod, setWizPeriod] = useState(getCurrentPeriod())
  const [wizDocDate, setWizDocDate] = useState(getTodayDateFormatted())
  const [wizFromWhs, setWizFromWhs] = useState("W00")
  const [wizToWhs, setWizToWhs] = useState("GD1")
  const [wizDestBranch, setWizDestBranch] = useState("00")
  const [wizRefDocNo, setWizRefDocNo] = useState("")
  const [wizRefDocDate, setWizRefDocDate] = useState(getTodayDateFormatted())
  const [wizDescription, setWizDescription] = useState("รับโอนรถยนต์เข้าคลังสินค้า")
  const [wizRemarks1, setWizRemarks1] = useState("")
  const [wizRemarks2, setWizRemarks2] = useState("")

  // Wizard Line Items State (Step 2 & 3 - SCRN02 / SFL03)
  const [lineItems, setLineItems] = useState<ItemLineForm[]>([])
  const [currentLine, setCurrentLine] = useState<ItemLineForm>({
    frame_no: "",
    engine_no: "",
    item_code: "",
    item_name: "",
    color_code: "",
    color_name: "",
    from_whs: "W00",
    to_whs: "GD1",
    dest_branch: "00",
    qty: 1,
    unit_cost: 0,
    freight_amount: 0,
    description: "รับโอนรถยนต์เข้าคลังสินค้า",
    remarks_1: "",
    remarks_2: "",
  })
  const [driverLookupLoading, setDriverLookupLoading] = useState(false)

  // ── States: F4 Lookup Modals ──
  const [isChassisLookupOpen, setIsChassisLookupOpen] = useState(false)
  const [chassisSearchQuery, setChassisSearchQuery] = useState("")
  const [isWhsLookupOpen, setIsWhsLookupOpen] = useState(false)
  const [whsLookupTarget, setWhsLookupTarget] = useState<"from" | "to">("from")
  const [whsSearchQuery, setWhsSearchQuery] = useState("")
  const [isBranchLookupOpen, setIsBranchLookupOpen] = useState(false)
  const [branchSearchQuery, setBranchSearchQuery] = useState("")

  // ── States: Print Preview Voucher Modal ──
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printData, setPrintData] = useState<any>(null)
  const [printLoading, setPrintLoading] = useState(false)
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // ── Fetch Main Data ──
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icm260", window.location.origin)
      if (docCodeFilter && docCodeFilter !== "ALL") url.searchParams.set("doc_code", docCodeFilter)
      if (fromWhsFilter && fromWhsFilter !== "ALL") url.searchParams.set("from_whs", fromWhsFilter)
      if (toWhsFilter && toWhsFilter !== "ALL") url.searchParams.set("to_whs", toWhsFilter)
      if (filterDateFrom) url.searchParams.set("date_from", filterDateFrom)
      if (filterDateTo) url.searchParams.set("date_to", filterDateTo)
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim())

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
      if (data.items && data.items.length > 0) {
        setSelectedRowIndex(0)
      } else {
        setSelectedRowIndex(null)
      }
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [docCodeFilter, fromWhsFilter, toWhsFilter, filterDateFrom, filterDateTo, searchQuery])

  // ── Fetch Master Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const [whsRes, colRes, brnRes, chsRes] = await Promise.all([
        fetch("/api/v1/inv/warehouses"),
        fetch("/api/v1/inv/colors"),
        fetch("/api/v1/inv/branches"),
        fetch("/api/v1/inv/lookup/chassis?limit=100"),
      ])
      if (whsRes.ok) {
        const d = await whsRes.json()
        setWarehouses(d.items || [])
      }
      if (colRes.ok) {
        const d = await colRes.json()
        setColors(d.items || [])
      }
      if (brnRes.ok) {
        const d = await brnRes.json()
        setBranches(d.items || [])
      }
      if (chsRes.ok) {
        const d = await chsRes.json()
        setChassisList(d.items || [])
      }
    } catch (e) {
      console.error("Failed to load lookups:", e)
    }
  }, [])

  useEffect(() => {
    fetchLookups()
  }, [fetchLookups])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered & Paginated items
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

  // ── Open Print Preview for a Voucher ──
  const handleOpenPrintPreview = async (item: BranchTransferInItem) => {
    setPrintLoading(true)
    setPrintModalOpen(true)
    try {
      const res = await fetch(`/api/v1/inv/icm260/${item.doc_code}/${item.doc_no}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลใบโอนรับสินค้าได้")
      const d = await res.json()
      setPrintData(d)
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลเอกสาร")
      setPrintModalOpen(false)
    } finally {
      setPrintLoading(false)
    }
  }

  // ── Print via Isolated Hidden iframe ──
  const handlePrint = () => {
    const iframe = printIframeRef.current
    if (!iframe || !printData) return

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document
    if (!iframeDoc) return

    const vatAmount = roundVal(printData.grand_total_amount * 0.07)
    const exVatAmount = roundVal(printData.grand_total_amount - vatAmount)

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>พิมพ์ใบโอนรับสินค้า - ${printData.doc_code}/${printData.doc_no}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            font-family: 'Sarabun', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 10px;
            font-size: 13px;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 8px;
            margin-bottom: 12px;
          }
          .title-area {
            flex: 1;
          }
          .company-name {
            font-size: 18px;
            font-weight: bold;
            color: #0f172a;
          }
          .doc-title {
            font-size: 15px;
            font-weight: bold;
            color: #1e3a8a;
            margin-top: 3px;
          }
          .doc-sub {
            font-size: 11px;
            color: #475569;
          }
          .doc-meta {
            text-align: right;
            font-size: 13px;
          }
          .doc-no {
            font-size: 16px;
            font-weight: bold;
            color: #0f172a;
          }
          .meta-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 8px 12px;
            margin-bottom: 12px;
            font-size: 12.5px;
          }
          .meta-item strong {
            color: #334155;
            display: inline-block;
            min-width: 105px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 12px;
            font-size: 12px;
          }
          th {
            background-color: #f1f5f9;
            color: #1e293b;
            font-weight: bold;
            text-align: center;
            padding: 6px 4px;
            border: 1px solid #cbd5e1;
          }
          td {
            padding: 6px 4px;
            border: 1px solid #cbd5e1;
            vertical-align: middle;
          }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .text-left { text-align: left; }
          .font-mono { font-family: monospace; font-size: 11.5px; }
          .summary-table {
            width: 100%;
            margin-top: 8px;
            margin-bottom: 20px;
          }
          .summary-box {
            margin-left: auto;
            width: 320px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 4px;
            padding: 8px 12px;
          }
          .summary-row {
            display: flex;
            justify-content: space-between;
            padding: 2px 0;
            font-size: 12px;
          }
          .summary-row.grand {
            font-weight: bold;
            font-size: 13px;
            color: #1e3a8a;
            border-top: 1px dashed #94a3b8;
            margin-top: 4px;
            padding-top: 4px;
          }
          .signatures-container {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            margin-top: 30px;
            page-break-inside: avoid;
          }
          .signature-box {
            flex: 1;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 10px 6px;
            text-align: center;
            background: #ffffff;
          }
          .sig-role {
            font-size: 11px;
            font-weight: bold;
            color: #334155;
            min-height: 28px;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .sig-line {
            margin-top: 35px;
            border-bottom: 1px dotted #64748b;
            margin-bottom: 6px;
          }
          .sig-name {
            font-size: 11px;
            color: #64748b;
          }
          .sig-date {
            font-size: 10.5px;
            color: #94a3b8;
            margin-top: 4px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title-area">
            <div class="company-name">${printData.company_name}</div>
            <div style="font-size: 12px; color: #475569;">สาขา: ${printData.branch_name} (${printData.branch_code})</div>
            <div class="doc-title">${printData.doc_code_name || "ใบโอนรับสินค้าระหว่างสาขา / คลังสินค้า"}</div>
            <div class="doc-sub">(INTER-BRANCH TRANSFER INWARD VOUCHER — ${printData.doc_code})</div>
          </div>
          <div class="doc-meta">
            <div>เลขที่เอกสาร: <span class="doc-no">${printData.doc_code}-${printData.doc_no}</span></div>
            <div style="margin-top: 3px;">วันที่เอกสาร: <strong>${printData.doc_date_formatted || "-"}</strong></div>
            ${printData.ref_doc_no ? `<div style="margin-top: 3px; font-size: 12px; color: #4338ca;">อ้างอิงใบโอนออก: <strong>${printData.ref_doc_no}</strong></div>` : ""}
          </div>
        </div>

        <div class="meta-grid">
          <div class="meta-item"><strong>โอนจากคลัง (From):</strong> ${printData.from_whs_name || printData.from_whs}</div>
          <div class="meta-item"><strong>รับเข้าคลัง (To):</strong> ${printData.to_whs_name || printData.to_whs}</div>
          <div class="meta-item"><strong>สาขาปลายทาง:</strong> ${printData.dest_branch || printData.branch_code}</div>
          <div class="meta-item"><strong>คำอธิบายรายการ:</strong> ${printData.description || "-"}</div>
          ${printData.remarks_1 ? `<div class="meta-item" style="grid-column: span 2;"><strong>บันทึกเพิ่มเติม 1:</strong> ${printData.remarks_1}</div>` : ""}
          ${printData.remarks_2 ? `<div class="meta-item" style="grid-column: span 2;"><strong>บันทึกเพิ่มเติม 2:</strong> ${printData.remarks_2}</div>` : ""}
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 30px;">#</th>
              <th style="width: 150px;">เลขคัสซี / ตัวถัง</th>
              <th style="width: 90px;">เลขเครื่องยนต์</th>
              <th>รุ่นสินค้า / รายละเอียด</th>
              <th style="width: 100px;">สี</th>
              <th style="width: 45px;">จำนวน</th>
              <th style="width: 85px;">ต้นทุน/คัน</th>
              <th style="width: 95px;">มูลค่ารวม</th>
            </tr>
          </thead>
          <tbody>
            ${printData.items.map((it: any, idx: number) => `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td class="font-mono text-left font-bold" style="font-weight: 600;">${it.frame_no}</td>
                <td class="font-mono text-center">${it.engine_no || "-"}</td>
                <td class="text-left">
                  <strong>${it.item_code}</strong>
                  <div style="font-size: 11px; color: #475569;">${it.item_name || ""}</div>
                </td>
                <td class="text-center">${it.color_name ? `${it.color_name} (${it.color_code})` : it.color_code || "-"}</td>
                <td class="text-center font-bold">${it.qty}</td>
                <td class="text-right font-mono">${formatCurrency(it.unit_cost)}</td>
                <td class="text-right font-mono" style="font-weight: bold; color: #1e3a8a;">${formatCurrency(it.total_amount)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>

        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 25px;">
          <div style="font-size: 12px; color: #475569;">
            รวมรับสินค้าทั้งสิ้น: <strong>${printData.total_qty} คัน</strong>
            ${printData.total_freight_amount > 0 ? `<br>ค่าขนส่งรวม: <strong>${formatCurrency(printData.total_freight_amount)} บาท</strong>` : ""}
          </div>
          <div class="summary-box">
            <div class="summary-row">
              <span>มูลค่าสินค้าก่อนภาษี (ex-VAT):</span>
              <span class="font-mono">${formatCurrency(exVatAmount)}</span>
            </div>
            <div class="summary-row">
              <span>ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
              <span class="font-mono">${formatCurrency(vatAmount)}</span>
            </div>
            <div class="summary-row grand">
              <span>ยอดเงินรวมทั้งสิ้น:</span>
              <span class="font-mono">${formatCurrency(printData.grand_total_amount)} บาท</span>
            </div>
          </div>
        </div>

        <div class="signatures-container">
          ${printData.signatures.map((sig: any) => `
            <div class="signature-box">
              <div class="sig-role">${sig.role}</div>
              <div class="sig-line"></div>
              <div class="sig-name">${sig.name}</div>
              <div class="sig-date">วันที่: ${sig.date}</div>
            </div>
          `).join("")}
        </div>
      </body>
      </html>
    `

    iframeDoc.open()
    iframeDoc.write(htmlContent)
    iframeDoc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 250)
  }

  // ── Helper: 2-way Driver Chassis Lookup ──
  const lookupChassisDriver = async (frame: string) => {
    if (!frame.trim()) return
    setDriverLookupLoading(true)
    try {
      const res = await fetch(`/api/v1/inv/lookup/chassis?q=${encodeURIComponent(frame.trim())}&limit=1`)
      if (res.ok) {
        const d = await res.json()
        if (d.items && d.items.length > 0) {
          const match: ChassisOption = d.items[0]
          setCurrentLine((prev) => ({
            ...prev,
            frame_no: match.frame_no,
            engine_no: match.engine_no || prev.engine_no,
            item_code: match.item_code,
            item_name: match.item_name,
            color_code: match.color_code,
            color_name: match.color_name,
            unit_cost: match.unit_cost || prev.unit_cost,
          }))
        }
      }
    } catch (e) {
      console.error("Driver lookup failed", e)
    } finally {
      setDriverLookupLoading(false)
    }
  }

  // ── Add Item to Wizard List ──
  const handleAddLineItem = () => {
    if (!currentLine.frame_no.trim()) {
      alert("กรุณาระบุเลขคัสซี / ตัวถัง")
      return
    }
    if (!currentLine.item_code.trim()) {
      alert("กรุณาระบุรหัสสินค้า")
      return
    }

    // Check duplicate in same voucher
    if (lineItems.some((l) => l.frame_no.trim().toLowerCase() === currentLine.frame_no.trim().toLowerCase())) {
      alert("เลขคัสซีนี้ถูกเพิ่มในใบโอนรับสินค้านี้แล้ว")
      return
    }

    setLineItems((prev) => [...prev, { ...currentLine }])
    // Reset form for next car
    setCurrentLine({
      frame_no: "",
      engine_no: "",
      item_code: "",
      item_name: "",
      color_code: "",
      color_name: "",
      from_whs: wizFromWhs,
      to_whs: wizToWhs,
      dest_branch: wizDestBranch,
      qty: 1,
      unit_cost: 0,
      freight_amount: 0,
      description: wizDescription,
      remarks_1: "",
      remarks_2: "",
    })
  }

  const handleRemoveLineItem = (index: number) => {
    setLineItems((prev) => prev.filter((_, idx) => idx !== index))
  }

  // ── Submit Wizard ──
  const handleSaveVoucher = async () => {
    if (lineItems.length === 0) {
      alert("กรุณาเพิ่มรายการรถยนต์อย่างน้อย 1 คัน")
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
        ref_doc_no: wizRefDocNo,
        ref_doc_date: wizRefDocDate,
        description: wizDescription,
        remarks_1: wizRemarks1,
        remarks_2: wizRemarks2,
        items: lineItems.map((it) => ({
          frame_no: it.frame_no,
          engine_no: it.engine_no,
          item_code: it.item_code,
          item_name: it.item_name,
          color_code: it.color_code,
          color_name: it.color_name,
          from_whs: wizFromWhs,
          to_whs: wizToWhs,
          dest_branch: wizDestBranch,
          qty: it.qty,
          unit_cost: it.unit_cost,
          freight_amount: it.freight_amount,
          description: it.description || wizDescription,
          remarks_1: it.remarks_1,
          remarks_2: it.remarks_2,
        })),
      }

      const res = await fetch("/api/v1/inv/icm260", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "บันทึกเอกสารไม่สำเร็จ")
      }
      const data = await res.json()
      alert(`บันทึกใบโอนรับสินค้า ${data.doc_code}/${data.doc_no} เรียบร้อยแล้ว`)
      setIsWizardOpen(false)
      // Reset wizard
      setWizardStep(1)
      setLineItems([])
      fetchData()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Keyboard Shortcuts (F1, F3, F5, F6) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setIsWizardOpen(true)
        setWizardStep(1)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // ── Export Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICM260C",
      reportTitle: "ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (Inter-branch Transfer In)",
      params: {
        "รหัสเอกสาร": docCodeFilter,
        "จากคลัง": fromWhsFilter,
        "เข้าคลัง": toWhsFilter,
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "รหัสเอกสาร",
        "เลขที่เอกสาร",
        "วันที่เอกสาร",
        "เลขคัสซี / ตัวถัง",
        "เลขเครื่องยนต์",
        "รหัสสินค้า",
        "ชื่อรุ่นสินค้า",
        "สี",
        "จากคลัง",
        "เข้าคลัง",
        "จำนวน",
        "ต้นทุน/คัน",
        "มูลค่ารวม",
        "อ้างอิงใบโอนออก",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.status === "A" ? "ปกติ" : "ยกเลิก",
        r.doc_code,
        r.doc_no,
        r.doc_date_formatted,
        r.frame_no,
        r.engine_no,
        r.item_code,
        r.item_name || "-",
        r.color_name ? `${r.color_name} (${r.color_code})` : r.color_code || "-",
        r.from_whs_name || r.from_whs,
        r.to_whs_name || r.to_whs,
        r.qty,
        r.unit_cost,
        r.total_amount,
        r.ref_doc_no || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนโอนรับ": `${totalQty} คัน`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  // ── Calculation helpers ──
  const roundVal = (v: number) => Math.round(v * 100) / 100

  const wizardTotals = useMemo(() => {
    const q = lineItems.reduce((acc, c) => acc + (c.qty || 0), 0)
    const goods = lineItems.reduce((acc, c) => acc + ((c.qty || 1) * (c.unit_cost || 0)), 0)
    const freight = lineItems.reduce((acc, c) => acc + (c.freight_amount || 0), 0)
    return {
      qty: q,
      goodsCost: roundVal(goods),
      freight: roundVal(freight),
      grandTotal: roundVal(goods + freight),
    }
  }, [lineItems])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans">
      {/* Hidden iframe for isolated printing */}
      <iframe ref={printIframeRef} className="hidden" title="print_preview_frame" />

      {/* Header bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
                ICM260C
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                คลังสินค้า &gt; บันทึกรายการ &gt; โอนรับสินค้าระหว่างสาขา
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 flex items-center gap-2">
              <ArrowLeftRight className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (Inter-branch Transfer In)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              รับโอนรถยนต์เข้าคลังสินค้าปลายทาง (DCD 220, 221) — IBM AS/400 (ISZLIB/ICM260)
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              disabled={loading}
              className="h-9 gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
              <span className="hidden sm:inline">รีเฟรช</span> (F5)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-9 gap-1.5 border-slate-300 dark:border-slate-700 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">ส่งออก</span> Excel (F6)
            </Button>

            <Button
              size="sm"
              onClick={() => {
                setIsWizardOpen(true)
                setWizardStep(1)
              }}
              className="h-9 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              บันทึกใบโอนรับใหม่ (F1)
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/inventory")}
              className="h-9 gap-1.5 text-slate-600 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-4 w-4" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-6 space-y-4 max-w-[1600px] w-full mx-auto">
        {/* Filters and Search Bar */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 block">
                ค้นหา (เลขคัสซี, เลขเครื่อง, รหัสสินค้า, เลขที่ใบโอน)
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  className="pl-9 h-9 text-sm"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchData()}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 block">
                รหัสเอกสาร (Doc Code)
              </label>
              <select
                className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={docCodeFilter}
                onChange={(e) => setDocCodeFilter(e.target.value)}
              >
                <option value="ALL">ALL — ทุกประเภทเอกสาร</option>
                <option value="220">220 — รับสินค้าระหว่างคลัง</option>
                <option value="221">221 — โอนสินค้าระหว่างคลัง</option>
                <option value="222">222 — โอนสินค้าระหว่างสไตร์</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 block">
                จากคลัง (From WHS)
              </label>
              <select
                className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={fromWhsFilter}
                onChange={(e) => setFromWhsFilter(e.target.value)}
              >
                <option value="ALL">ทั้งหมด</option>
                {warehouses.map((w) => (
                  <option key={`from_${w.code}`} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 block">
                เข้าคลัง (To WHS)
              </label>
              <select
                className="w-full h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={toWhsFilter}
                onChange={(e) => setToWhsFilter(e.target.value)}
              >
                <option value="ALL">ทั้งหมด</option>
                {warehouses.map((w) => (
                  <option key={`to_${w.code}`} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 block">
                ตั้งแต่วันที่ (DD/MM/YY)
              </label>
              <AS400DatePicker
                value={filterDateFrom}
                onChange={setFilterDateFrom}
                className="h-9"
              />
            </div>
          </div>
        </div>

        {/* Summary Info Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">จำนวนรายการที่พบ</span>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              {filteredItems.length.toLocaleString()} <span className="text-xs font-normal text-slate-500">รายการ</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">จำนวนรถยนต์โอนรับรวม</span>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
              {totalQty.toLocaleString()} <span className="text-xs font-normal text-slate-500">คัน</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">มูลค่ารวมทั้งสิ้น</span>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              {formatCurrency(totalAmount)} <span className="text-xs font-normal text-slate-500">บาท</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">คำสั่งด่วน / ทางลัด</span>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                ดับเบิลคลิกที่แถวเพื่อ <strong>ดูตัวอย่าง / พิมพ์เอกสาร</strong>
              </div>
            </div>
            <Printer className="h-8 w-8 text-slate-300 dark:text-slate-700" />
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80">
                <TableRow>
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="w-20 text-center">สถานะ</TableHead>
                  <TableHead className="w-28 text-center">รหัส/เลขที่</TableHead>
                  <TableHead className="w-24 text-center">วันที่</TableHead>
                  <TableHead className="w-48">เลขคัสซี / ตัวถัง</TableHead>
                  <TableHead className="w-36">เลขเครื่องยนต์</TableHead>
                  <TableHead className="min-w-[180px]">รหัสและชื่อรุ่นสินค้า</TableHead>
                  <TableHead className="w-36">สีรถยนต์</TableHead>
                  <TableHead className="w-28 text-center">จากคลัง</TableHead>
                  <TableHead className="w-28 text-center">เข้าคลัง</TableHead>
                  <TableHead className="w-16 text-center">จำนวน</TableHead>
                  <TableHead className="w-28 text-right">ต้นทุน/คัน</TableHead>
                  <TableHead className="w-32 text-right">มูลค่ารวม</TableHead>
                  <TableHead className="w-20 text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-48 text-center text-slate-500">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-500" />
                      กำลังโหลดข้อมูลใบโอนรับสินค้า...
                    </TableCell>
                  </TableRow>
                ) : currentPageItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-48 text-center text-slate-500">
                      ไม่พบข้อมูลใบโอนรับสินค้าตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  currentPageItems.map((item, index) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + index
                    const isSelected = selectedRowIndex === rowIdx
                    return (
                      <TableRow
                        key={`${item.doc_code}_${item.doc_no}_${item.seq_no}_${index}`}
                        className={cn(
                          "cursor-pointer transition-colors duration-150 select-none",
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        )}
                        onClick={() => setSelectedRowIndex(rowIdx)}
                        onDoubleClick={() => handleOpenPrintPreview(item)}
                        title="ดับเบิลคลิกเพื่อพิมพ์ / ดูตัวอย่างเอกสาร"
                      >
                        <TableCell className="text-center font-medium text-xs text-slate-500">
                          {rowIdx + 1}
                        </TableCell>
                        <TableCell className="text-center">
                          {item.status === "A" ? (
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                              ปกติ
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-red-50 text-red-700 border-red-300 text-[11px]">
                              ยกเลิก
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 text-xs">
                          {item.doc_code}-{item.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs">
                          {item.doc_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-xs text-slate-900 dark:text-slate-100">
                          {item.frame_no}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-300">
                          {item.engine_no || "-"}
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                            {item.item_code}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {item.item_name || "-"}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {item.color_name ? (
                            <span>{item.color_name} <span className="text-slate-400 font-mono">({item.color_code})</span></span>
                          ) : (
                            <span className="font-mono">{item.color_code || "-"}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center text-xs">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[11px]">
                            {item.from_whs}
                          </span>
                        </TableCell>
                        <TableCell className="text-center text-xs">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-mono text-[11px]">
                            {item.to_whs}
                          </span>
                        </TableCell>
                        <TableCell className="text-center font-bold text-xs">
                          {item.qty}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-slate-600 dark:text-slate-400">
                          {formatCurrency(item.unit_cost)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                          {formatCurrency(item.total_amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenPrintPreview(item)
                            }}
                            title="พิมพ์ใบโอนรับสินค้า"
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
            <div className="text-xs text-slate-500">
              หน้า {page} จาก {totalPages} (ทั้งหมด {filteredItems.length} รายการ)
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs font-semibold px-2">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </main>

      {/* ─────────────────────────────────────────────────────────────
          1. Multi-Step Voucher Wizard (SCRN00 - SCRN05)
          NO Top-Right Close X mark per Global Design Standard
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isWizardOpen} onOpenChange={setIsWizardOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl border border-slate-300">
          {/* Header */}
          <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-600 text-white border-0 text-xs">ICM260 Wizard</Badge>
                <span className="text-xs text-slate-300">AS/400 (ISZLIB/ICM260S)</span>
              </div>
              <h2 className="text-lg font-bold text-white mt-1">
                บันทึกใบโอนรับสินค้า ระหว่างสาขา / คลังสินค้า (Inter-branch Transfer In)
              </h2>
            </div>
          </div>

          {/* Stepper Navigation */}
          <div className="grid grid-cols-4 bg-slate-100 border-b border-slate-200 text-xs font-semibold text-center select-none">
            <div
              className={cn(
                "py-2.5 px-3 border-r border-slate-200 flex items-center justify-center gap-2",
                wizardStep === 1
                  ? "bg-blue-600 text-white"
                  : wizardStep > 1
                  ? "bg-emerald-50 text-emerald-800 font-bold"
                  : "text-slate-500"
              )}
            >
              <span>1. หัวเอกสาร (SCRN01)</span>
              {wizardStep > 1 && <Check className="h-3.5 w-3.5" />}
            </div>
            <div
              className={cn(
                "py-2.5 px-3 border-r border-slate-200 flex items-center justify-center gap-2",
                wizardStep === 2
                  ? "bg-blue-600 text-white"
                  : wizardStep > 2
                  ? "bg-emerald-50 text-emerald-800 font-bold"
                  : "text-slate-500"
              )}
            >
              <span>2. รายการรถยนต์ (SCRN02)</span>
              {wizardStep > 2 && <Check className="h-3.5 w-3.5" />}
            </div>
            <div
              className={cn(
                "py-2.5 px-3 border-r border-slate-200 flex items-center justify-center gap-2",
                wizardStep === 3
                  ? "bg-blue-600 text-white"
                  : wizardStep > 3
                  ? "bg-emerald-50 text-emerald-800 font-bold"
                  : "text-slate-500"
              )}
            >
              <span>3. สรุปรายการ (SCRN03)</span>
              {wizardStep > 3 && <Check className="h-3.5 w-3.5" />}
            </div>
            <div
              className={cn(
                "py-2.5 px-3 flex items-center justify-center gap-2",
                wizardStep === 4 ? "bg-blue-600 text-white" : "text-slate-500"
              )}
            >
              <span>4. ยืนยันบันทึก (SCRN04)</span>
            </div>
          </div>

          {/* Wizard Body */}
          <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
            {/* ── STEP 1: Voucher Header ── */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
                  <strong>ขั้นตอนที่ 1 (SCRN00 / SCRN01 / SCRN06):</strong> กำหนดข้อมูลหลัก วันที่เอกสาร งวดบัญชี คลังต้นทาง และคลังปลายทางที่จะโอนรับสินค้า
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Company & Branch (Red bold locked) */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      บริษัท (Company / CMP#)
                    </label>
                    <Input
                      disabled
                      value="99 — บ.ระยองอีซูซุเซลส์ จก."
                      className="text-red-700 dark:text-red-400 font-bold bg-slate-100 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      สาขา (Branch / BRN#)
                    </label>
                    <Input
                      disabled
                      value="00 — สำนักงานใหญ่"
                      className="text-red-700 dark:text-red-400 font-bold bg-slate-100 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>

                  {/* Doc Code & Period */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      รหัสเอกสาร (Doc Code / DCD#)
                    </label>
                    <select
                      className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                      value={wizDocCode}
                      onChange={(e) => setWizDocCode(e.target.value)}
                    >
                      <option value="220">220 — รับสินค้าระหว่างคลัง</option>
                      <option value="221">221 — โอนสินค้าระหว่างคลัง</option>
                      <option value="222">222 — โอนสินค้าระหว่างสไตร์</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      งวดบัญชี (Period MM/YY)
                    </label>
                    <Input
                      value={wizPeriod}
                      onChange={(e) => setWizPeriod(e.target.value)}
                      maxLength={5}
                      className="font-mono h-10"
                    />
                  </div>

                  {/* Doc Date */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      วันที่เอกสารโอนรับ (Doc Date / IDT#)
                    </label>
                    <AS400DatePicker
                      value={wizDocDate}
                      onChange={setWizDocDate}
                      className="h-10"
                    />
                  </div>

                  {/* Dest Branch */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      สาขาปลายทาง (Dest Branch / ABBIT2)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={wizDestBranch}
                        onChange={(e) => setWizDestBranch(e.target.value.toUpperCase())}
                        maxLength={3}
                        className="font-mono h-10 w-24 text-center font-bold"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsBranchLookupOpen(true)}
                        className="h-10 text-xs px-3"
                      >
                        ค้นหา F4
                      </Button>
                      <div className="text-xs flex items-center text-slate-600 font-medium">
                        {branches.find((b) => b.code === wizDestBranch)?.name || "สำนักงานใหญ่"}
                      </div>
                    </div>
                  </div>

                  {/* From Warehouse */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      โอนออกจากคลัง (From Warehouse / FWH#)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={wizFromWhs}
                        onChange={(e) => setWizFromWhs(e.target.value.toUpperCase())}
                        maxLength={3}
                        className="font-mono h-10 w-24 text-center font-bold"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setWhsLookupTarget("from")
                          setIsWhsLookupOpen(true)
                        }}
                        className="h-10 text-xs px-3"
                      >
                        ค้นหา F4
                      </Button>
                      <div className="text-xs flex items-center text-slate-600 font-medium">
                        {warehouses.find((w) => w.code === wizFromWhs)?.name || wizFromWhs}
                      </div>
                    </div>
                  </div>

                  {/* To Warehouse */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      รับเข้าคลังสินค้า (To Warehouse / TWH#)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        value={wizToWhs}
                        onChange={(e) => setWizToWhs(e.target.value.toUpperCase())}
                        maxLength={3}
                        className="font-mono h-10 w-24 text-center font-bold"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setWhsLookupTarget("to")
                          setIsWhsLookupOpen(true)
                        }}
                        className="h-10 text-xs px-3"
                      >
                        ค้นหา F4
                      </Button>
                      <div className="text-xs flex items-center text-slate-600 font-medium">
                        {warehouses.find((w) => w.code === wizToWhs)?.name || wizToWhs}
                      </div>
                    </div>
                  </div>

                  {/* Refer Doc No & Refer Doc Date (SCRN06) */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      เลขที่เอกสารอ้างอิงใบโอนออก (Refer Doc / RDNO#)
                    </label>
                    <Input
                      value={wizRefDocNo}
                      onChange={(e) => setWizRefDocNo(e.target.value)}
                      maxLength={15}
                      className="font-mono h-10 font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      วันที่เอกสารอ้างอิง (Refer Date / RDTE#)
                    </label>
                    <AS400DatePicker
                      value={wizRefDocDate}
                      onChange={setWizRefDocDate}
                      className="h-10"
                    />
                  </div>

                  {/* Description */}
                  <div className="md:col-span-2">
                    <label className="text-xs font-bold text-slate-700 mb-1 block">
                      คำอธิบายรายการ (Description / DES#)
                    </label>
                    <Input
                      value={wizDescription}
                      onChange={(e) => setWizDescription(e.target.value)}
                      maxLength={30}
                      className="h-10"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: Line Items Entry ── */}
            {wizardStep === 2 && (
              <div className="space-y-5">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
                  <strong>ขั้นตอนที่ 2 (SCRN02):</strong> กรอกเลขคัสซี (Driver Key) ระบบจะดึงข้อมูลเครื่องยนต์ รุ่น สี และราคาทุนให้อัตโนมัติ หรือกดปุ่ม <strong>ค้นหา F4</strong>
                </div>

                {/* Form to enter one car item */}
                <div className="bg-white border border-slate-300 rounded-xl p-4 shadow-sm space-y-4">
                  <div className="text-xs font-bold text-slate-900 border-b pb-2 flex items-center justify-between">
                    <span>กรอกรายการรถยนต์โอนรับ</span>
                    <span className="text-slate-500 font-normal">โอนจาก: <strong>{wizFromWhs}</strong> &rarr; เข้า: <strong>{wizToWhs}</strong></span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Chassis / Frame No with 2-way Lookup */}
                    <div className="md:col-span-2">
                      <label className="text-xs font-bold text-slate-800 mb-1 flex items-center justify-between">
                        <span>เลขคัสซี / ตัวถัง (Chassis / Frame No) *</span>
                        {driverLookupLoading && <span className="text-blue-600 text-[11px] animate-pulse">กำลังค้นหาข้อมูล...</span>}
                      </label>
                      <div className="flex gap-2">
                        <Input
                          value={currentLine.frame_no}
                          onChange={(e) => setCurrentLine((p) => ({ ...p, frame_no: e.target.value.toUpperCase() }))}
                          onBlur={(e) => lookupChassisDriver(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault()
                              lookupChassisDriver(currentLine.frame_no)
                            }
                          }}
                          maxLength={20}
                          className="font-mono font-bold text-sm h-10 border-blue-400 focus:border-blue-600"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setIsChassisLookupOpen(true)}
                          className="h-10 px-3 bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100 font-semibold"
                        >
                          ค้นหา F4
                        </Button>
                      </div>
                    </div>

                    {/* Engine No */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        เลขเครื่องยนต์ (Engine No)
                      </label>
                      <Input
                        value={currentLine.engine_no}
                        onChange={(e) => setCurrentLine((p) => ({ ...p, engine_no: e.target.value.toUpperCase() }))}
                        maxLength={20}
                        className="font-mono h-10"
                      />
                    </div>

                    {/* Item Code (Red locked) */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        รหัสสินค้า (Item Code)
                      </label>
                      <Input
                        disabled
                        value={currentLine.item_code}
                        className="text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] h-10 font-mono"
                      />
                    </div>

                    {/* Item Name (Red locked) */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        ชื่อรุ่นสินค้า (Description)
                      </label>
                      <Input
                        disabled
                        value={currentLine.item_name}
                        className="text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] h-10"
                      />
                    </div>

                    {/* Color */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        สีรถยนต์ (Color)
                      </label>
                      <Input
                        disabled
                        value={currentLine.color_name ? `${currentLine.color_name} (${currentLine.color_code})` : currentLine.color_code}
                        className="text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] h-10"
                      />
                    </div>

                    {/* Qty & Unit Cost */}
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        จำนวน (Qty)
                      </label>
                      <Input
                        disabled
                        value="1"
                        className="text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] h-10 text-center"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        ราคาทุน/คัน (Unit Cost บาท)
                      </label>
                      <Input
                        disabled
                        value={formatCurrency(currentLine.unit_cost)}
                        className="text-red-700 dark:text-red-400 font-bold bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor] h-10 text-right font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        ค่าขนส่งรถยนต์ (Freight Amount)
                      </label>
                      <AS400AmountInput
                        value={currentLine.freight_amount}
                        onChange={(v) => setCurrentLine((p) => ({ ...p, freight_amount: v }))}
                        className="h-10 text-right font-mono font-bold"
                      />
                    </div>

                    {/* Remarks 1 & 2 */}
                    <div className="md:col-span-3 space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        บันทึกช่วยจำ 1 และ 2 (Remarks)
                      </label>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <Input
                          value={currentLine.remarks_1}
                          onChange={(e) => setCurrentLine((p) => ({ ...p, remarks_1: e.target.value }))}
                          maxLength={30}
                          className="h-9 text-xs"
                        />
                        <Input
                          value={currentLine.remarks_2}
                          onChange={(e) => setCurrentLine((p) => ({ ...p, remarks_2: e.target.value }))}
                          maxLength={30}
                          className="h-9 text-xs"
                        />
                      </div>
                      {/* Common remarks chips */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {COMMON_REMARKS_CHIPS.map((chip, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (!currentLine.remarks_1) {
                                setCurrentLine((p) => ({ ...p, remarks_1: chip }))
                              } else {
                                setCurrentLine((p) => ({ ...p, remarks_2: chip }))
                              }
                            }}
                            className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-600 border border-slate-200 transition-colors"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      onClick={handleAddLineItem}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-9 px-4 gap-1.5 shadow-sm"
                    >
                      <Plus className="h-4 w-4" />
                      เพิ่มรายการรถยนต์ลงตาราง
                    </Button>
                  </div>
                </div>

                {/* Table of added items in this voucher */}
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
                  <div className="bg-slate-100 px-4 py-2 border-b text-xs font-bold text-slate-700 flex justify-between items-center">
                    <span>รายการรถยนต์ที่เพิ่มในเอกสารนี้ ({lineItems.length} คัน)</span>
                    <span className="text-blue-700">มูลค่ารวม: {formatCurrency(wizardTotals.goodsCost)} บาท</span>
                  </div>
                  <Table>
                    <TableHeader className="bg-slate-50 text-[11px]">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-44">เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead className="w-32">เลขเครื่องยนต์</TableHead>
                        <TableHead>รุ่นสินค้า</TableHead>
                        <TableHead className="w-24">สี</TableHead>
                        <TableHead className="w-28 text-right">ต้นทุน/คัน</TableHead>
                        <TableHead className="w-24 text-right">ค่าขนส่ง</TableHead>
                        <TableHead className="w-12 text-center">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lineItems.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center py-6 text-slate-400 text-xs">
                            ยังไม่มีรายการรถยนต์ กรุณากรอกเลขคัสซีและกดเพิ่มรายการ
                          </TableCell>
                        </TableRow>
                      ) : (
                        lineItems.map((it, idx) => (
                          <TableRow key={idx} className="text-xs">
                            <TableCell className="text-center text-slate-400">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-bold text-slate-900">{it.frame_no}</TableCell>
                            <TableCell className="font-mono text-slate-600">{it.engine_no || "-"}</TableCell>
                            <TableCell>
                              <div className="font-bold">{it.item_code}</div>
                              <div className="text-[11px] text-slate-500">{it.item_name}</div>
                            </TableCell>
                            <TableCell>{it.color_name || it.color_code || "-"}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(it.unit_cost)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(it.freight_amount)}</TableCell>
                            <TableCell className="text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveLineItem(idx)}
                                className="text-red-500 hover:text-red-700 p-1"
                              >
                                <Trash2 className="h-4 w-4" />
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

            {/* ── STEP 3: Summary (SCRN03 / SFL03) ── */}
            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
                  <strong>ขั้นตอนที่ 3 (SCRN03):</strong> ตรวจสอบรายการรถยนต์ มูลค่ารวม และค่าขนส่งก่อนยืนยันการบันทึก
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                    <span className="text-xs text-slate-500 font-semibold">จำนวนคันทั้งหมด</span>
                    <div className="text-xl font-bold text-blue-600 mt-1">{wizardTotals.qty} คัน</div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                    <span className="text-xs text-slate-500 font-semibold">มูลค่ารถยนต์รวม</span>
                    <div className="text-xl font-bold text-slate-800 mt-1">{formatCurrency(wizardTotals.goodsCost)}</div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                    <span className="text-xs text-slate-500 font-semibold">ค่าขนส่งรวม</span>
                    <div className="text-xl font-bold text-slate-800 mt-1">{formatCurrency(wizardTotals.freight)}</div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                    <span className="text-xs text-slate-500 font-semibold">ยอดรวมทั้งสิ้น</span>
                    <div className="text-xl font-bold text-emerald-600 mt-1">{formatCurrency(wizardTotals.grandTotal)}</div>
                  </div>
                </div>

                <div className="bg-white border rounded-lg overflow-hidden shadow-sm">
                  <div className="px-4 py-2 bg-slate-100 border-b text-xs font-bold text-slate-700">
                    รายการรถยนต์ในใบโอนรับ
                  </div>
                  <Table>
                    <TableHeader className="bg-slate-50 text-[11px]">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead>เลขคัสซี / ตัวถัง</TableHead>
                        <TableHead>เลขเครื่องยนต์</TableHead>
                        <TableHead>รหัสสินค้า / รุ่น</TableHead>
                        <TableHead>สี</TableHead>
                        <TableHead className="text-right">ราคาทุน</TableHead>
                        <TableHead className="text-right">ค่าขนส่ง</TableHead>
                        <TableHead className="text-right">รวมเงิน</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lineItems.map((it, idx) => (
                        <TableRow key={idx} className="text-xs">
                          <TableCell className="text-center text-slate-400">{idx + 1}</TableCell>
                          <TableCell className="font-mono font-bold text-slate-900">{it.frame_no}</TableCell>
                          <TableCell className="font-mono text-slate-600">{it.engine_no || "-"}</TableCell>
                          <TableCell>
                            <strong>{it.item_code}</strong> {it.item_name}
                          </TableCell>
                          <TableCell>{it.color_name || it.color_code || "-"}</TableCell>
                          <TableCell className="text-right font-mono">{formatCurrency(it.unit_cost)}</TableCell>
                          <TableCell className="text-right font-mono">{formatCurrency(it.freight_amount)}</TableCell>
                          <TableCell className="text-right font-mono font-bold text-blue-700">
                            {formatCurrency((it.unit_cost || 0) + (it.freight_amount || 0))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* ── STEP 4: Confirm & Accept (SCRN04 / SCRN05) ── */}
            {wizardStep === 4 && (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-800">
                  <strong>ขั้นตอนที่ 4 (SCRN04 / SCRN05):</strong> ยืนยันการบันทึกข้อมูลเข้าสู่ระบบ
                </div>

                <div className="bg-white border rounded-xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center gap-3 border-b pb-3">
                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">พร้อมบันทึกใบโอนรับสินค้าลงระบบ</h3>
                      <p className="text-xs text-slate-500">
                        ระบบจะสร้างเลขที่เอกสารอัตโนมัติจาก BIKNB1 และบันทึกประวัติการรับโอนรถยนต์เข้าคลังสินค้าปลายทาง
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">รหัสเอกสาร:</span>
                      <div className="font-bold text-slate-800 mt-0.5">{wizDocCode} — รับสินค้าระหว่างคลัง</div>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่เอกสาร:</span>
                      <div className="font-bold text-slate-800 mt-0.5">{wizDocDate} (งวด {wizPeriod})</div>
                    </div>
                    <div>
                      <span className="text-slate-500">อ้างอิงใบโอนออก:</span>
                      <div className="font-bold text-slate-800 mt-0.5">{wizRefDocNo || "-"} ({wizRefDocDate})</div>
                    </div>
                    <div>
                      <span className="text-slate-500">โอนจากคลัง (From):</span>
                      <div className="font-bold text-amber-700 mt-0.5">
                        {warehouses.find((w) => w.code === wizFromWhs)?.name || wizFromWhs}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">รับเข้าคลัง (To):</span>
                      <div className="font-bold text-blue-700 mt-0.5">
                        {warehouses.find((w) => w.code === wizToWhs)?.name || wizToWhs}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">สาขาปลายทาง:</span>
                      <div className="font-bold text-slate-800 mt-0.5">{wizDestBranch}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">จำนวนรถยนต์:</span>
                      <div className="font-bold text-blue-600 text-sm mt-0.5">{wizardTotals.qty} คัน</div>
                    </div>
                    <div>
                      <span className="text-slate-500">มูลค่ารวมทั้งสิ้น:</span>
                      <div className="font-bold text-emerald-600 text-sm mt-0.5">{formatCurrency(wizardTotals.grandTotal)} บาท</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="bg-slate-100 px-6 py-3 border-t border-slate-200 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (wizardStep === 1) {
                  setIsWizardOpen(false)
                } else {
                  setWizardStep((s) => (s - 1) as any)
                }
              }}
              disabled={saving}
              className="text-xs"
            >
              {wizardStep === 1 ? "ยกเลิก" : "ย้อนกลับ"}
            </Button>

            <div className="flex gap-2">
              {wizardStep < 4 ? (
                <Button
                  type="button"
                  onClick={() => {
                    if (wizardStep === 1) {
                      if (!wizFromWhs || !wizToWhs) {
                        alert("กรุณาระบุคลังต้นทางและปลายทาง")
                        return
                      }
                      if (wizFromWhs === wizToWhs) {
                        alert("คลังต้นทางและคลังปลายทางต้องไม่เป็นคลังเดียวกัน")
                        return
                      }
                      setWizardStep(2)
                    } else if (wizardStep === 2) {
                      if (lineItems.length === 0) {
                        alert("กรุณาเพิ่มรายการรถยนต์อย่างน้อย 1 คัน")
                        return
                      }
                      setWizardStep(3)
                    } else if (wizardStep === 3) {
                      setWizardStep(4)
                    }
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-5"
                >
                  ถัดไป <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleSaveVoucher}
                  disabled={saving}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-6 shadow-sm gap-1.5"
                >
                  <Check className="h-4 w-4" />
                  {saving ? "กำลังบันทึก..." : "ยืนยันการบันทึก (Accept / Enter)"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          2. F4 Chassis Search Modal
          NO Top-Right Close X mark per Global Design Standard
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isChassisLookupOpen} onOpenChange={setIsChassisLookupOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl border border-slate-300">
          <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Car className="h-4 w-4 text-blue-400" />
              ค้นหาเลขคัสซีรถยนต์ในสต็อก (F4 Prompt Search)
            </h3>
          </div>

          <div className="p-4 border-b bg-slate-50">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="พิมพ์เลขคัสซี, เลขเครื่อง หรือรหัสสินค้า เพื่อค้นหา..."
                value={chassisSearchQuery}
                onChange={(e) => setChassisSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs bg-white"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <Table>
              <TableHeader className="bg-slate-100 text-[11px]">
                <TableRow>
                  <TableHead className="w-44">เลขคัสซี / ตัวถัง</TableHead>
                  <TableHead className="w-32">เลขเครื่องยนต์</TableHead>
                  <TableHead>รุ่นสินค้า</TableHead>
                  <TableHead className="w-28">สี</TableHead>
                  <TableHead className="w-20 text-center">คลังปัจจุบัน</TableHead>
                  <TableHead className="w-24 text-right">ราคาทุน</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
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
                  .slice(0, 30)
                  .map((c, idx) => (
                    <TableRow key={idx} className="hover:bg-blue-50/50 cursor-pointer text-xs">
                      <TableCell className="font-mono font-bold text-slate-900">{c.frame_no}</TableCell>
                      <TableCell className="font-mono text-slate-600">{c.engine_no || "-"}</TableCell>
                      <TableCell>
                        <div className="font-bold">{c.item_code}</div>
                        <div className="text-[11px] text-slate-500">{c.item_name}</div>
                      </TableCell>
                      <TableCell>{c.color_name || c.color_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono">{c.current_whs}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(c.unit_cost)}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs text-blue-600 hover:bg-blue-100 font-semibold"
                          onClick={() => {
                            setCurrentLine((prev) => ({
                              ...prev,
                              frame_no: c.frame_no,
                              engine_no: c.engine_no || "",
                              item_code: c.item_code,
                              item_name: c.item_name,
                              color_code: c.color_code,
                              color_name: c.color_name,
                              unit_cost: c.unit_cost,
                            }))
                            setIsChassisLookupOpen(false)
                          }}
                        >
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>

          <div className="bg-slate-100 px-4 py-2.5 border-t flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChassisLookupOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          3. F4 Warehouse Search Modal
          NO Top-Right Close X mark per Global Design Standard
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isWhsLookupOpen} onOpenChange={setIsWhsLookupOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden bg-white shadow-2xl border border-slate-300">
          <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Warehouse className="h-4 w-4 text-blue-400" />
              เลือกรหัสคลังสินค้า ({whsLookupTarget === "from" ? "คลังต้นทาง" : "คลังปลายทาง"})
            </h3>
          </div>

          <div className="p-3 border-b bg-slate-50">
            <Input
              placeholder="พิมพ์รหัส หรือชื่อคลังสินค้า..."
              value={whsSearchQuery}
              onChange={(e) => setWhsSearchQuery(e.target.value)}
              className="h-8 text-xs bg-white"
            />
          </div>

          <div className="max-h-72 overflow-y-auto p-2">
            {warehouses
              .filter((w) => {
                if (!whsSearchQuery.trim()) return true
                const q = whsSearchQuery.toLowerCase()
                return w.code.toLowerCase().includes(q) || w.name.toLowerCase().includes(q)
              })
              .map((w) => (
                <div
                  key={w.code}
                  onClick={() => {
                    if (whsLookupTarget === "from") {
                      setWizFromWhs(w.code)
                    } else {
                      setWizToWhs(w.code)
                    }
                    setIsWhsLookupOpen(false)
                  }}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-blue-50 cursor-pointer text-xs transition-colors"
                >
                  <span className="font-mono font-bold text-blue-700">{w.code}</span>
                  <span className="text-slate-700 font-medium">{w.name}</span>
                </div>
              ))}
          </div>

          <div className="bg-slate-100 px-4 py-2 border-t flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsWhsLookupOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          4. F4 Branch Search Modal
          NO Top-Right Close X mark per Global Design Standard
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isBranchLookupOpen} onOpenChange={setIsBranchLookupOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden bg-white shadow-2xl border border-slate-300">
          <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-400" />
              เลือกรหัสสาขาปลายทาง (Dest Branch)
            </h3>
          </div>

          <div className="p-3 border-b bg-slate-50">
            <Input
              placeholder="พิมพ์รหัส หรือชื่อสาขา..."
              value={branchSearchQuery}
              onChange={(e) => setBranchSearchQuery(e.target.value)}
              className="h-8 text-xs bg-white"
            />
          </div>

          <div className="max-h-72 overflow-y-auto p-2">
            {branches
              .filter((b) => {
                if (!branchSearchQuery.trim()) return true
                const q = branchSearchQuery.toLowerCase()
                return b.code.toLowerCase().includes(q) || b.name.toLowerCase().includes(q)
              })
              .map((b) => (
                <div
                  key={b.code}
                  onClick={() => {
                    setWizDestBranch(b.code)
                    setIsBranchLookupOpen(false)
                  }}
                  className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-blue-50 cursor-pointer text-xs transition-colors"
                >
                  <span className="font-mono font-bold text-blue-700">{b.code}</span>
                  <span className="text-slate-700 font-medium">{b.name}</span>
                </div>
              ))}
          </div>

          <div className="bg-slate-100 px-4 py-2 border-t flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBranchLookupOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          5. Print Preview Voucher Modal
          NO Top-Right Close X mark per Global Design Standard
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl border border-slate-300">
          <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-blue-400" />
              <h2 className="font-bold text-sm text-white">
                พิมพ์ใบโอนรับสินค้าระหว่างสาขา / คลังสินค้า (Inter-branch Transfer Inward Voucher)
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handlePrint}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 text-xs font-semibold shadow-sm"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-8 bg-slate-100/60 flex justify-center">
            {printLoading || !printData ? (
              <div className="py-20 text-center text-slate-500">
                <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-3 text-blue-600" />
                กำลังเตรียมข้อมูลเอกสารเพื่อพิมพ์...
              </div>
            ) : (
              /* A4 Paper Sheet Preview */
              <div className="bg-white border border-slate-300 shadow-xl rounded-sm p-8 w-full max-w-[800px] text-slate-900 font-sans text-xs">
                {/* Voucher Header */}
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3 mb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{printData.company_name}</h2>
                    <p className="text-slate-600 text-[11px]">
                      สาขา: {printData.branch_name} ({printData.branch_code})
                    </p>
                    <h3 className="text-sm font-bold text-blue-900 mt-1">
                      {printData.doc_code_name || "ใบโอนรับสินค้าระหว่างสาขา / คลังสินค้า"}
                    </h3>
                    <p className="text-[10px] text-slate-500 font-mono">
                      (INTER-BRANCH TRANSFER INWARD VOUCHER — {printData.doc_code})
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold">
                      เลขที่: <span className="font-mono font-bold text-slate-950">{printData.doc_code}-{printData.doc_no}</span>
                    </div>
                    <div className="text-slate-600 mt-1">
                      วันที่เอกสาร: <strong>{printData.doc_date_formatted || "-"}</strong>
                    </div>
                    {printData.ref_doc_no && (
                      <div className="text-indigo-700 font-bold mt-1 text-[11px]">
                        อ้างอิงใบโอนออก: {printData.ref_doc_no}
                      </div>
                    )}
                  </div>
                </div>

                {/* Meta details */}
                <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded p-3 mb-4 text-xs">
                  <div>
                    <strong className="text-slate-600">โอนจากคลัง (From):</strong> {printData.from_whs_name || printData.from_whs}
                  </div>
                  <div>
                    <strong className="text-slate-600">รับเข้าคลัง (To):</strong> {printData.to_whs_name || printData.to_whs}
                  </div>
                  <div>
                    <strong className="text-slate-600">สาขาปลายทาง:</strong> {printData.dest_branch || printData.branch_code}
                  </div>
                  <div>
                    <strong className="text-slate-600">คำอธิบายรายการ:</strong> {printData.description || "-"}
                  </div>
                  {printData.remarks_1 && (
                    <div className="col-span-2">
                      <strong className="text-slate-600">บันทึกเพิ่มเติม 1:</strong> {printData.remarks_1}
                    </div>
                  )}
                  {printData.remarks_2 && (
                    <div className="col-span-2">
                      <strong className="text-slate-600">บันทึกเพิ่มเติม 2:</strong> {printData.remarks_2}
                    </div>
                  )}
                </div>

                {/* Items Table */}
                <table className="w-full border-collapse border border-slate-300 text-xs mb-4">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className="border border-slate-300 p-1.5 text-center w-8">#</th>
                      <th className="border border-slate-300 p-1.5 text-left w-40">เลขคัสซี / ตัวถัง</th>
                      <th className="border border-slate-300 p-1.5 text-center w-28">เลขเครื่องยนต์</th>
                      <th className="border border-slate-300 p-1.5 text-left">รุ่นสินค้า / รายละเอียด</th>
                      <th className="border border-slate-300 p-1.5 text-center w-24">สี</th>
                      <th className="border border-slate-300 p-1.5 text-center w-12">จำนวน</th>
                      <th className="border border-slate-300 p-1.5 text-right w-24">ราคาทุนรวม</th>
                      <th className="border border-slate-300 p-1.5 text-right w-24">มูลค่าสุทธิ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printData.items.map((it: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="border border-slate-300 p-1.5 text-center text-slate-500">{idx + 1}</td>
                        <td className="border border-slate-300 p-1.5 font-mono font-bold">{it.frame_no}</td>
                        <td className="border border-slate-300 p-1.5 font-mono text-center">{it.engine_no || "-"}</td>
                        <td className="border border-slate-300 p-1.5">
                          <strong>{it.item_code}</strong> <span className="text-slate-500">{it.item_name}</span>
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center">{it.color_name || it.color_code || "-"}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-bold text-emerald-700">{it.qty}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">{formatCurrency(it.unit_cost)}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono font-bold text-blue-700">{formatCurrency(it.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Summary box */}
                <div className="flex justify-between items-start mb-8 text-xs">
                  <div className="text-slate-600">
                    รวมทั้งสิ้น <strong>{printData.total_qty} คัน</strong>
                    {printData.total_freight_amount > 0 && (
                      <div className="mt-1">ค่าขนส่งรวม: <strong>{formatCurrency(printData.total_freight_amount)} บาท</strong></div>
                    )}
                  </div>
                  <div className="w-72 bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">มูลค่าสุทธิก่อนภาษี (ex-VAT):</span>
                      <span className="font-mono font-semibold">{formatCurrency(roundVal(printData.grand_total_amount * 0.93))} บาท</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>ภาษีมูลค่าเพิ่ม (VAT 7%):</span>
                      <span className="font-mono">{formatCurrency(roundVal(printData.grand_total_amount * 0.07))} บาท</span>
                    </div>
                    <div className="flex justify-between font-bold text-blue-900 border-t border-slate-300 pt-1 text-sm">
                      <span>ยอดเงินรวมทั้งสิ้น:</span>
                      <span className="font-mono">{formatCurrency(printData.grand_total_amount)} บาท</span>
                    </div>
                  </div>
                </div>

                {/* 4 Signatures Side-by-Side */}
                <div className="grid grid-cols-4 gap-2 pt-4 border-t border-slate-200 text-center text-[10px]">
                  {printData.signatures.map((sig: any, idx: number) => (
                    <div key={idx} className="border border-slate-200 rounded p-2 bg-slate-50/50">
                      <div className="font-bold text-slate-800 min-h-[24px] flex items-center justify-center">
                        {sig.role}
                      </div>
                      <div className="mt-8 border-b border-dotted border-slate-400 mb-1"></div>
                      <div className="text-slate-500">{sig.name}</div>
                      <div className="text-slate-400 mt-0.5">วันที่: {sig.date}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-100 px-6 py-3 border-t border-slate-200 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              กดปุ่ม &quot;สั่งพิมพ์&quot; เพื่อพิมพ์เอกสารลงกระดาษ A4
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPrintModalOpen(false)}
                className="text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={handlePrint}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
