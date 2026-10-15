"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Wrench,
  Search,
  RefreshCw,
  Printer,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Warehouse,
  Car,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  Building2,
  Calendar,
  Layers,
  Clock,
  X
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function getCurrentPeriodGL(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}/${yy}`
}

// ── Types ─────────────────────────────────────────────────────────────

interface SubfileOrderItem {
  po_no: number
  seq_no: number
  po_no_display: string
  po_date: number
  po_date_formatted: string
  product_code: string
  chassis_no: string
  engine_no: string
  unit_cost: number
  whs: string
  vendor_code: string
  vendor_name: string
  selected?: boolean
}

interface VoucherDetail {
  receipt_no: number
  receipt_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  vendor_code: string
  vendor_name: string
  invoice_no: string
  invoice_date_formatted: string
  total_cost: number
  vat_amount: number
  net_amount: number
  items: Array<{
    seq_no: number
    po_no: number
    po_no_display: string
    po_date_formatted: string
    product_code: string
    product_name?: string
    chassis_no: string
    engine_no: string
    unit_cost: number
    whs: string
  }>
}

export default function APM136Page() {
  const router = useRouter()

  // ── Screen Flow State: SCRN01 (Param) -> SCRN02 (Invoice) -> SCRN03 (Subfile) ──
  const [screenStep, setScreenStep] = useState<"SCRN01" | "SCRN02" | "SCRN03">("SCRN01")

  // Screen 1: Initial Parameters (SCRN01 - Image 3)
  const [periodGL, setPeriodGL] = useState<string>(getCurrentPeriodGL())
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [companyName, setCompanyName] = useState<string>("บ.ระยองอีซูซุเซลส์ จก.")
  const [branchCode, setBranchCode] = useState<string>("00")
  const [branchName, setBranchName] = useState<string>("สำนักงานใหญ่")
  const [departmentCode, setDepartmentCode] = useState<string>("01")
  const [departmentName, setDepartmentName] = useState<string>("แผนกรถยนต์")
  const [serviceType, setServiceType] = useState<"1" | "2">("1") // 1: พ่นกันสนิม, 2: ล้างรถ

  // Screen 2: Invoice & Receipt Header Details (SCRN02 - Image 2)
  const [vendorCode, setVendorCode] = useState<string>("74194")
  const [vendorName, setVendorName] = useState<string>("พัฒน์ยศ อินเตอร์เทรด บจก.")
  const [invoiceNo, setInvoiceNo] = useState<string>("")
  const [invoiceDate, setInvoiceDate] = useState<string>(getTodayAS400Date())
  const [invoiceAmount, setInvoiceAmount] = useState<number>(0.0)
  const [vatAmount, setVatAmount] = useState<number>(0.0)
  const [isVatAutoCalculated, setIsVatAutoCalculated] = useState<boolean>(true)
  const [receiptNo, setReceiptNo] = useState<number>(100001)
  const [receiptDate, setReceiptDate] = useState<string>(getTodayAS400Date())

  // Screen 3: Subfile Table (CTL03 / SFL03 / SCRN03 - Images 4 & 5)
  const [subfileOrders, setSubfileOrders] = useState<SubfileOrderItem[]>([])
  const [selectedRRNs, setSelectedRRNs] = useState<Record<number, boolean>>({}) // key: po_no
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false)

  // Status / Feedback messages
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [submitting, setSubmitting] = useState<boolean>(false)

  // Dialog Modals
  const [isReprintModalOpen, setIsReprintModalOpen] = useState<boolean>(false)
  const [reprintYear, setReprintYear] = useState<number>(26)
  const [reprintReceiptNo, setReprintReceiptNo] = useState<string>("")
  const [reprintLoading, setReprintLoading] = useState<boolean>(false)

  const [isAdjustAmountModalOpen, setIsAdjustAmountModalOpen] = useState<boolean>(false)
  const [adjustAmountInput, setAdjustAmountInput] = useState<string>("")

  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState<boolean>(false)
  const [activeVoucher, setActiveVoucher] = useState<VoucherDetail | null>(null)

  // F2 Lookups Modals
  const [isVendorLookupOpen, setIsVendorLookupOpen] = useState<boolean>(false)
  const [vendorLookupSearch, setVendorLookupSearch] = useState<string>("")
  const [vendorLookupList, setVendorLookupList] = useState<Array<{ code: string; name: string }>>([
    { code: "74194", name: "พัฒน์ยศ อินเตอร์เทรด บจก." },
    { code: "74284", name: "สหชัย คาร์แคร์ บจก." },
    { code: "40003", name: "วิริยะประกันภัย บมจ." },
    { code: "74326", name: "เอ็น.เอ.ที.ที. โฮลดิ้ง บจก." },
    { code: "84077", name: "อีซูซุระยอง บจก." }
  ])

  // Company / Branch / Dept Presets
  const companies = [
    { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
    { code: "88", name: "บ.อันดามันอีซูซุเซลส์ จก." }
  ]
  const branches = [
    { code: "00", name: "สำนักงานใหญ่" },
    { code: "01", name: "สาขานิคม" },
    { code: "02", name: "สาขามาบตาพุด" }
  ]
  const departments = [
    { code: "01", name: "แผนกรถยนต์" },
    { code: "02", name: "แผนกอะไหล่" },
    { code: "03", name: "แผนกบริการ" }
  ]

  // ── Auto-Defaulting Vendor according to Type (AS/400 lines 715-718) ──
  useEffect(() => {
    if (serviceType === "1") {
      setVendorCode("74194")
      setVendorName("พัฒน์ยศ อินเตอร์เทรด บจก.")
    } else {
      setVendorCode("74284")
      setVendorName("สหชัย คาร์แคร์ บจก.")
    }
  }, [serviceType])

  // ── Auto-Calculate VAT 7% when Invoice Amount changes ──
  useEffect(() => {
    if (isVatAutoCalculated) {
      const vat = Math.round(invoiceAmount * 7) / 100
      setVatAmount(vat)
    }
  }, [invoiceAmount, isVatAutoCalculated])

  // ── Fetch Next Receipt No when entering SCRN02 ──
  const fetchNextReceiptNo = useCallback(async () => {
    try {
      const parts = periodGL.split("/")
      const m = parts.length === 2 ? parseInt(parts[0], 10) : 10
      const y = parts.length === 2 ? parseInt(parts[1], 10) : 26
      const res = await fetch(`${API_BASE}/api/purchasing/apm136/next-receipt-no?company_code=${companyCode}&branch_code=${branchCode}&month=${m}&year=${y}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.next_receipt_no) {
          setReceiptNo(json.next_receipt_no)
        }
      }
    } catch (err) {
      console.error("Error fetching next receipt no:", err)
    }
  }, [companyCode, branchCode, periodGL])

  // ── Fetch Subfile Orders for SCRN03 ──
  const fetchSubfileOrders = useCallback(async () => {
    setLoadingOrders(true)
    try {
      const params = new URLSearchParams()
      params.append("company_code", companyCode)
      params.append("branch_code", branchCode)
      params.append("dept_code", departmentCode)
      params.append("service_type", serviceType)
      if (vendorCode) params.append("vendor_code", vendorCode)

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/subfile-orders?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.orders)) {
          setSubfileOrders(json.orders)
          // Default: none selected
          setSelectedRRNs({})
        }
      }
    } catch (err) {
      console.error("Error fetching subfile orders:", err)
    } finally {
      setLoadingOrders(false)
    }
  }, [companyCode, branchCode, departmentCode, serviceType, vendorCode])

  // ── Calculations for Subfile (SCRN03) ──
  const costAmountSum = useMemo(() => {
    let sum = 0
    subfileOrders.forEach(o => {
      if (selectedRRNs[o.po_no]) {
        sum += o.unit_cost
      }
    })
    return sum
  }, [subfileOrders, selectedRRNs])

  const balanceLeft = useMemo(() => {
    return Math.round((invoiceAmount - costAmountSum) * 100) / 100
  }, [invoiceAmount, costAmountSum])

  const selectedCount = useMemo(() => {
    return Object.values(selectedRRNs).filter(Boolean).length
  }, [selectedRRNs])

  // ── Step Navigation Handlers ──
  const handleSCRN01Submit = () => {
    // Validate SCRN01
    if (!companyCode.trim() || !branchCode.trim() || !departmentCode.trim()) {
      setFeedback({ type: "error", text: "กรุณาระบุรหัสบริษัท สาขา และแผนกให้ถูกต้อง" })
      return
    }
    setFeedback(null)
    fetchNextReceiptNo()
    setScreenStep("SCRN02")
  }

  const handleSCRN02Submit = () => {
    // Validate SCRN02
    if (!vendorCode.trim()) {
      setFeedback({ type: "error", text: "กรุณาระบุรหัสผู้จำหน่าย" })
      return
    }
    if (!invoiceNo.trim()) {
      setFeedback({ type: "error", text: "กรุณาระบุเลขที่ใบกำกับภาษี (Invoice No.)" })
      return
    }
    if (invoiceAmount <= 0) {
      setFeedback({ type: "error", text: "กรุณาระบุมูลค่าใบกำกับภาษี (Amount) มากกว่า 0.00" })
      return
    }
    setFeedback(null)
    fetchSubfileOrders()
    setScreenStep("SCRN03")
  }

  // Toggle selection on subfile row
  const toggleSelectRow = (po_no: number) => {
    setSelectedRRNs(prev => ({
      ...prev,
      [po_no]: !prev[po_no]
    }))
  }

  const handleSelectAllRows = () => {
    const allSelected = subfileOrders.every(o => selectedRRNs[o.po_no])
    const next: Record<number, boolean> = {}
    if (!allSelected) {
      subfileOrders.forEach(o => { next[o.po_no] = true })
    }
    setSelectedRRNs(next)
  }

  // ── Execute RV Issue (SCRN03 Accept & Continue) ──
  const handleIssueRV = async () => {
    const selectedItems = subfileOrders.filter(o => selectedRRNs[o.po_no])
    if (selectedItems.length === 0) {
      setFeedback({ type: "error", text: "โปรดเลือกรายการใบสั่งซื้ออย่างน้อย 1 รายการ โดยพิมพ์ 1 ในช่องเลือก" })
      return
    }

    setSubmitting(true)
    setFeedback(null)

    try {
      const payload = {
        company_code: companyCode,
        branch_code: branchCode,
        department_code: departmentCode,
        service_type: serviceType,
        vendor_code: vendorCode,
        invoice_no: invoiceNo.trim(),
        invoice_date: invoiceDate,
        invoice_amount: invoiceAmount,
        vat_amount: vatAmount,
        receipt_no: receiptNo,
        receipt_date: receiptDate,
        items: selectedItems.map(item => ({
          po_no: item.po_no,
          seq_no: item.seq_no,
          product_code: item.product_code,
          chassis_no: item.chassis_no,
          engine_no: item.engine_no,
          unit_cost: item.unit_cost,
          whs: item.whs,
          po_date: item.po_date
        }))
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm136/issue-rv`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (res.ok && json.success) {
        // Construct voucher detail for preview
        const voucher: VoucherDetail = {
          receipt_no: json.receipt_no,
          receipt_date_formatted: receiptDate,
          company_code: companyCode,
          branch_code: branchCode,
          department_code: departmentCode,
          vendor_code: vendorCode,
          vendor_name: vendorName,
          invoice_no: invoiceNo,
          invoice_date_formatted: invoiceDate,
          total_cost: costAmountSum,
          vat_amount: vatAmount,
          net_amount: Math.round((costAmountSum + vatAmount) * 100) / 100,
          items: selectedItems.map((item, idx) => ({
            seq_no: idx + 1,
            po_no: item.po_no,
            po_no_display: item.po_no_display,
            po_date_formatted: item.po_date_formatted,
            product_code: item.product_code,
            product_name: serviceType === "1" ? "ค่าพ่นกันสนิม" : "ค่าล้างรถ",
            chassis_no: item.chassis_no,
            engine_no: item.engine_no,
            unit_cost: item.unit_cost,
            whs: item.whs,
          }))
        }

        setActiveVoucher(voucher)
        setIsVoucherModalOpen(true)
        setFeedback({
          type: "success",
          text: `บันทึกออกใบรับของเรียบร้อยแล้ว (เลขที่ใบรับ R.V. #${json.receipt_no})`
        })

        // Re-fetch remaining orders
        fetchSubfileOrders()
      } else {
        setFeedback({ type: "error", text: json.detail || "เกิดข้อผิดพลาดในการบันทึกออกใบรับของ" })
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" })
    } finally {
      setSubmitting(false)
    }
  }

  // ── Handle F5 Reprint ──
  const handleReprintSubmit = async () => {
    if (!reprintReceiptNo.trim()) {
      alert("กรุณาระบุเลขที่ใบรับที่ต้องการพิมพ์ซ้ำ")
      return
    }
    setReprintLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm136/reprint?receipt_no=${reprintReceiptNo.trim()}&year=${reprintYear}&company_code=${companyCode}&branch_code=${branchCode}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success) {
          setActiveVoucher(json)
          setIsReprintModalOpen(false)
          setIsVoucherModalOpen(true)
        }
      } else {
        const err = await res.json()
        alert(err.detail || `ไม่พบข้อมูลใบรับเลขที่ #${reprintReceiptNo}`)
      }
    } catch (e: any) {
      alert(e.message || "ไม่สามารถดึงข้อมูลใบรับได้")
    } finally {
      setReprintLoading(false)
    }
  }

  // ── Global Keyboard Shortcuts (AS/400 Function Keys) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey) {
        // Prevent enter default if not in textarea
        const target = e.target as HTMLElement
        if (target.tagName !== "TEXTAREA" && !isReprintModalOpen && !isVoucherModalOpen && !isAdjustAmountModalOpen && !isVendorLookupOpen) {
          e.preventDefault()
          if (screenStep === "SCRN01") handleSCRN01Submit()
          else if (screenStep === "SCRN02") handleSCRN02Submit()
          else if (screenStep === "SCRN03") handleIssueRV()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (screenStep === "SCRN01") {
          router.push("/purchasing")
        } else if (screenStep === "SCRN02") {
          setScreenStep("SCRN01")
        } else if (screenStep === "SCRN03") {
          setScreenStep("SCRN02")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        setIsReprintModalOpen(true)
      } else if (e.key === "F9") {
        e.preventDefault()
        if (screenStep === "SCRN03") {
          setAdjustAmountInput(String(invoiceAmount))
          setIsAdjustAmountModalOpen(true)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (screenStep === "SCRN03") setScreenStep("SCRN02")
        else if (screenStep === "SCRN02") setScreenStep("SCRN01")
      } else if (e.key === "F2") {
        e.preventDefault()
        if (screenStep === "SCRN02") {
          setIsVendorLookupOpen(true)
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [screenStep, isReprintModalOpen, isVoucherModalOpen, isAdjustAmountModalOpen, isVendorLookupOpen, invoiceAmount, router])

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 font-mono text-xs select-none overflow-hidden">
      
      {/* ─────────────────────────────────────────────────────────────
          TOP AS/400 SYSTEM HEADER BAR
      ───────────────────────────────────────────────────────────── */}
      <div className="bg-slate-950 border-b border-emerald-500/30 px-4 py-2 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-emerald-950/80 text-emerald-400 border border-emerald-500/40 rounded flex items-center gap-1.5 shadow-inner">
            <Wrench className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span className="font-bold text-xs tracking-wider">AS/400 ONLINE</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-emerald-300 tracking-wide drop-shadow-[0_0_8px_rgba(52,211,153,0.4)]">
                Online Select P/O - Issue R.V. (Other)
              </span>
              <Badge variant="outline" className="font-mono text-[10px] bg-emerald-500/10 text-emerald-300 border-emerald-500/40 px-2">
                APM136
              </Badge>
            </div>
            <div className="text-[11px] text-slate-400">
              ระบบจัดซื้อและรับสินค้า · ออกใบรับของค่าพ่นกันสนิม/ล้างรถ (เอกสารใบรับสินค้าอื่นๆ 614)
            </div>
          </div>
        </div>

        {/* System Info Right */}
        <div className="flex items-center gap-4 text-[11px] text-slate-300 bg-slate-900/80 px-3 py-1.5 rounded border border-slate-800">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>งวดบัญชี G/L:</span>
            <strong className="text-emerald-300 font-bold tracking-wider">{periodGL}</strong>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-amber-400" />
            <span>รหัสบริษัท:</span>
            <strong className="text-amber-300 font-bold">{companyCode}</strong>
            <span className="text-slate-400">({branchCode})</span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className={cn(
          "px-4 py-2 text-xs flex items-center justify-between shrink-0 font-sans border-b",
          feedback.type === "success" 
            ? "bg-emerald-950/70 text-emerald-200 border-emerald-700/50" 
            : "bg-rose-950/70 text-rose-200 border-rose-700/50"
        )}>
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-rose-400" />}
            <span className="font-medium">{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MAIN TERMINAL VIEWPORT (SCRN01, SCRN02, or SCRN03)
      ───────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto bg-black p-4 flex flex-col items-center justify-start">
        
        {/* =========================================================
            SCREEN 1: SCRN01 (Image 3 - Initial Parameter Entry)
        ========================================================= */}
        {screenStep === "SCRN01" && (
          <div className="w-full max-w-3xl bg-slate-950 border-2 border-emerald-500/40 rounded-lg p-6 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200 mt-4">
            
            {/* Terminal Screen Header */}
            <div className="border-b border-emerald-500/30 pb-3 flex justify-between items-center text-emerald-400">
              <span className="font-bold text-sm tracking-widest text-emerald-300 uppercase">
                {">>> SCRN01: ตรวจสอบและระบุเงื่อนไขการตัดรับค่าบริการ"}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Period For G/L:</span>
                <span className="bg-slate-900 text-emerald-300 font-bold px-2 py-0.5 rounded border border-emerald-500/30">
                  {periodGL}
                </span>
              </div>
            </div>

            {/* Input Form Fields */}
            <div className="space-y-4 py-2 text-slate-200 text-xs">
              
              {/* Company Code */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Enter : Company Code
                </label>
                <div className="col-span-3 flex items-center gap-2">
                  <Input
                    value={companyCode}
                    onChange={(e) => {
                      const val = e.target.value.slice(0, 2)
                      setCompanyCode(val)
                      const found = companies.find(c => c.code === val)
                      if (found) setCompanyName(found.name)
                    }}
                    maxLength={2}
                    className="w-16 bg-slate-900 border-emerald-500/50 text-emerald-300 font-mono text-center font-bold text-sm focus:ring-1 focus:ring-emerald-400"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const next = companyCode === "99" ? "88" : "99"
                      setCompanyCode(next)
                      const found = companies.find(c => c.code === next)
                      if (found) setCompanyName(found.name)
                    }}
                    className="h-8 text-[11px] bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
                  >
                    สลับ (F2)
                  </Button>
                </div>
                <div className="col-span-6 text-emerald-400 font-bold tracking-wide">
                  {companyName}
                </div>
              </div>

              {/* Branch Code */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Branch Code
                </label>
                <div className="col-span-3 flex items-center gap-2">
                  <Input
                    value={branchCode}
                    onChange={(e) => {
                      const val = e.target.value.slice(0, 2)
                      setBranchCode(val)
                      const found = branches.find(b => b.code === val)
                      if (found) setBranchName(found.name)
                    }}
                    maxLength={2}
                    className="w-16 bg-slate-900 border-emerald-500/50 text-emerald-300 font-mono text-center font-bold text-sm focus:ring-1 focus:ring-emerald-400"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const next = branchCode === "00" ? "01" : branchCode === "01" ? "02" : "00"
                      setBranchCode(next)
                      const found = branches.find(b => b.code === next)
                      if (found) setBranchName(found.name)
                    }}
                    className="h-8 text-[11px] bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
                  >
                    สลับ (F2)
                  </Button>
                </div>
                <div className="col-span-6 text-emerald-400 font-bold tracking-wide">
                  {branchName}
                </div>
              </div>

              {/* Department Code */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Department Code
                </label>
                <div className="col-span-3 flex items-center gap-2">
                  <Input
                    value={departmentCode}
                    onChange={(e) => {
                      const val = e.target.value.slice(0, 2)
                      setDepartmentCode(val)
                      const found = departments.find(d => d.code === val)
                      if (found) setDepartmentName(found.name)
                    }}
                    maxLength={2}
                    className="w-16 bg-slate-900 border-emerald-500/50 text-emerald-300 font-mono text-center font-bold text-sm focus:ring-1 focus:ring-emerald-400"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const next = departmentCode === "01" ? "02" : departmentCode === "02" ? "03" : "01"
                      setDepartmentCode(next)
                      const found = departments.find(d => d.code === next)
                      if (found) setDepartmentName(found.name)
                    }}
                    className="h-8 text-[11px] bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
                  >
                    สลับ (F2)
                  </Button>
                </div>
                <div className="col-span-6 text-emerald-400 font-bold tracking-wide">
                  {departmentName}
                </div>
              </div>

              {/* Type 1 or 2 (Image 3) */}
              <div className="grid grid-cols-12 gap-3 items-start pt-2 border-t border-slate-800">
                <label className="col-span-3 text-right font-medium text-slate-300 pt-2">
                  Type
                </label>
                <div className="col-span-3">
                  <Input
                    value={serviceType}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === "1" || val === "2") setServiceType(val)
                    }}
                    maxLength={1}
                    className="w-16 bg-slate-900 border-emerald-500/50 text-emerald-300 font-mono text-center font-bold text-base focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
                <div className="col-span-6 space-y-1.5 text-xs">
                  <label 
                    onClick={() => setServiceType("1")}
                    className={cn(
                      "flex items-center gap-2 p-2 rounded cursor-pointer border transition-colors",
                      serviceType === "1" 
                        ? "bg-emerald-950/60 border-emerald-500/60 text-emerald-200 font-bold" 
                        : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200"
                    )}
                  >
                    <span className="w-5 text-center font-bold text-amber-400">1</span>
                    <span>( 1 - ค่าพ่นกันสนิม )</span>
                  </label>
                  <label 
                    onClick={() => setServiceType("2")}
                    className={cn(
                      "flex items-center gap-2 p-2 rounded cursor-pointer border transition-colors",
                      serviceType === "2" 
                        ? "bg-emerald-950/60 border-emerald-500/60 text-emerald-200 font-bold" 
                        : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200"
                    )}
                  >
                    <span className="w-5 text-center font-bold text-amber-400">2</span>
                    <span>( 2 - ค่าล้างรถ )</span>
                  </label>
                </div>
              </div>

            </div>

            {/* Screen 1 Footer Actions (Exact as AS/400 Image 3) */}
            <div className="border-t border-emerald-500/30 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Button
                  onClick={handleSCRN01Submit}
                  className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold px-4 h-9 shadow-lg shadow-emerald-900/40"
                >
                  Enter - ทำรายการต่อ (Continue To Process)
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/purchasing")}
                  className="bg-slate-900 border-slate-700 text-slate-300 hover:text-white h-9"
                >
                  F3 - ออกจากโปรแกรม (End Of Job)
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => setIsReprintModalOpen(true)}
                  className="bg-rose-950/40 border-rose-500/50 text-rose-300 hover:bg-rose-900/40 h-9 font-semibold"
                >
                  F5 - พิมพ์ใบรับซ้ำ (Reprint Receipt No...)
                </Button>
              </div>
            </div>

          </div>
        )}

        {/* =========================================================
            SCREEN 2: SCRN02 (Image 2 - Invoice & Receipt Entry)
        ========================================================= */}
        {screenStep === "SCRN02" && (
          <div className="w-full max-w-3xl bg-slate-950 border-2 border-emerald-500/40 rounded-lg p-6 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 duration-200 mt-2">
            
            {/* Top Display Parameters (Locked) */}
            <div className="bg-slate-900/80 border border-slate-800 rounded p-3 grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 w-28">Company Code:</span>
                  <span className="text-red-400 font-bold">{companyCode}</span>
                  <span className="text-slate-300">{companyName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 w-28">Branch Code:</span>
                  <span className="text-red-400 font-bold">{branchCode}</span>
                  <span className="text-slate-300">{branchName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 w-28">Department:</span>
                  <span className="text-red-400 font-bold">{departmentCode}</span>
                  <span className="text-slate-300">{departmentName}</span>
                </div>
              </div>

              <div className="space-y-1 border-l border-slate-800 pl-4">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 w-20">Type:</span>
                  <span className="text-amber-400 font-bold">{serviceType}</span>
                  <span className="text-emerald-400 font-bold">
                    {serviceType === "1" ? "( 1 - ค่าพ่นกันสนิม )" : "( 2 - ค่าล้างรถ )"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
                  <span>Document Code:</span>
                  <Badge variant="outline" className="border-emerald-500/40 text-emerald-300">
                    614 — ใบรับสินค้าอื่นๆ
                  </Badge>
                </div>
              </div>
            </div>

            {/* Input Form Fields (SCRN02 - Image 2) */}
            <div className="space-y-3.5 py-1 text-slate-200 text-xs">
              
              {/* Vendor No. */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Enter : Vendor No.
                </label>
                <div className="col-span-3 flex items-center gap-2">
                  <Input
                    value={vendorCode}
                    onChange={(e) => {
                      const v = e.target.value.slice(0, 5)
                      setVendorCode(v)
                      const found = vendorLookupList.find(x => x.code === v)
                      if (found) setVendorName(found.name)
                    }}
                    maxLength={5}
                    className="w-24 bg-slate-900 border-emerald-500/60 text-emerald-300 font-mono font-bold text-sm text-center"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsVendorLookupOpen(true)}
                    className="h-8 text-[11px] bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
                  >
                    ค้นหา (F2)
                  </Button>
                </div>
                <div className="col-span-6 text-emerald-400 font-bold tracking-wide truncate">
                  {vendorName}
                </div>
              </div>

              {/* Invoice No. */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Invoice No.
                </label>
                <div className="col-span-4">
                  <Input
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value.toUpperCase().slice(0, 15))}
                    maxLength={15}
                    className="w-full bg-slate-900 border-emerald-500/60 text-emerald-300 font-mono font-bold text-sm"
                  />
                </div>
                <span className="col-span-5 text-[11px] text-slate-500">
                  (เลขที่ใบกำกับภาษีของผู้จำหน่าย)
                </span>
              </div>

              {/* Date (Invoice Date) */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Date
                </label>
                <div className="col-span-4">
                  <AS400DatePicker
                    value={invoiceDate}
                    onChange={setInvoiceDate}
                    className="bg-slate-900 border-emerald-500/60 text-emerald-300 font-mono font-bold"
                  />
                </div>
                <span className="col-span-5 text-[11px] text-slate-500">
                  (วันที่ตามใบกำกับภาษี DD/MM/YY)
                </span>
              </div>

              {/* Amount (Invoice Amount before VAT) */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Amount
                </label>
                <div className="col-span-4">
                  <Input
                    type="number"
                    step="0.01"
                    value={invoiceAmount === 0 ? "0" : invoiceAmount}
                    onChange={(e) => setInvoiceAmount(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-slate-900 border-emerald-500/60 text-emerald-300 font-mono font-bold text-sm text-right"
                  />
                </div>
                <span className="col-span-5 text-[11px] text-slate-400 font-mono font-semibold">
                  = {formatCurrency(invoiceAmount)} บาท
                </span>
              </div>

              {/* V.A.T. Amount */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  V.A.T. Amount
                </label>
                <div className="col-span-4 flex items-center gap-2">
                  <Input
                    type="number"
                    step="0.01"
                    value={vatAmount === 0 ? "0" : vatAmount}
                    onChange={(e) => {
                      setIsVatAutoCalculated(false)
                      setVatAmount(parseFloat(e.target.value) || 0)
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-slate-900 border-emerald-500/60 text-emerald-300 font-mono font-bold text-sm text-right"
                  />
                </div>
                <div className="col-span-5 flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 font-mono">
                    ({isVatAutoCalculated ? "7% อัตโนมัติ" : "ปรับเอง"})
                  </span>
                  {!isVatAutoCalculated && (
                    <button 
                      onClick={() => setIsVatAutoCalculated(true)}
                      className="text-[10px] text-emerald-400 underline hover:text-emerald-300"
                    >
                      คืนค่า 7%
                    </button>
                  )}
                </div>
              </div>

              {/* Receipt No. */}
              <div className="grid grid-cols-12 gap-3 items-center pt-2 border-t border-slate-800">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Receipt No.
                </label>
                <div className="col-span-4">
                  <Input
                    type="number"
                    value={receiptNo}
                    onChange={(e) => setReceiptNo(parseInt(e.target.value, 10) || 100001)}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-slate-900 border-emerald-500/60 text-red-400 font-mono font-bold text-sm text-center"
                  />
                </div>
                <span className="col-span-5 text-[11px] text-slate-400">
                  (รันอัตโนมัติตาม BIKNB1 614)
                </span>
              </div>

              {/* Receipt Date */}
              <div className="grid grid-cols-12 gap-3 items-center">
                <label className="col-span-3 text-right font-medium text-slate-300">
                  Receipt Date
                </label>
                <div className="col-span-4">
                  <AS400DatePicker
                    value={receiptDate}
                    onChange={setReceiptDate}
                    className="bg-slate-900 border-emerald-500/60 text-emerald-300 font-mono font-bold"
                  />
                </div>
                <span className="col-span-5 text-[11px] text-slate-400">
                  (DD/MM/YY)
                </span>
              </div>

            </div>

            {/* Confirmation Banner (SCRN05 - Image 2) */}
            <div className="bg-amber-950/40 border border-amber-500/40 rounded p-2.5 text-center text-amber-300 font-bold text-xs tracking-wider animate-pulse">
              ** ยืนยันการบันทึกข้อมูล (โปรดกด..Enter) **
            </div>

            {/* Screen 2 Footer Actions */}
            <div className="border-t border-emerald-500/30 pt-4 flex items-center justify-between gap-3 text-xs">
              <Button
                onClick={handleSCRN02Submit}
                className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold px-4 h-9 shadow-lg shadow-emerald-900/40"
              >
                Enter - ยืนยันและทำรายการต่อ (Accept And Continue To Process)
              </Button>

              <Button
                variant="outline"
                onClick={() => setScreenStep("SCRN01")}
                className="bg-slate-900 border-slate-700 text-slate-300 hover:text-white h-9"
              >
                F12 - ย้อนกลับไปแก้ไขข้อมูลเริ่มต้น (Return To Edit Input Data)
              </Button>
            </div>

          </div>
        )}

        {/* =========================================================
            SCREEN 3: CTL03 / SFL03 / SCRN03 (Images 4 & 5 - Subfile PO Selection)
        ========================================================= */}
        {screenStep === "SCRN03" && (
          <div className="w-full max-w-5xl bg-slate-950 border-2 border-emerald-500/40 rounded-lg shadow-2xl flex flex-col h-[78vh] overflow-hidden animate-in fade-in duration-200 mt-1">
            
            {/* Subfile Screen Top Header (Exact AS/400 Header from Images 4 & 5) */}
            <div className="bg-slate-900/95 border-b border-emerald-500/30 p-3 shrink-0">
              <div className="grid grid-cols-12 gap-3 text-xs">
                
                {/* Left Header info */}
                <div className="col-span-7 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Document Code</span>
                    <span className="text-emerald-300 font-bold">614</span>
                    <span className="text-emerald-400 font-bold">เอกสารใบรับสินค้าอื่นๆ</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Vendor No.</span>
                    <span className="text-emerald-300 font-bold">{vendorCode}</span>
                    <span className="text-slate-200 font-semibold">{vendorName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Acc. Type:</span>
                    <span className="text-amber-300 font-bold">{companyCode}-{departmentCode}</span>
                    <span className="text-slate-300">{departmentName}</span>
                  </div>
                </div>

                {/* Right Header info */}
                <div className="col-span-5 space-y-1 border-l border-slate-800 pl-4 text-right">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Receipt No.</span>
                    <span className="text-red-400 font-bold font-mono text-sm">{receiptNo}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Date</span>
                    <span className="text-emerald-300 font-bold font-mono">{receiptDate}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Amount</span>
                    <span className="text-emerald-300 font-bold font-mono text-sm">{formatCurrency(invoiceAmount)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">V.A.T. Amount</span>
                    <span className="text-emerald-300 font-bold font-mono">{formatCurrency(vatAmount)}</span>
                  </div>
                </div>

              </div>
            </div>

            {/* Subfile Table Grid (SFL03 - Images 4 & 5) */}
            <div className="flex-1 overflow-auto bg-black p-1">
              <Table className="w-full text-xs font-mono">
                <TableHeader className="bg-slate-900 border-b border-emerald-500/40 sticky top-0 z-10">
                  <TableRow className="border-emerald-500/30 hover:bg-transparent">
                    <TableHead className="w-12 text-center text-emerald-400 font-bold p-2">
                      S
                    </TableHead>
                    <TableHead className="w-24 text-left text-emerald-400 font-bold p-2">
                      {"<-- Purchase"} <br /> No.
                    </TableHead>
                    <TableHead className="w-24 text-left text-emerald-400 font-bold p-2">
                      {"--->"} <br /> Date
                    </TableHead>
                    <TableHead className="w-28 text-left text-emerald-400 font-bold p-2">
                      Product <br /> Code
                    </TableHead>
                    <TableHead className="text-left text-emerald-400 font-bold p-2">
                      Chassie
                    </TableHead>
                    <TableHead className="w-28 text-left text-emerald-400 font-bold p-2">
                      Engine
                    </TableHead>
                    <TableHead className="w-28 text-right text-emerald-400 font-bold p-2">
                      Unit Cost
                    </TableHead>
                    <TableHead className="w-16 text-center text-emerald-400 font-bold p-2">
                      Whs
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {loadingOrders ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-400" />
                        กำลังโหลดรายการใบสั่งซื้อจากระบบ (iszdta.BIKOM3)...
                      </TableCell>
                    </TableRow>
                  ) : subfileOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-12 text-slate-500">
                        ไม่พบรายการสั่งซื้อค้างตัดรับสำหรับผู้จำหน่าย {vendorCode} ({vendorName})
                      </TableCell>
                    </TableRow>
                  ) : (
                    subfileOrders.map((item, idx) => {
                      const isSelected = !!selectedRRNs[item.po_no]
                      return (
                        <TableRow
                          key={`${item.po_no}-${item.seq_no}`}
                          onDoubleClick={() => toggleSelectRow(item.po_no)}
                          className={cn(
                            "cursor-pointer border-b border-slate-900 transition-colors select-none",
                            isSelected 
                              ? "bg-emerald-950/70 text-emerald-100 hover:bg-emerald-950/90 font-bold" 
                              : "text-slate-300 hover:bg-slate-900/60"
                          )}
                        >
                          {/* S Option Input */}
                          <TableCell className="text-center p-1.5">
                            <Input
                              type="text"
                              value={isSelected ? "1" : ""}
                              onChange={(e) => {
                                const v = e.target.value
                                setSelectedRRNs(prev => ({ ...prev, [item.po_no]: v === "1" || v === "/" }))
                              }}
                              onClick={(e) => e.stopPropagation()}
                              maxLength={1}
                              className={cn(
                                "w-7 h-6 p-0 text-center font-bold text-xs bg-slate-900 border",
                                isSelected ? "border-emerald-400 text-emerald-300 bg-emerald-950" : "border-slate-700 text-slate-400"
                              )}
                            />
                          </TableCell>

                          {/* Purchase No. */}
                          <TableCell className="p-2 font-mono font-bold text-slate-200">
                            {item.po_no_display}
                          </TableCell>

                          {/* Date */}
                          <TableCell className="p-2 font-mono text-slate-300">
                            {item.po_date_formatted}
                          </TableCell>

                          {/* Product Code */}
                          <TableCell className="p-2 font-mono text-amber-300">
                            {item.product_code}
                          </TableCell>

                          {/* Chassie */}
                          <TableCell className="p-2 font-mono text-cyan-300 font-bold">
                            {item.chassis_no}
                          </TableCell>

                          {/* Engine */}
                          <TableCell className="p-2 font-mono text-slate-300">
                            {item.engine_no || "-"}
                          </TableCell>

                          {/* Unit Cost */}
                          <TableCell className="p-2 font-mono text-right text-emerald-300 font-bold">
                            {formatCurrency(item.unit_cost)}
                          </TableCell>

                          {/* Whs */}
                          <TableCell className="p-2 font-mono text-center text-slate-400">
                            {item.whs}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Subfile Bottom Summary (SCRN03 - Images 4 & 5) */}
            <div className="bg-slate-900/95 border-t border-emerald-500/30 p-3 shrink-0 space-y-3">
              
              {/* Calculations Box */}
              <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-950 border border-slate-800 p-2.5 rounded">
                
                <div className="flex items-center gap-6">
                  {/* R.V. Amount */}
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 font-medium">R.V. Amount</span>
                    <span className="bg-slate-900 text-emerald-300 font-bold font-mono px-3 py-1 rounded border border-emerald-500/30 text-sm">
                      {formatCurrency(invoiceAmount)}
                    </span>
                  </div>

                  {/* Cost Amount */}
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 font-medium">Cost Amount</span>
                    <span className="bg-slate-900 text-cyan-300 font-bold font-mono px-3 py-1 rounded border border-cyan-500/30 text-sm">
                      {formatCurrency(costAmountSum)}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ({selectedCount} คัน)
                    </span>
                  </div>
                </div>

                {/* Balance Left (Highlight in Magenta / Pink per Image 4) */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-300 font-medium">Balance Left</span>
                  <div className={cn(
                    "px-4 py-1 rounded text-sm font-bold font-mono shadow transition-all",
                    balanceLeft !== 0 
                      ? "bg-fuchsia-600 text-white shadow-fuchsia-900/50 animate-pulse ring-2 ring-fuchsia-400"
                      : "bg-emerald-600 text-slate-950 font-extrabold ring-2 ring-emerald-400"
                  )}>
                    {formatCurrency(balanceLeft)}
                  </div>
                  {balanceLeft === 0 && (
                    <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> ตรงกันพอดี
                    </span>
                  )}
                </div>

              </div>

              {/* Function Keys Actions Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleIssueRV}
                    disabled={submitting || selectedCount === 0}
                    className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold px-4 h-9 shadow-lg shadow-emerald-900/40"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin mr-1.5" />
                        กำลังบันทึกตรวจรับ...
                      </>
                    ) : (
                      "Enter - ออกใบรับของ (Accept And Continue To Process)"
                    )}
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => setScreenStep("SCRN02")}
                    className="bg-slate-900 border-slate-700 text-slate-300 hover:text-white h-9"
                  >
                    F12 - ย้อนกลับไปเลือกตัวเลือกใหม่ (Return To Select New Option)
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setAdjustAmountInput(String(invoiceAmount))
                      setIsAdjustAmountModalOpen(true)
                    }}
                    className="bg-purple-950/40 border-purple-500/50 text-purple-300 hover:bg-purple-900/40 h-9 font-semibold"
                  >
                    F09 - ปรับยอดเงิน (Adjust Amount)
                  </Button>

                  <Button
                    variant="ghost"
                    onClick={handleSelectAllRows}
                    className="text-slate-400 hover:text-white text-[11px]"
                  >
                    {subfileOrders.every(o => selectedRRNs[o.po_no]) ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}
                  </Button>
                </div>
              </div>

            </div>

          </div>
        )}

      </div>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: F5 REPRINT RECEIPT NO (Reprint Document 614)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isReprintModalOpen} onOpenChange={setIsReprintModalOpen}>
        <DialogContent className="max-w-md bg-slate-950 border border-emerald-500/40 text-slate-100 font-mono text-xs">
          <DialogHeader>
            <DialogTitle className="text-emerald-300 flex items-center gap-2 text-sm font-bold">
              <Printer className="w-4 h-4 text-emerald-400" />
              พิมพ์ใบรับซ้ำ (Reprint Receipt No...) — APM136 / F5
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="flex items-center gap-3">
              <label className="w-24 text-right text-slate-400">ปีบัญชี (YY):</label>
              <Input
                type="number"
                value={reprintYear}
                onChange={(e) => setReprintYear(parseInt(e.target.value, 10) || 26)}
                className="w-20 bg-slate-900 border-slate-700 text-center font-bold text-emerald-300"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="w-24 text-right text-slate-400">เลขที่ใบรับ (R.V.):</label>
              <Input
                type="number"
                placeholder="เช่น 100001"
                value={reprintReceiptNo}
                onChange={(e) => setReprintReceiptNo(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleReprintSubmit() }}
                className="flex-1 bg-slate-900 border-emerald-500/50 font-bold text-red-400 text-base"
              />
            </div>
            <div className="text-[11px] text-slate-500 pl-28">
              พิมพ์ซ้ำเอกสารใบรับสินค้าอื่นๆ (Doc Code 614) จากระบบ
            </div>
          </div>

          <DialogFooter className="border-t border-slate-800 pt-3">
            <Button
              variant="outline"
              onClick={() => setIsReprintModalOpen(false)}
              className="bg-slate-900 border-slate-700 text-slate-400"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={handleReprintSubmit}
              disabled={reprintLoading || !reprintReceiptNo}
              className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold"
            >
              {reprintLoading ? "กำลังค้นหา..." : "ค้นหาและพิมพ์ใบรับ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: F09 ADJUST AMOUNT (Change Target R.V. Amount)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isAdjustAmountModalOpen} onOpenChange={setIsAdjustAmountModalOpen}>
        <DialogContent className="max-w-md bg-slate-950 border border-purple-500/40 text-slate-100 font-mono text-xs">
          <DialogHeader>
            <DialogTitle className="text-purple-300 flex items-center gap-2 text-sm font-bold">
              <Sparkles className="w-4 h-4 text-purple-400" />
              ปรับยอดเงินใบกำกับภาษี (F09 - Adjust Amount)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="text-slate-400 text-xs">
              ปรับปรุงยอดเงินใบกำกับ (R.V. Amount) เพื่อให้สอดคล้องกับยอดต้นทุนของรายการที่เลือก:
            </div>

            <div className="flex items-center gap-3">
              <label className="w-28 text-right text-slate-400">ยอดเงินใหม่:</label>
              <Input
                type="number"
                step="0.01"
                value={adjustAmountInput}
                onChange={(e) => setAdjustAmountInput(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="flex-1 bg-slate-900 border-purple-500/50 font-bold text-purple-300 text-right text-base"
              />
            </div>

            <div className="flex justify-end gap-2 text-[11px]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAdjustAmountInput(String(costAmountSum))}
                className="bg-slate-900 border-slate-700 text-slate-300 text-[11px]"
              >
                ใส่ยอดตามต้นทุนที่เลือก ({formatCurrency(costAmountSum)})
              </Button>
            </div>
          </div>

          <DialogFooter className="border-t border-slate-800 pt-3">
            <Button
              variant="outline"
              onClick={() => setIsAdjustAmountModalOpen(false)}
              className="bg-slate-900 border-slate-700 text-slate-400"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={() => {
                const val = parseFloat(adjustAmountInput) || 0
                setInvoiceAmount(val)
                setIsAdjustAmountModalOpen(false)
              }}
              className="bg-purple-600 hover:bg-purple-500 text-white font-bold"
            >
              ตกลงปรับยอด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: F2 VENDOR LOOKUP MODAL
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVendorLookupOpen} onOpenChange={setIsVendorLookupOpen}>
        <DialogContent className="max-w-lg bg-slate-950 border border-slate-800 text-slate-100 font-sans text-xs">
          <DialogHeader>
            <DialogTitle className="text-emerald-300 flex items-center gap-2 text-sm font-bold">
              <Search className="w-4 h-4 text-emerald-400" />
              ค้นหารหัสผู้จำหน่าย / เจ้าหนี้ (BIKVM1)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="flex items-center gap-2">
              <Input
                placeholder="พิมพ์ค้นหารหัส หรือ ชื่อผู้จำหน่าย..."
                value={vendorLookupSearch}
                onChange={(e) => setVendorLookupSearch(e.target.value)}
                className="bg-slate-900 border-slate-700 text-slate-200 text-xs"
              />
            </div>

            <div className="max-h-60 overflow-auto border border-slate-800 rounded">
              <Table className="text-xs">
                <TableHeader className="bg-slate-900">
                  <TableRow className="border-slate-800">
                    <TableHead className="w-24 text-emerald-400 font-bold">รหัส</TableHead>
                    <TableHead className="text-emerald-400 font-bold">ชื่อผู้จำหน่าย</TableHead>
                    <TableHead className="w-16 text-center text-emerald-400 font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorLookupList
                    .filter(v => 
                      v.code.toLowerCase().includes(vendorLookupSearch.toLowerCase()) ||
                      v.name.toLowerCase().includes(vendorLookupSearch.toLowerCase())
                    )
                    .map(v => (
                      <TableRow 
                        key={v.code} 
                        className="border-slate-800 hover:bg-slate-900/60 cursor-pointer"
                        onClick={() => {
                          setVendorCode(v.code)
                          setVendorName(v.name)
                          setIsVendorLookupOpen(false)
                        }}
                      >
                        <TableCell className="font-mono font-bold text-amber-300">{v.code}</TableCell>
                        <TableCell className="text-slate-200">{v.name}</TableCell>
                        <TableCell className="text-center">
                          <Button size="sm" variant="ghost" className="h-6 text-xs text-emerald-400 hover:text-emerald-300">
                            เลือก
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="border-t border-slate-800 pt-3">
            <Button
              variant="outline"
              onClick={() => setIsVendorLookupOpen(false)}
              className="bg-slate-900 border-slate-700 text-slate-400"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: VOUCHER PRINT PREVIEW (Document Code 614)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isVoucherModalOpen} onOpenChange={setIsVoucherModalOpen}>
        <DialogContent className="max-w-4xl bg-white text-slate-900 font-sans p-8 print:p-0 max-h-[90vh] overflow-auto">
          {activeVoucher && (
            <div className="space-y-6">
              
              {/* Official Document Header */}
              <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                    บริษัท ระยองอีซูซุเซลส์ จำกัด
                  </h1>
                  <p className="text-xs text-slate-600">
                    สำนักงานใหญ่: 99 หมู่ 3 ต.เนินพระ อ.เมือง จ.ระยอง 21000
                  </p>
                  <div className="mt-2 inline-block px-3 py-1 bg-slate-100 border border-slate-300 rounded font-bold text-sm">
                    ใบรับสินค้าอื่นๆ (Doc Code: 614)
                  </div>
                </div>

                <div className="text-right space-y-1 text-xs">
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-slate-500 font-medium">เลขที่ใบรับ:</span>
                    <strong className="text-red-700 font-mono text-base font-bold">
                      #{activeVoucher.receipt_no}
                    </strong>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-slate-500 font-medium">วันที่รับ:</span>
                    <strong className="font-mono font-bold">{activeVoucher.receipt_date_formatted}</strong>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-slate-500 font-medium">แผนก:</span>
                    <span>{departmentName} ({activeVoucher.department_code})</span>
                  </div>
                </div>
              </div>

              {/* Vendor & Invoice Info Grid */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                <div className="space-y-1">
                  <div className="text-slate-500 font-medium">ผู้จำหน่าย / ผู้ให้บริการ:</div>
                  <div className="font-bold text-slate-900 text-sm">
                    {activeVoucher.vendor_name} ({activeVoucher.vendor_code})
                  </div>
                  <div className="text-slate-600">
                    ประเภทรายการ: {serviceType === "1" ? "ค่าพ่นกันสนิม" : "ค่าล้างรถ"}
                  </div>
                </div>

                <div className="space-y-1 text-right">
                  <div>
                    <span className="text-slate-500">เลขที่ใบกำกับภาษี: </span>
                    <strong className="font-mono text-slate-900 font-bold">{activeVoucher.invoice_no}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่ใบกำกับภาษี: </span>
                    <strong className="font-mono text-slate-900">{activeVoucher.invoice_date_formatted}</strong>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <Table className="text-xs">
                  <TableHeader className="bg-slate-100 text-slate-800">
                    <TableRow className="border-slate-300">
                      <TableHead className="w-10 text-center font-bold">#</TableHead>
                      <TableHead className="w-24 font-bold">เลขที่ PO</TableHead>
                      <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                      <TableHead className="font-bold">เลขคัสซี (Chassis No.)</TableHead>
                      <TableHead className="w-28 font-bold">เลขเครื่องยนต์</TableHead>
                      <TableHead className="w-16 text-center font-bold">คลัง</TableHead>
                      <TableHead className="w-28 text-right font-bold">ต้นทุน/คัน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeVoucher.items.map((itm, i) => (
                      <TableRow key={itm.seq_no} className="border-slate-200">
                        <TableCell className="text-center font-mono">{i + 1}</TableCell>
                        <TableCell className="font-mono font-bold">{itm.po_no_display}</TableCell>
                        <TableCell className="font-mono">{itm.product_code}</TableCell>
                        <TableCell className="font-mono font-bold text-slate-900">{itm.chassis_no}</TableCell>
                        <TableCell className="font-mono text-slate-600">{itm.engine_no || "-"}</TableCell>
                        <TableCell className="text-center font-mono">{itm.whs}</TableCell>
                        <TableCell className="text-right font-mono font-bold">{formatCurrency(itm.unit_cost)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Summary & Totals */}
              <div className="grid grid-cols-12 gap-4 items-start">
                <div className="col-span-7 bg-slate-50 p-3 rounded border border-slate-200 text-xs space-y-1">
                  <div className="text-slate-500 font-medium">จำนวนเงินตัวอักษร:</div>
                  <div className="font-bold text-slate-900">
                    ({thaiBahtText(activeVoucher.net_amount)})
                  </div>
                </div>

                <div className="col-span-5 space-y-1 text-xs text-right">
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">มูลค่ารวมก่อนภาษี:</span>
                    <strong className="font-mono">{formatCurrency(activeVoucher.total_cost)}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">ภาษีมูลค่าเพิ่ม (7%):</span>
                    <strong className="font-mono">{formatCurrency(activeVoucher.vat_amount)}</strong>
                  </div>
                  <div className="flex justify-between py-1.5 text-sm font-bold text-slate-900">
                    <span>ยอดรวมทั้งสิ้นสุทธิ:</span>
                    <strong className="font-mono text-base text-red-700">{formatCurrency(activeVoucher.net_amount)}</strong>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-600 border-t border-slate-300">
                <div className="space-y-6">
                  <div>ผู้จัดทำ / ผู้ตรวจรับ</div>
                  <div className="border-b border-slate-400 w-36 mx-auto"></div>
                  <div>(................................................)</div>
                </div>
                <div className="space-y-6">
                  <div>ผู้ตรวจสอบสินค้า / คลัง</div>
                  <div className="border-b border-slate-400 w-36 mx-auto"></div>
                  <div>(................................................)</div>
                </div>
                <div className="space-y-6">
                  <div>ผู้อนุมัติการรับ</div>
                  <div className="border-b border-slate-400 w-36 mx-auto"></div>
                  <div>(................................................)</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 print:hidden">
                <Button
                  variant="outline"
                  onClick={() => setIsVoucherModalOpen(false)}
                >
                  ปิดหน้าต่าง
                </Button>
                <Button
                  onClick={() => window.print()}
                  className="bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  พิมพ์เอกสารใบรับ (Print)
                </Button>
              </div>

            </div>
          )}
        </DialogContent>
      </Dialog>

    </div>
  )
}
