"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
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
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  Car,
  FileText,
  DollarSign,
  CheckCircle2,
  Calendar,
  Building2,
  CreditCard,
  Eye,
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToExcel } from "@/lib/report-exporter"

interface RefundItem {
  doc_no: string
  doc_code: string
  customer_code: string
  customer_name: string
  refund_date: string
  amount: number
  balance_amount: number
  payment_type: string
  bank_code: string
  cheque_no: string
  chassis_no: string
  engine_no: string
  red_plate_no: string
  adv_pay_no: string
  status: string
}

interface PendingAdvanceItem {
  adv_no: string
  adv_date: string
  customer_code: string
  customer_name: string
  chassis_no: string
  engine_no: string
  amount: number
  order_no: string
  deposit_ref_no: string
}

const PAGE_SIZE = 10

// Isolated iframe print helper that guarantees NO blank pages and NO clipped content
const printHtmlContent = (
  htmlContent: string,
  title: string = "พิมพ์รายงาน",
  orientation: "portrait" | "landscape" = "landscape"
) => {
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.left = "-9999px"
  iframe.style.top = "-9999px"
  iframe.style.width = orientation === "landscape" ? "1123px" : "794px"
  iframe.style.height = orientation === "landscape" ? "794px" : "1123px"
  iframe.style.border = "0"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${title}</title>
        <meta charset="utf-8" />
        <style>
          @page {
            size: A4 ${orientation};
            margin: 8mm 10mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 10px;
            font-size: 11px;
            background: #fff;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
          }
          th, td {
            border: 1px solid #475569;
            padding: 5px 8px;
          }
          th {
            background-color: #f1f5f9 !important;
            font-weight: bold;
            color: #0f172a;
          }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
          .font-bold { font-weight: bold; }
          .header-box { text-align: center; margin-bottom: 12px; }
          .header-title { font-size: 16px; font-weight: bold; margin: 0; color: #000; }
          .header-sub { font-size: 13px; font-weight: 600; margin: 3px 0; color: #1e293b; }
          .header-meta { font-size: 11px; color: #475569; }
          .signatures { margin-top: 35px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center; page-break-inside: avoid; }
          .sig-line { border-bottom: 1px solid #475569; height: 35px; margin-bottom: 5px; }
        </style>
      </head>
      <body>
        ${htmlContent}
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    setTimeout(() => {
      try {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      } catch (e) {
        // ignore
      }
    }, 60000)
  }, 500)
}

export default function RPM230CPage() {
  const router = useRouter()

  // Data state
  const [items, setItems] = useState<RefundItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)

  // Filters
  const [search, setSearch] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [paymentTypeFilter, setPaymentTypeFilter] = useState("ALL")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [page, setPage] = useState(1)

  // New Refund Modal state
  const [openModal, setOpenModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [pendingAdvances, setPendingAdvances] = useState<PendingAdvanceItem[]>([])
  const [loadingAdvances, setLoadingAdvances] = useState(false)

  // Form Fields
  const [selectedAdvNo, setSelectedAdvNo] = useState("")
  const [customerCode, setCustomerCode] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [chassisNo, setChassisNo] = useState("")
  const [engineNo, setEngineNo] = useState("")
  const [redPlateNo, setRedPlateNo] = useState("")
  const [refundDate, setRefundDate] = useState("08/01/26")
  const [amount, setAmount] = useState<number>(3000)
  const [paymentType, setPaymentType] = useState("L")
  const [bankCode, setBankCode] = useState("SSR")
  const [chequeNo, setChequeNo] = useState("")
  const [depositRefNo, setDepositRefNo] = useState("")
  const [remarks, setRemarks] = useState("")

  // Voucher Preview Modal state
  const [openVoucherModal, setOpenVoucherModal] = useState(false)
  const [voucherData, setVoucherData] = useState<RefundItem | null>(null)

  // Report Print Preview Modal state
  const [openReportModal, setOpenReportModal] = useState(false)

  // Fetch Refunds
  const fetchRefunds = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      q.set("limit", "500")

      const res = await fetch(`/api/v1/red-plates/refunds?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } catch (err) {
      console.error("Error fetching refunds:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [search, fromDate, toDate])

  // Fetch Pending Advances for Modal
  const fetchPendingAdvances = async () => {
    setLoadingAdvances(true)
    try {
      const res = await fetch("/api/v1/red-plates/pending-advances?limit=100")
      if (res.ok) {
        const data = await res.json()
        setPendingAdvances(data.items || [])
      }
    } catch (err) {
      console.error("Error fetching pending advances:", err)
    } finally {
      setLoadingAdvances(false)
    }
  }

  useEffect(() => {
    fetchRefunds()
  }, [fetchRefunds])

  // Filtered Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (paymentTypeFilter !== "ALL" && item.payment_type !== paymentTypeFilter) return false
      if (bankFilter !== "ALL" && item.bank_code !== bankFilter) return false
      return true
    })
  }, [items, paymentTypeFilter, bankFilter])

  // Summary
  const totalCount = filteredItems.length
  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, curr) => acc + (curr.amount || 0), 0)
  }, [filteredItems])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // Open Add Modal
  const handleOpenAdd = () => {
    setSelectedAdvNo("")
    setCustomerCode("")
    setCustomerName("")
    setChassisNo("")
    setEngineNo("")
    setRedPlateNo("")
    setRefundDate("08/01/26")
    setAmount(3000)
    setPaymentType("L")
    setBankCode("SSR")
    setChequeNo("")
    setDepositRefNo("")
    setRemarks("")
    fetchPendingAdvances()
    setOpenModal(true)
  }

  // Handle Select Pending Advance
  const handleSelectAdvance = (advNo: string) => {
    setSelectedAdvNo(advNo)
    const found = pendingAdvances.find((p) => p.adv_no === advNo)
    if (found) {
      setCustomerCode(found.customer_code)
      setCustomerName(found.customer_name || `ลูกค้าทั่วไป (${found.customer_code})`)
      setChassisNo(found.chassis_no)
      setEngineNo(found.engine_no)
      setAmount(found.amount || 3000)
      setDepositRefNo(found.deposit_ref_no || "")
      setRedPlateNo("")
    }
  }

  // Submit Save Refund
  const handleSaveRefund = async () => {
    if (!customerCode.trim()) {
      alert("กรุณาระบุหรือเลือกรหัสลูกค้า")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/red-plates/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: "99",
          branch_code: "00",
          customer_code: customerCode.trim(),
          customer_name: customerName.trim() || undefined,
          refund_date: refundDate.trim() || undefined,
          amount: Number(amount) || 0,
          chassis_no: chassisNo.trim(),
          engine_no: engineNo.trim(),
          red_plate_no: redPlateNo.trim(),
          adv_pay_no: selectedAdvNo.trim(),
          payment_type: paymentType,
          bank_code: bankCode.trim(),
          cheque_no: chequeNo.trim() || null,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกคืนเงินทดรองจ่ายสำเร็จ")
        setOpenModal(false)
        fetchRefunds()
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // Open Voucher Preview
  const handleOpenVoucherPreview = (item: RefundItem) => {
    setVoucherData(item)
    setOpenVoucherModal(true)
  }

  // Generate Report HTML for Clean Printing
  const generateReportHtml = () => {
    return `
      <div class="header-box">
        <h2 class="header-title">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
        <h3 class="header-sub">รายงานการคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM230 / RPR230P)</h3>
        <div class="header-meta">
          <span>ช่วงวันที่: ${fromDate || "ทั้งหมด"} ถึง ${toDate || "ปัจจุบัน"}</span>
          <span style="margin-left: 20px;">วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")}</span>
          <span style="margin-left: 20px;">จำนวนรวม: ${filteredItems.length} คัน</span>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width: 40px;" class="text-center">#</th>
            <th style="width: 80px;" class="text-center">เลขที่ใบคืน</th>
            <th style="width: 80px;" class="text-center">รหัสลูกค้า</th>
            <th>ชื่อลูกค้า</th>
            <th style="width: 150px;" class="text-center">เลขตัวถัง (คัสซี)</th>
            <th style="width: 80px;" class="text-center">เลขเครื่อง</th>
            <th style="width: 80px;" class="text-center">ป้ายแดง</th>
            <th style="width: 80px;" class="text-center">วันที่คืน</th>
            <th style="width: 90px;" class="text-right">จำนวนเงินคืน</th>
            <th style="width: 60px;" class="text-center">วิธีชำระ</th>
            <th style="width: 60px;" class="text-center">ธนาคาร</th>
            <th style="width: 90px;" class="text-center">สถานะ</th>
          </tr>
        </thead>
        <tbody>
          ${filteredItems
            .map(
              (item, idx) => `
            <tr>
              <td class="text-center font-mono">${idx + 1}</td>
              <td class="text-center font-mono font-bold">${item.doc_no}</td>
              <td class="text-center font-mono">${item.customer_code}</td>
              <td>${item.customer_name}</td>
              <td class="text-center font-mono">${item.chassis_no}</td>
              <td class="text-center font-mono">${item.engine_no}</td>
              <td class="text-center font-mono font-bold">${item.red_plate_no}</td>
              <td class="text-center font-mono">${item.refund_date}</td>
              <td class="text-right font-mono font-bold">${formatCurrency(item.amount)}</td>
              <td class="text-center">${item.payment_type}</td>
              <td class="text-center font-mono">${item.bank_code}</td>
              <td class="text-center">${item.status}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
        <tfoot>
          <tr style="background-color: #f8fafc; font-weight: bold;">
            <td colspan="8" class="text-right">ยอดรวมสุทธิทั้งสิ้น (${filteredItems.length} คัน):</td>
            <td class="text-right font-mono font-bold" style="color: #b91c1c;">฿${formatCurrency(totalAmount)}</td>
            <td colspan="3"></td>
          </tr>
        </tfoot>
      </table>
      <div class="signatures">
        <div>
          <div class="sig-line"></div>
          <p>ผู้จัดทำรายงาน</p>
        </div>
        <div>
          <div class="sig-line"></div>
          <p>ผู้ตรวจสอบ</p>
        </div>
        <div>
          <div class="sig-line"></div>
          <p>สมุห์บัญชี</p>
        </div>
        <div>
          <div class="sig-line"></div>
          <p>ผู้จัดการฝ่ายการเงิน</p>
        </div>
      </div>
    `
  }

  // Trigger Print Report Directly via isolated iframe
  const handlePrintReport = () => {
    printHtmlContent(generateReportHtml(), "รายงานการคืนเงินทดรองจ่าย_เงินมัดจำป้ายแดง", "landscape")
  }

  // Generate Voucher HTML for Clean Printing
  const generateVoucherHtml = (voucher: RefundItem) => {
    return `
      <div style="max-width: 700px; margin: 0 auto;">
        <div class="header-box">
          <h2 class="header-title">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
          <h3 class="header-sub">ใบสำคัญจ่ายคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง</h3>
          <div class="header-meta">REFUND OF RED PLATE ADVANCE PAYMENT VOUCHER (RPM231 / RPR230P)</div>
        </div>
        <div style="display: flex; justify-content: space-between; background: #f8fafc; padding: 10px; border: 1px solid #cbd5e1; border-radius: 4px; margin-bottom: 12px;">
          <div>
            <p style="margin: 3px 0;"><strong>เลขที่ใบสำคัญ:</strong> <span class="font-mono font-bold" style="color: #1d4ed8;">${voucher.doc_no}</span></p>
            <p style="margin: 3px 0;"><strong>วันที่ทำรายการ:</strong> <span class="font-mono">${voucher.refund_date}</span></p>
            <p style="margin: 3px 0;"><strong>อ้างอิงใบเบิกทดรอง:</strong> <span class="font-mono">#${voucher.adv_pay_no}</span></p>
          </div>
          <div style="text-align: right;">
            <p style="margin: 3px 0;"><strong>วิธีชำระ:</strong> <span>${voucher.payment_type === "L" ? "เงินสด" : voucher.payment_type === "C" ? "เช็คธนาคาร" : "เงินโอน"}</span></p>
            <p style="margin: 3px 0;"><strong>ธนาคาร:</strong> <span class="font-mono">${voucher.bank_code}</span></p>
            <p style="margin: 3px 0;"><strong>สถานะ:</strong> <span style="color: #047857; font-weight: bold;">${voucher.status}</span></p>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 40px;" class="text-center">#</th>
              <th>รายการคืนเงินมัดจำป้ายแดง</th>
              <th style="width: 150px;" class="text-center">เลขตัวถัง (คัสซี)</th>
              <th style="width: 80px;" class="text-center">เลขเครื่อง</th>
              <th style="width: 80px;" class="text-center">ป้ายแดง</th>
              <th style="width: 100px;" class="text-right">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="text-center font-mono">1</td>
              <td>
                <div class="font-bold">${voucher.customer_name}</div>
                <div style="font-size: 10px; color: #64748b;">รหัสลูกค้า: ${voucher.customer_code}</div>
              </td>
              <td class="text-center font-mono">${voucher.chassis_no}</td>
              <td class="text-center font-mono">${voucher.engine_no}</td>
              <td class="text-center font-mono font-bold" style="color: #b91c1c;">${voucher.red_plate_no}</td>
              <td class="text-right font-mono font-bold">${formatCurrency(voucher.amount)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="background: #f8fafc; font-weight: bold;">
              <td colspan="5" class="text-right">ยอดเงินรวมสุทธิทั้งสิ้น:</td>
              <td class="text-right font-mono" style="color: #b91c1c; font-size: 13px;">฿${formatCurrency(voucher.amount)}</td>
            </tr>
          </tfoot>
        </table>
        <div style="margin-top: 15px; padding: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 10px; font-family: monospace;">
          <strong>การบันทึกบัญชีแยกประเภท (GL Journal 424):</strong><br/>
          Dr. ลูกหนี้เงินทดรองจ่ายมัดจำป้ายแดง (113-200) ${formatCurrency(voucher.amount)} บาท<br/>
          Cr. เงินสด / เงินฝากธนาคาร (${voucher.bank_code}) (111-100) ${formatCurrency(voucher.amount)} บาท
        </div>
        <div class="signatures">
          <div>
            <div class="sig-line"></div>
            <p>ผู้จัดทำเอกสาร</p>
          </div>
          <div>
            <div class="sig-line"></div>
            <p>ผู้ตรวจสอบ</p>
          </div>
          <div>
            <div class="sig-line"></div>
            <p>ผู้มีอำนาจลงนาม</p>
          </div>
          <div>
            <div class="sig-line"></div>
            <p>ผู้รับเงิน / ผู้รับมอบ</p>
          </div>
        </div>
      </div>
    `
  }

  // Trigger Print Voucher Directly via isolated iframe
  const handlePrintVoucher = (voucher: RefundItem) => {
    printHtmlContent(generateVoucherHtml(voucher), `ใบสำคัญจ่าย_${voucher.doc_no}`, "portrait")
  }

  // Export Excel
  const handleExportExcel = () => {
    if (filteredItems.length === 0) return
    exportReportToExcel({
      reportCode: "RPM230C",
      reportTitle: "รายงานคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM230)",
      params: { "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.", "สาขา": "00 — สำนักงานใหญ่" },
      headers: [
        "ลำดับ",
        "เลขที่ใบคืนเงิน",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "เลขตัวถัง (คัสซี)",
        "เลขเครื่องยนต์",
        "ทะเบียนป้ายแดง",
        "วันที่คืนเงิน",
        "จำนวนเงินคืน (บาท)",
        "วิธีชำระ",
        "ธนาคาร",
        "สถานะ",
      ],
      rows: filteredItems.map((item, idx) => [
        idx + 1,
        item.doc_no,
        item.customer_code,
        item.customer_name,
        item.chassis_no,
        item.engine_no,
        item.red_plate_no,
        item.refund_date,
        item.amount,
        item.payment_type === "L" ? "เงินสด" : item.payment_type === "C" ? "เช็ค" : "โอน",
        item.bank_code,
        item.status,
      ]),
      summary: { "ยอดรวมเงินคืนทั้งสิ้น": formatCurrency(totalAmount) + " บาท" },
    })
  }

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F8") {
        e.preventDefault()
        setOpenReportModal(true)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchRefunds()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchRefunds])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50/50 pb-16">
      {/* ── 1. Top Header Card (White Standard) ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Badge
              variant="outline"
              className="px-2 py-0.5 text-xs font-mono font-bold bg-blue-50 text-blue-700 border-blue-300"
            >
              RPM230C
            </Badge>
            <h1 className="text-base font-bold text-slate-800">
              บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง
            </h1>
            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]">
              ISZLIB/REDSRC/RPM230
            </Badge>
            <Badge variant="outline" className="text-xs text-slate-600 bg-slate-50 border-slate-200">
              Doc 424 (BIKAM7 / BIKYM5)
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchRefunds}
              disabled={loading}
              className="h-8 text-xs border-slate-200 hover:bg-slate-50 flex items-center gap-1.5 text-slate-700"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 text-slate-600", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="p-3 space-y-3">
        {/* ── 2. Filter Toolbar Card ── */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-xs space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="md:col-span-5 relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขที่ใบคืนเงิน, รหัสลูกค้า, ชื่อลูกค้า, คัสซี, เครื่องยนต์, ป้ายแดง..."
                className="pl-9 h-9 text-xs bg-white border-slate-300 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Date Range Picker */}
            <div className="md:col-span-3 flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 shrink-0">ช่วงวันที่:</span>
              <div className="flex-1">
                <AS400DatePicker
                  value={fromDate}
                  onChange={(d) => {
                    setFromDate(d)
                    setPage(1)
                  }}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <span className="text-xs text-slate-400">ถึง</span>
              <div className="flex-1">
                <AS400DatePicker
                  value={toDate}
                  onChange={(d) => {
                    setToDate(d)
                    setPage(1)
                  }}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            {/* Payment Type Filter */}
            <div className="md:col-span-2">
              <select
                value={paymentTypeFilter}
                onChange={(e) => {
                  setPaymentTypeFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full h-9 text-xs rounded-md border border-slate-300 bg-white px-2.5 text-slate-700"
              >
                <option value="ALL">-- วิธีชำระทั้งหมด --</option>
                <option value="L">เงินสด (L)</option>
                <option value="C">เช็คธนาคาร (C)</option>
                <option value="T">เงินโอน (T)</option>
              </select>
            </div>

            {/* Bank Filter */}
            <div className="md:col-span-2">
              <select
                value={bankFilter}
                onChange={(e) => {
                  setBankFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full h-9 text-xs rounded-md border border-slate-300 bg-white px-2.5 text-slate-700"
              >
                <option value="ALL">-- ธนาคารทั้งหมด --</option>
                <option value="SSR">SSR — สยามสหกรณ์</option>
                <option value="SCB">SCB — ไทยพาณิชย์</option>
                <option value="BBL">BBL — กรุงเทพ</option>
                <option value="KBANK">KBANK — กสิกรไทย</option>
              </select>
            </div>
          </div>
        </div>

        {/* ── 3. Data Table Card ── */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          {/* Hint text */}
          <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <span>(ใช้ปุ่มลูกศรขึ้น/ลง เพื่อเลื่อนรายการ | ดับเบิลคลิกที่แถวเพื่อเปิดดูและพิมพ์ใบสำคัญจ่าย)</span>
            <span className="font-mono text-slate-600">Total: {filteredItems.length} records</span>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100/80 border-b border-slate-200">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center text-xs font-semibold text-slate-700">#</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">เลขที่ใบคืนเงิน</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">รหัสลูกค้า</TableHead>
                  <TableHead className="min-w-[180px] text-xs font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-40 text-center text-xs font-semibold text-slate-700">เลขตัวถัง (คัสซี)</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">เลขเครื่อง</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">ป้ายแดง</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">วันที่คืนเงิน</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold text-slate-700">จำนวนเงินคืน</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700">วิธีชำระ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700">ธนาคาร</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">สถานะ</TableHead>
                  <TableHead className="w-16 text-center text-xs font-semibold text-slate-700">พิมพ์</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                      กำลังโหลดข้อมูลใบคืนเงินทดรองจ่าย...
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                      ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((item, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelected = selectedRowIndex === globalIdx
                    return (
                      <TableRow
                        key={item.doc_no + idx}
                        onClick={() => setSelectedRowIndex(globalIdx)}
                        onDoubleClick={() => handleOpenVoucherPreview(item)}
                        className={cn(
                          "h-9 cursor-pointer transition-colors text-xs border-b border-slate-200/80",
                          isSelected ? "bg-amber-50/70 font-medium" : idx % 2 === 0 ? "bg-white" : "bg-slate-50/40",
                          "hover:bg-blue-50/50"
                        )}
                      >
                        <TableCell className="text-center font-mono text-slate-500">
                          {isSelected ? <span className="text-blue-600 font-bold">▶</span> : globalIdx + 1}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700">
                          {item.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-red-700">
                          {item.customer_code}
                        </TableCell>
                        <TableCell className="text-slate-800">
                          {item.customer_name}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700">
                          {item.chassis_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600">
                          {item.engine_no}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-slate-800">
                          {item.red_plate_no !== "-" ? (
                            <Badge variant="outline" className="font-mono text-xs bg-red-50 text-red-700 border-red-300">
                              {item.red_plate_no}
                            </Badge>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600">
                          {item.refund_date}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-red-700">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                            {item.payment_type}
                          </span>
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600">
                          {item.bank_code || "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[10px]">
                            {item.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenVoucherPreview(item)
                            }}
                            className="h-7 w-7 p-0 text-slate-600 hover:text-blue-600"
                            title="พิมพ์ใบสำคัญจ่ายคืนเงินทดรอง"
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

          {/* Integrated Pagination inside table card */}
          <div className="flex items-center justify-between px-4 py-2 border-t border-slate-200 bg-slate-50/50 text-xs">
            <span className="text-slate-600">
              แสดง {filteredItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
              {Math.min(page * PAGE_SIZE, filteredItems.length)} จากทั้งหมด{" "}
              <strong className="text-slate-800 font-mono">{filteredItems.length}</strong> รายการ
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="h-7 text-xs px-2.5 border-slate-300 hover:bg-slate-100"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                ก่อนหน้า
              </Button>
              <span className="font-mono text-slate-600 text-xs px-2">
                หน้า {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="h-7 text-xs px-2.5 border-slate-300 hover:bg-slate-100"
              >
                ถัดไป
                <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. Solid White Sticky Footer (Gold Standard Image 1 ICM210C) ── */}
      <div className="fixed bottom-0 left-0 right-0 z-20 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-4 py-2 flex items-center justify-between text-xs select-none">
        {/* Left Side: Summary & Shortcuts */}
        <div className="flex items-center gap-3 text-slate-600">
          <span>
            รวมจำนวนรับ: <strong className="font-mono font-bold text-slate-900">{totalCount}</strong> คัน
          </span>
          <span className="text-slate-300">|</span>
          <span>
            มูลค่ารวม:{" "}
            <strong className="font-mono font-bold text-red-700 text-sm">
              {formatCurrency(totalAmount)}
            </strong>{" "}
            บาท
          </span>
          <span className="text-slate-300">|</span>
          <span className="hidden lg:inline text-slate-500 font-mono text-[11px]">
            [F1] จัดทำใบคืนเงิน | [F12] รีเฟรช | [F8] พิมพ์รายงาน | [F3] ออก
          </span>
        </div>

        {/* Right Side: Interactive Action Buttons (Standard Order) */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>+ บันทึกคืนเงินทดรองใหม่ (F1)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpenReportModal(true)}
            className="h-8 text-xs border-slate-300 hover:bg-slate-50 text-slate-700 flex items-center gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            <span>พิมพ์รายงาน (F8)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs border-slate-300 hover:bg-slate-50 text-slate-700 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>ส่งออก Excel</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/red-plates")}
            className="h-8 text-xs px-3 border-slate-300 hover:bg-slate-100 text-slate-700 font-medium flex items-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-600" />
            <span>ออก (F3)</span>
          </Button>
        </div>
      </div>

      {/* ── 5. AS/400 Smart Auto-Lookup Entry Modal (RPM230 SCRN01 -> SCRN03) ── */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-2xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-600 text-white text-xs font-mono font-bold px-2 py-0.5">
                  RPM230
                </Badge>
                <DialogTitle className="text-base font-bold text-slate-800">
                  บันทึกคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง
                </DialogTitle>
              </div>
              <span className="text-xs text-slate-500 font-mono">
                Blueprint: REDSRC/RPM230S (SCRN01-03)
              </span>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
            {/* Step 1: Select Advance Payment / Chassis (AS/400 SCRN01 / SFL03) */}
            <div className="p-3.5 bg-blue-50/60 rounded-lg border border-blue-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-blue-900 flex items-center gap-1.5">
                  <Car className="h-4 w-4 text-blue-700" />
                  ขั้นตอนที่ 1: เลือกใบเบิกเงินทดรองจ่ายค้างคืน (Adv.Pay No. 423 / BIKAM6)
                </span>
                {loadingAdvances && (
                  <span className="text-blue-600 flex items-center gap-1 text-[11px]">
                    <RefreshCw className="h-3 w-3 animate-spin" /> กำลังโหลดใบเบิก...
                  </span>
                )}
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">
                  เลือกจากรายการใบเบิกเงินทดรองจ่ายที่รอคืน:
                </Label>
                <select
                  value={selectedAdvNo}
                  onChange={(e) => handleSelectAdvance(e.target.value)}
                  className="mt-1 w-full h-9 rounded border border-blue-300 bg-white px-2.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">-- กรุณาเลือกเลขที่ใบเบิกเงินทดรองจ่าย (ADVNO) --</option>
                  {pendingAdvances.map((adv) => (
                    <option key={adv.adv_no} value={adv.adv_no}>
                      ใบเบิก #{adv.adv_no} (วันที่ {adv.adv_date}) — ลูกค้า: {adv.customer_name} — คัสซี: {adv.chassis_no} (฿{formatCurrency(adv.amount)})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  * เมื่อเลือกใบเบิก ระบบจะดึงข้อมูลลูกค้า, เลขคัสซี, เลขเครื่องยนต์ และยอดเงินคืน 3,000.00 บาทให้อัตโนมัติ 100%
                </p>
              </div>
            </div>

            {/* Step 2: Auto-filled Attributes (Locked Read-only in Dark Red per Rule 5) */}
            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ข้อมูลประกอบรายการคืนเงิน (Auto-filled & Locked)
              </span>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-slate-600">รหัสลูกค้า</Label>
                  <Input
                    value={customerCode}
                    readOnly
                    className="mt-1 h-8 font-mono text-xs font-bold text-red-700 bg-slate-100 border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-slate-600">ชื่อลูกค้า</Label>
                  <Input
                    value={customerName}
                    readOnly
                    className="mt-1 h-8 text-xs font-medium text-slate-800 bg-slate-100 border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-slate-600">เลขตัวถัง (คัสซี)</Label>
                  <Input
                    value={chassisNo}
                    readOnly
                    className="mt-1 h-8 font-mono text-xs font-bold text-red-700 bg-slate-100 border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-slate-600">เลขเครื่องยนต์</Label>
                  <Input
                    value={engineNo}
                    readOnly
                    className="mt-1 h-8 font-mono text-xs text-slate-800 bg-slate-100 border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-slate-600">ทะเบียนป้ายแดง</Label>
                  <Input
                    value={redPlateNo}
                    onChange={(e) => setRedPlateNo(e.target.value)}
                    placeholder="เช่น ข-0350"
                    maxLength={10}
                    className="mt-1 h-8 font-mono text-xs font-bold text-blue-700 bg-white border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-slate-600">อ้างอิงใบมัดจำเดิม</Label>
                  <Input
                    value={depositRefNo}
                    readOnly
                    className="mt-1 h-8 font-mono text-xs text-slate-700 bg-slate-100 border-slate-300"
                  />
                </div>
                <div>
                  <Label className="text-slate-600">จำนวนเงินคืน (บาท)</Label>
                  <Input
                    value={formatCurrency(amount)}
                    readOnly
                    className="mt-1 h-8 font-mono text-xs font-bold text-right text-red-700 bg-slate-100 border-slate-300"
                  />
                </div>
              </div>
            </div>

            {/* Step 3: Payment Disbursement Details (AS/400 SCRN02) */}
            <div className="p-3.5 bg-white rounded-lg border border-slate-200 space-y-3">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 text-blue-600" />
                ขั้นตอนที่ 2: ระบุรายละเอียดการจ่ายเงินคืน (SCRN02)
              </span>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-slate-700 font-semibold">วันที่คืนเงิน (DD/MM/YY)</Label>
                  <div className="mt-1">
                    <AS400DatePicker
                      value={refundDate}
                      onChange={setRefundDate}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-slate-700 font-semibold">วิธีการชำระเงิน</Label>
                  <select
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    className="mt-1 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="L">เงินสด (L)</option>
                    <option value="C">เช็คธนาคาร (C)</option>
                    <option value="T">เงินโอนบัญชี (T)</option>
                  </select>
                </div>

                <div>
                  <Label className="text-slate-700 font-semibold">รหัสธนาคาร</Label>
                  <select
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="mt-1 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="SSR">SSR — สยามสหกรณ์</option>
                    <option value="SCB">SCB — ไทยพาณิชย์</option>
                    <option value="BBL">BBL — กรุงเทพ</option>
                    <option value="KBANK">KBANK — กสิกรไทย</option>
                  </select>
                </div>
              </div>

              {paymentType === "C" && (
                <div>
                  <Label className="text-slate-700 font-semibold">เลขที่เช็คธนาคาร</Label>
                  <Input
                    value={chequeNo}
                    onChange={(e) => setChequeNo(e.target.value)}
                    maxLength={20}
                    className="mt-1 h-8 font-mono text-xs"
                    placeholder="ระบุเลขที่เช็ค"
                  />
                </div>
              )}

              <div>
                <Label className="text-slate-700 font-semibold">บันทึกช่วยจำ (หมายเหตุ)</Label>
                <Input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  maxLength={50}
                  className="mt-1 h-8 text-xs"
                  placeholder="เช่น คืนเงินมัดจำป้ายแดงเมื่อได้รับป้ายขาวเรียบร้อย"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-mono">
              [Enter] บันทึกคืนเงิน | [F12] ยกเลิก
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ยกเลิก (F12)
              </Button>
              <Button
                size="sm"
                onClick={handleSaveRefund}
                disabled={submitting || !customerCode}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
              >
                {submitting ? "กำลังบันทึก..." : "บันทึกคืนเงิน (Enter)"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 6. Voucher Print Preview Modal (RPM231 / RPR230P) ── */}
      <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
        <DialogContent className="max-w-3xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-100 border-b border-slate-200 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-blue-600" />
              <DialogTitle className="text-base font-bold text-slate-800">
                ตัวอย่างพิมพ์ใบสำคัญจ่ายคืนเงินทดรองจ่าย (RPM231 / RPR230P)
              </DialogTitle>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              Voucher Code: 424
            </Badge>
          </DialogHeader>

          {voucherData && (
            <div id="printable-area" className="p-6 space-y-5 bg-white text-xs text-slate-800 font-sans print:p-0">
              {/* Official Header */}
              <div className="text-center border-b pb-4 border-slate-300 space-y-1">
                <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
                <h3 className="text-sm font-semibold text-slate-700">
                  ใบสำคัญจ่ายคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  REFUND OF RED PLATE ADVANCE PAYMENT VOUCHER
                </p>
              </div>

              {/* Voucher Meta Info */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border border-slate-200">
                <div className="space-y-1.5">
                  <p>
                    <span className="font-semibold text-slate-600">เลขที่ใบสำคัญ:</span>{" "}
                    <strong className="font-mono text-blue-700 text-sm">{voucherData.doc_no}</strong>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">วันที่ทำรายการ:</span>{" "}
                    <span className="font-mono">{voucherData.refund_date}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">อ้างอิงใบเบิกทดรอง:</span>{" "}
                    <span className="font-mono">#{voucherData.adv_pay_no}</span>
                  </p>
                </div>
                <div className="space-y-1.5 text-right">
                  <p>
                    <span className="font-semibold text-slate-600">วิธีชำระเงิน:</span>{" "}
                    <span>{voucherData.payment_type === "L" ? "เงินสด" : voucherData.payment_type === "C" ? "เช็ค" : "โอน"}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">ธนาคาร:</span>{" "}
                    <span className="font-mono">{voucherData.bank_code}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">สถานะ:</span>{" "}
                    <span className="text-emerald-700 font-bold">{voucherData.status}</span>
                  </p>
                </div>
              </div>

              {/* Line items table */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700">
                    <tr>
                      <th className="p-2 text-center w-12">ลำดับ</th>
                      <th className="p-2">รายการคืนเงินมัดจำป้ายแดง</th>
                      <th className="p-2 text-center">เลขตัวถัง (คัสซี)</th>
                      <th className="p-2 text-center">เลขเครื่อง</th>
                      <th className="p-2 text-center">ทะเบียนป้ายแดง</th>
                      <th className="p-2 text-right w-28">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <td className="p-2 text-center font-mono">1</td>
                      <td className="p-2">
                        <div className="font-medium text-slate-900">{voucherData.customer_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">รหัสลูกค้า: {voucherData.customer_code}</div>
                      </td>
                      <td className="p-2 text-center font-mono">{voucherData.chassis_no}</td>
                      <td className="p-2 text-center font-mono">{voucherData.engine_no}</td>
                      <td className="p-2 text-center font-mono font-bold text-red-700">{voucherData.red_plate_no}</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(voucherData.amount)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold border-t border-slate-300">
                    <tr>
                      <td colSpan={5} className="p-2 text-right text-slate-700">
                        ยอดเงินรวมสุทธิทั้งสิ้น:
                      </td>
                      <td className="p-2 text-right font-mono text-red-700 text-sm">
                        ฿{formatCurrency(voucherData.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Accounting Entries Blueprint (GSKGT1 / GSKGMM) */}
              <div className="border border-slate-200 rounded p-2.5 bg-slate-50/50 space-y-1.5 text-[11px]">
                <span className="font-bold text-slate-700">การบันทึกบัญชีแยกประเภท (GL Journal Voucher 424):</span>
                <div className="grid grid-cols-2 gap-2 text-slate-600 font-mono">
                  <div>Dr. ลูกหนี้เงินทดรองจ่ายมัดจำป้ายแดง (113-200)</div>
                  <div className="text-right">{formatCurrency(voucherData.amount)} บาท</div>
                  <div>Cr. เงินสด / เงินฝากธนาคาร ({voucherData.bank_code}) (111-100)</div>
                  <div className="text-right">{formatCurrency(voucherData.amount)} บาท</div>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-4 gap-4 pt-6 text-center text-[11px] text-slate-600">
                <div className="space-y-8">
                  <div className="border-b border-slate-400 mx-4"></div>
                  <p>ผู้จัดทำเอกสาร</p>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-slate-400 mx-4"></div>
                  <p>ผู้ตรวจสอบ</p>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-slate-400 mx-4"></div>
                  <p>ผู้มีอำนาจลงนาม</p>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-slate-400 mx-4"></div>
                  <p>ผู้รับเงิน / ผู้รับมอบ</p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="p-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-mono">
              กดพิมพ์เพื่อสั่งพิมพ์ลงเครื่องพิมพ์หรือบันทึกเป็น PDF ผ่านระบบ Isolated Print Engine
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenVoucherModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => voucherData && handlePrintVoucher(voucherData)}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>พิมพ์เอกสาร (Print)</span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 7. Report Print Preview Modal (RPM230 / RPR230P Full Tabular Report) ── */}
      <Dialog open={openReportModal} onOpenChange={setOpenReportModal}>
        <DialogContent className="max-w-5xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-100 border-b border-slate-200 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-blue-600" />
              <DialogTitle className="text-base font-bold text-slate-800">
                ตัวอย่างก่อนพิมพ์: รายงานการคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM230)
              </DialogTitle>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              Total {filteredItems.length} Records
            </Badge>
          </DialogHeader>

          <div id="printable-area" className="p-6 space-y-4 max-h-[75vh] overflow-y-auto bg-white text-xs print:p-0 print:max-h-none print:overflow-visible">
            {/* Header info */}
            <div className="text-center border-b pb-3 border-slate-300">
              <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
              <h3 className="text-sm font-semibold text-slate-700">
                รายงานการคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (RPM230 / RPR230P)
              </h3>
              <p className="text-[11px] text-slate-500 font-mono mt-1">
                ช่วงวันที่: {fromDate || "ทั้งหมด"} ถึง {toDate || "ปัจจุบัน"} | วันที่ออกรายงาน: {new Date().toLocaleDateString("th-TH")}
              </p>
            </div>

            {/* Table */}
            <div className="border border-slate-300 rounded overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700">
                  <tr>
                    <th className="p-2 text-center w-10">#</th>
                    <th className="p-2 text-center w-24">เลขที่ใบคืน</th>
                    <th className="p-2 text-center w-24">รหัสลูกค้า</th>
                    <th className="p-2 min-w-[160px]">ชื่อลูกค้า</th>
                    <th className="p-2 text-center w-36">เลขตัวถัง (คัสซี)</th>
                    <th className="p-2 text-center w-20">เลขเครื่อง</th>
                    <th className="p-2 text-center w-20">ป้ายแดง</th>
                    <th className="p-2 text-center w-24">วันที่คืน</th>
                    <th className="p-2 text-right w-24">จำนวนเงิน</th>
                    <th className="p-2 text-center w-16">วิธีชำระ</th>
                    <th className="p-2 text-center w-16">ธนาคาร</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item, idx) => (
                    <tr key={idx} className="border-b border-slate-200">
                      <td className="p-2 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="p-2 text-center font-mono font-bold text-blue-700">{item.doc_no}</td>
                      <td className="p-2 text-center font-mono text-red-700">{item.customer_code}</td>
                      <td className="p-2 text-slate-800">{item.customer_name}</td>
                      <td className="p-2 text-center font-mono text-slate-700">{item.chassis_no}</td>
                      <td className="p-2 text-center font-mono text-slate-600">{item.engine_no}</td>
                      <td className="p-2 text-center font-mono font-bold text-slate-800">{item.red_plate_no}</td>
                      <td className="p-2 text-center font-mono text-slate-600">{item.refund_date}</td>
                      <td className="p-2 text-right font-mono font-bold text-red-700">{formatCurrency(item.amount)}</td>
                      <td className="p-2 text-center">{item.payment_type}</td>
                      <td className="p-2 text-center font-mono">{item.bank_code}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-bold border-t border-slate-300">
                  <tr>
                    <td colSpan={8} className="p-2.5 text-right text-slate-700">
                      ยอดรวมสุทธิทั้งสิ้น ({filteredItems.length} คัน):
                    </td>
                    <td className="p-2.5 text-right font-mono text-red-700 text-sm">
                      ฿{formatCurrency(totalAmount)}
                    </td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-4 gap-4 pt-6 text-center text-[11px] text-slate-600">
              <div className="space-y-8">
                <div className="border-b border-slate-400 mx-4"></div>
                <p>ผู้จัดทำรายงาน</p>
              </div>
              <div className="space-y-8">
                <div className="border-b border-slate-400 mx-4"></div>
                <p>ผู้ตรวจสอบ</p>
              </div>
              <div className="space-y-8">
                <div className="border-b border-slate-400 mx-4"></div>
                <p>สมุห์บัญชี</p>
              </div>
              <div className="space-y-8">
                <div className="border-b border-slate-400 mx-4"></div>
                <p>ผู้จัดการฝ่ายการเงิน</p>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-mono">
              กดพิมพ์ออกเครื่องพิมพ์เพื่อส่งเข้า Print Spooler ของระบบ
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenReportModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="h-8 text-xs border-slate-300 text-slate-700 flex items-center gap-1.5"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span>ส่งออก Excel</span>
              </Button>
              <Button
                size="sm"
                onClick={handlePrintReport}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>พิมพ์ออกเครื่องพิมพ์ (Print)</span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
