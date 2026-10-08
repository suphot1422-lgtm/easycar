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
  CheckCircle2,
  Calendar,
  CreditCard,
  AlertCircle,
  RotateCcw,
  CheckSquare,
  Square,
  Building2,
  Eye,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToExcel } from "@/lib/report-exporter"

interface ChequeItem {
  cheque_no: string
  cheque_date: string
  due_date: string
  bank_code: string
  customer_code: string
  customer_name: string
  amount: number
  adv_doc_no: string
  chassis_no: string
  engine_no: string
  status: string
  raw_status: string
  is_cleared: boolean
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

export default function RPM240CPage() {
  const router = useRouter()

  // Data state
  const [items, setItems] = useState<ChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [selectedChequeNos, setSelectedChequeNos] = useState<string[]>([])

  // Filters
  const [search, setSearch] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [statusTab, setStatusTab] = useState<"ALL" | "PENDING" | "CLEARED">("ALL")
  const [page, setPage] = useState(1)

  // Clear Cheques Modal state (Batch / Single)
  const [openClearModal, setOpenClearModal] = useState(false)
  const [clearDate, setClearDate] = useState("08/01/26")
  const [clearBank, setClearBank] = useState("SCB")
  const [clearRemarks, setClearRemarks] = useState("")
  const [clearing, setClearing] = useState(false)

  // Cancel Cheques Clearing Modal state (F5 Reversal)
  const [openCancelModal, setOpenCancelModal] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  // Voucher Preview Modal state
  const [openVoucherModal, setOpenVoucherModal] = useState(false)
  const [voucherData, setVoucherData] = useState<ChequeItem | null>(null)

  // Report Print Preview Modal state
  const [openReportModal, setOpenReportModal] = useState(false)

  // Fetch Cheques from Backend
  const fetchCheques = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (bankFilter !== "ALL") q.set("bank_code", bankFilter)
      if (statusTab !== "ALL") q.set("status_filter", statusTab)
      q.set("limit", "500")

      const res = await fetch(`/api/v1/red-plates/cheques?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } catch (err) {
      console.error("Error fetching cheques:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [search, fromDate, toDate, bankFilter, statusTab])

  useEffect(() => {
    fetchCheques()
  }, [fetchCheques])

  // Filtered Cheques
  const filteredItems = useMemo(() => {
    return items
  }, [items])

  // Summary Metrics
  const totalCount = filteredItems.length
  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, curr) => acc + (curr.amount || 0), 0)
  }, [filteredItems])

  const pendingCount = useMemo(() => {
    return filteredItems.filter((i) => !i.is_cleared).length
  }, [filteredItems])

  const clearedCount = useMemo(() => {
    return filteredItems.filter((i) => i.is_cleared).length
  }, [filteredItems])

  // Selected Cheques summary
  const selectedChequeItems = useMemo(() => {
    return filteredItems.filter((i) => selectedChequeNos.includes(i.cheque_no))
  }, [filteredItems, selectedChequeNos])

  const selectedChequesAmount = useMemo(() => {
    return selectedChequeItems.reduce((acc, curr) => acc + (curr.amount || 0), 0)
  }, [selectedChequeItems])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // Toggle selection
  const handleToggleSelectAll = () => {
    if (selectedChequeNos.length === paginatedItems.length) {
      setSelectedChequeNos([])
    } else {
      setSelectedChequeNos(paginatedItems.map((i) => i.cheque_no))
    }
  }

  const handleToggleSelectRow = (chequeNo: string) => {
    setSelectedChequeNos((prev) =>
      prev.includes(chequeNo) ? prev.filter((c) => c !== chequeNo) : [...prev, chequeNo]
    )
  }

  // Open Clear Modal
  const handleOpenClear = (singleItem?: ChequeItem) => {
    if (singleItem) {
      setSelectedChequeNos([singleItem.cheque_no])
      setClearBank(singleItem.bank_code || "SCB")
    } else if (selectedChequeNos.length === 0) {
      alert("กรุณาเลือกเช็คอย่างน้อย 1 ฉบับ เพื่อทำการหักบัญชี")
      return
    }
    setClearDate("08/01/26")
    setClearRemarks("")
    setOpenClearModal(true)
  }

  // Execute Cheque Clearing (RPM240 SCRN02 -> BIKRT7 STSRT7='C')
  const handleSaveClear = async () => {
    if (selectedChequeNos.length === 0) return
    setClearing(true)
    try {
      const res = await fetch("/api/v1/red-plates/cheques/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_nos: selectedChequeNos,
          clear_date: clearDate.trim() || undefined,
          bank_code: clearBank.trim(),
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "บันทึกหักบัญชีเช็คสำเร็จ")
        setOpenClearModal(false)
        setSelectedChequeNos([])
        fetchCheques()
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึกหักบัญชีเช็ค")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setClearing(false)
    }
  }

  // Open Cancel Clear Modal (F5 Reversal)
  const handleOpenCancelClear = () => {
    const clearedSelected = selectedChequeItems.filter((i) => i.is_cleared)
    if (clearedSelected.length === 0) {
      alert("กรุณาเลือกเช็คที่มีสถานะ 'หักบัญชีแล้ว' เพื่อทำการยกเลิกการหักบัญชี (F5)")
      return
    }
    setOpenCancelModal(true)
  }

  // Execute Cancel Cheque Clearing (RPM240 F5 Cancel Clear -> BIKRT7 STSRT7=NULL)
  const handleSaveCancelClear = async () => {
    const clearedSelected = selectedChequeItems.filter((i) => i.is_cleared).map((i) => i.cheque_no)
    if (clearedSelected.length === 0) return
    setCancelling(true)
    try {
      const res = await fetch("/api/v1/red-plates/cheques/cancel-clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_nos: clearedSelected,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        alert(data.message || "ยกเลิกการหักบัญชีเช็คสำเร็จ")
        setOpenCancelModal(false)
        setSelectedChequeNos([])
        fetchCheques()
      } else {
        alert("เกิดข้อผิดพลาดในการยกเลิกการหักบัญชี")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  // Open Voucher Preview Modal
  const handleOpenVoucherPreview = (item: ChequeItem) => {
    setVoucherData(item)
    setOpenVoucherModal(true)
  }

  // Generate Voucher HTML for Clean Printing
  const generateVoucherHtml = (item: ChequeItem) => {
    return `
      <div style="max-width: 700px; margin: 0 auto;">
        <div class="header-box">
          <h2 class="header-title">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
          <h3 class="header-sub">ใบสำคัญการหักบัญชีเช็คธนาคาร เงินมัดจำป้ายแดง</h3>
          <div class="header-meta">BANK CHEQUE CLEARANCE VOUCHER (RPM240 / DOC 175)</div>
        </div>
        <div style="display: flex; justify-content: space-between; background: #f8fafc; padding: 10px; border: 1px solid #cbd5e1; border-radius: 4px; margin-bottom: 12px;">
          <div>
            <p style="margin: 3px 0;"><strong>เลขที่เช็ค:</strong> <span class="font-mono font-bold" style="color: #1d4ed8;">${item.cheque_no}</span></p>
            <p style="margin: 3px 0;"><strong>วันที่หน้าเช็ค:</strong> <span class="font-mono">${item.cheque_date}</span></p>
            <p style="margin: 3px 0;"><strong>วันครบกำหนด:</strong> <span class="font-mono">${item.due_date}</span></p>
          </div>
          <div style="text-align: right;">
            <p style="margin: 3px 0;"><strong>ธนาคาร:</strong> <span class="font-mono font-bold">${item.bank_code}</span></p>
            <p style="margin: 3px 0;"><strong>อ้างอิงใบเบิกทดรอง:</strong> <span class="font-mono">#${item.adv_doc_no}</span></p>
            <p style="margin: 3px 0;"><strong>สถานะ:</strong> <span style="color: ${item.is_cleared ? '#047857' : '#d97706'}; font-weight: bold;">${item.status}</span></p>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 40px;" class="text-center">#</th>
              <th>รายละเอียดเช็คและลูกค้า</th>
              <th style="width: 150px;" class="text-center">เลขตัวถัง (คัสซี)</th>
              <th style="width: 90px;" class="text-center">เลขเครื่อง</th>
              <th style="width: 100px;" class="text-right">ยอดเงินหน้าเช็ค (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="text-center font-mono">1</td>
              <td>
                <div class="font-bold">${item.customer_name}</div>
                <div style="font-size: 10px; color: #64748b;">รหัสลูกค้า: ${item.customer_code} | ธนาคาร: ${item.bank_code}</div>
              </td>
              <td class="text-center font-mono">${item.chassis_no}</td>
              <td class="text-center font-mono">${item.engine_no}</td>
              <td class="text-right font-mono font-bold">${formatCurrency(item.amount)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="background: #f8fafc; font-weight: bold;">
              <td colspan="4" class="text-right">ยอดเงินรวมสุทธิทั้งสิ้น:</td>
              <td class="text-right font-mono" style="color: #b91c1c; font-size: 13px;">฿${formatCurrency(item.amount)}</td>
            </tr>
          </tfoot>
        </table>
        <div style="margin-top: 15px; padding: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 10px; font-family: monospace;">
          <strong>การบันทึกบัญชีแยกประเภท (GL Journal 175 - GSKGT1):</strong><br/>
          Dr. เงินฝากธนาคาร (${item.bank_code}) (111-200) ${formatCurrency(item.amount)} บาท<br/>
          Cr. เช็ครับล่วงหน้า / มัดจำป้ายแดง (213-200) ${formatCurrency(item.amount)} บาท
        </div>
        <div class="signatures">
          <div><div class="sig-line"></div><p>ผู้จัดทำเอกสาร</p></div>
          <div><div class="sig-line"></div><p>ผู้ตรวจสอบ</p></div>
          <div><div class="sig-line"></div><p>สมุห์บัญชี</p></div>
          <div><div class="sig-line"></div><p>ผู้มีอำนาจลงนาม</p></div>
        </div>
      </div>
    `
  }

  // Trigger Print Voucher Directly via isolated iframe
  const handlePrintVoucher = (voucher: ChequeItem) => {
    printHtmlContent(generateVoucherHtml(voucher), `ใบสำคัญเช็ค_${voucher.cheque_no}`, "portrait")
  }

  // Generate Report HTML for Clean Printing
  const generateReportHtml = () => {
    return `
      <div class="header-box">
        <h2 class="header-title">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
        <h3 class="header-sub">รายงานเช็คหักบัญชีธนาคาร ตามเลขที่เช็ค เงินมัดจำป้ายแดง (RPM240 / RPR370P)</h3>
        <div class="header-meta">
          <span>ช่วงวันครบกำหนด: ${fromDate || "ทั้งหมด"} ถึง ${toDate || "ปัจจุบัน"}</span>
          <span style="margin-left: 20px;">ธนาคาร: ${bankFilter === "ALL" ? "ทุกธนาคาร" : bankFilter}</span>
          <span style="margin-left: 20px;">วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")}</span>
          <span style="margin-left: 20px;">จำนวนรวม: ${filteredItems.length} ฉบับ</span>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width: 35px;" class="text-center">#</th>
            <th style="width: 85px;" class="text-center">เลขที่เช็ค</th>
            <th style="width: 75px;" class="text-center">วันที่เช็ค</th>
            <th style="width: 75px;" class="text-center">วันครบกำหนด</th>
            <th style="width: 55px;" class="text-center">ธนาคาร</th>
            <th style="width: 75px;" class="text-center">รหัสลูกค้า</th>
            <th>ชื่อลูกค้า</th>
            <th style="width: 135px;" class="text-center">เลขตัวถัง (คัสซี)</th>
            <th style="width: 75px;" class="text-center">ใบเบิกทดรอง</th>
            <th style="width: 90px;" class="text-right">ยอดเงินหน้าเช็ค</th>
            <th style="width: 80px;" class="text-center">สถานะ</th>
          </tr>
        </thead>
        <tbody>
          ${filteredItems
            .map(
              (item, idx) => `
            <tr>
              <td class="text-center font-mono">${idx + 1}</td>
              <td class="text-center font-mono font-bold" style="color: #1d4ed8;">${item.cheque_no}</td>
              <td class="text-center font-mono">${item.cheque_date}</td>
              <td class="text-center font-mono">${item.due_date}</td>
              <td class="text-center font-mono font-bold">${item.bank_code}</td>
              <td class="text-center font-mono font-bold" style="color: #b91c1c;">${item.customer_code}</td>
              <td>${item.customer_name}</td>
              <td class="text-center font-mono">${item.chassis_no}</td>
              <td class="text-center font-mono">#${item.adv_doc_no}</td>
              <td class="text-right font-mono font-bold">${formatCurrency(item.amount)}</td>
              <td class="text-center" style="color: ${item.is_cleared ? '#047857' : '#d97706'}; font-weight: bold;">${item.status}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
        <tfoot>
          <tr style="background-color: #f8fafc; font-weight: bold;">
            <td colspan="9" class="text-right">ยอดเงินรวมสุทธิทั้งสิ้น (${filteredItems.length} ฉบับ):</td>
            <td class="text-right font-mono font-bold" style="color: #b91c1c;">฿${formatCurrency(totalAmount)}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>
      <div class="signatures">
        <div><div class="sig-line"></div><p>ผู้จัดทำรายงาน</p></div>
        <div><div class="sig-line"></div><p>ผู้ตรวจสอบ</p></div>
        <div><div class="sig-line"></div><p>สมุห์บัญชี</p></div>
        <div><div class="sig-line"></div><p>ผู้จัดการฝ่ายการเงิน</p></div>
      </div>
    `
  }

  // Trigger Print Report Directly via isolated iframe
  const handlePrintReport = () => {
    printHtmlContent(generateReportHtml(), "รายงานเช็คหักบัญชีธนาคาร_เงินมัดจำป้ายแดง", "landscape")
  }

  // Export Excel
  const handleExportExcel = () => {
    if (filteredItems.length === 0) return
    exportReportToExcel({
      reportCode: "RPM240C",
      reportTitle: "รายงานเช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (RPM240)",
      params: { "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.", "สาขา": "00 — สำนักงานใหญ่", "ธนาคาร": bankFilter },
      headers: [
        "ลำดับ",
        "เลขที่เช็ค",
        "วันที่เช็ค",
        "วันครบกำหนด",
        "ธนาคาร",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "เลขตัวถัง (คัสซี)",
        "เลขที่ใบเบิก",
        "ยอดเงินหน้าเช็ค (บาท)",
        "สถานะ",
      ],
      rows: filteredItems.map((item, idx) => [
        idx + 1,
        item.cheque_no,
        item.cheque_date,
        item.due_date,
        item.bank_code,
        item.customer_code,
        item.customer_name,
        item.chassis_no,
        item.adv_doc_no,
        item.amount,
        item.status,
      ]),
      summary: { "ยอดเงินรวมทั้งสิ้น": formatCurrency(totalAmount) + " บาท" },
    })
  }

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F6") {
        e.preventDefault()
        handleOpenClear()
      } else if (e.key === "F5") {
        e.preventDefault()
        handleOpenCancelClear()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F8") {
        e.preventDefault()
        setOpenReportModal(true)
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchCheques()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchCheques, selectedChequeNos])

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
              RPM240C
            </Badge>
            <h1 className="text-base font-bold text-slate-800">
              บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค
            </h1>
            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]">
              ISZLIB/REDSRC/RPM240
            </Badge>
            <Badge variant="outline" className="text-xs text-slate-600 bg-slate-50 border-slate-200">
              Table: BIKRT7 (37 rows)
            </Badge>
            <Badge variant="outline" className="text-xs text-blue-700 bg-blue-50 border-blue-200 font-medium">
              99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchCheques}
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
        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-xs space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Search Input */}
            <div className="md:col-span-4 relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขที่เช็ค, รหัสลูกค้า, ชื่อลูกค้า, คัสซี, ธนาคาร..."
                className="pl-9 h-9 text-xs bg-white border-slate-300 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Date Range Picker */}
            <div className="md:col-span-3 flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 shrink-0">วันครบกำหนด:</span>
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
                <option value="SCB">SCB — ไทยพาณิชย์</option>
                <option value="BBL">BBL — กรุงเทพ</option>
                <option value="KBANK">KBANK — กสิกรไทย</option>
                <option value="KTB">KTB — กรุงไทย</option>
                <option value="BAY">BAY — กรุงศรีอยุธยา</option>
                <option value="SSR">SSR — สยามสหกรณ์</option>
              </select>
            </div>

            {/* Status Tabs */}
            <div className="md:col-span-3 flex items-center justify-end gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                onClick={() => {
                  setStatusTab("ALL")
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
                  statusTab === "ALL"
                    ? "bg-white text-slate-900 shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                ทั้งหมด ({totalCount})
              </button>
              <button
                onClick={() => {
                  setStatusTab("PENDING")
                  setPage(1)
                }}
                className={cn(
                  "px-2.5 py-1.5 text-xs font-medium rounded-md transition-all",
                  statusTab === "PENDING"
                    ? "bg-amber-500 text-white shadow-xs font-bold"
                    : "text-amber-700 hover:text-amber-900"
                )}
              >
                รอหักบัญชี ({pendingCount})
              </button>
              <button
                onClick={() => {
                  setStatusTab("CLEARED")
                  setPage(1)
                }}
                className={cn(
                  "px-2.5 py-1.5 text-xs font-medium rounded-md transition-all",
                  statusTab === "CLEARED"
                    ? "bg-emerald-600 text-white shadow-xs font-bold"
                    : "text-emerald-700 hover:text-emerald-900"
                )}
              >
                หักบัญชีแล้ว ({clearedCount})
              </button>
            </div>
          </div>
        </div>

        {/* ── 3. Data Table Card ── */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          {/* Hint text & selection status */}
          <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span>(คลิกติ๊กถูกเพื่อเลือกหลายฉบับ | ดับเบิลคลิกแถวเพื่อดูและพิมพ์ใบสำคัญหักบัญชี)</span>
              {selectedChequeNos.length > 0 && (
                <Badge className="bg-blue-600 text-white font-mono text-[10px]">
                  เลือกแล้ว: {selectedChequeNos.length} ฉบับ (฿{formatCurrency(selectedChequesAmount)})
                </Badge>
              )}
            </div>
            <span className="font-mono text-slate-600">Total: {filteredItems.length} cheques</span>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100/80 border-b border-slate-200">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center">
                    <button
                      onClick={handleToggleSelectAll}
                      className="p-1 text-slate-600 hover:text-blue-600 focus:outline-none"
                      title="เลือกทั้งหมด"
                    >
                      {selectedChequeNos.length > 0 &&
                      selectedChequeNos.length === paginatedItems.length ? (
                        <CheckSquare className="h-4 w-4 text-blue-600" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-400" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead className="w-10 text-center text-xs font-semibold text-slate-700">#</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">เลขที่เช็ค</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">วันที่เช็ค</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">วันครบกำหนด</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700">ธนาคาร</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">รหัสลูกค้า</TableHead>
                  <TableHead className="min-w-[180px] text-xs font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-36 text-center text-xs font-semibold text-slate-700">เลขตัวถัง (คัสซี)</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700">ใบเบิกทดรอง</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold text-slate-700">ยอดเงินหน้าเช็ค</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">สถานะ</TableHead>
                  <TableHead className="w-16 text-center text-xs font-semibold text-slate-700">พิมพ์</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                      กำลังโหลดข้อมูลเช็คธนาคาร...
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                      ไม่พบข้อมูลเช็คที่ตรงกับเงื่อนไขการค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((item, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelectedRow = selectedRowIndex === globalIdx
                    const isChecked = selectedChequeNos.includes(item.cheque_no)
                    return (
                      <TableRow
                        key={item.cheque_no + idx}
                        onClick={() => setSelectedRowIndex(globalIdx)}
                        onDoubleClick={() => handleOpenVoucherPreview(item)}
                        className={cn(
                          "h-9 cursor-pointer transition-colors text-xs border-b border-slate-200/80",
                          isChecked
                            ? "bg-blue-50/70 font-medium"
                            : isSelectedRow
                            ? "bg-amber-50/70 font-medium"
                            : idx % 2 === 0
                            ? "bg-white"
                            : "bg-slate-50/40",
                          "hover:bg-blue-50/50"
                        )}
                      >
                        <TableCell
                          className="text-center"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleToggleSelectRow(item.cheque_no)
                          }}
                        >
                          {isChecked ? (
                            <CheckSquare className="h-4 w-4 text-blue-600 mx-auto" />
                          ) : (
                            <Square className="h-4 w-4 text-slate-400 hover:text-slate-600 mx-auto" />
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-500">
                          {isSelectedRow ? <span className="text-blue-600 font-bold">▶</span> : globalIdx + 1}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700">
                          {item.cheque_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600">
                          {item.cheque_date}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700">
                          {item.due_date}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-slate-800">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                            {item.bank_code}
                          </span>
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
                          {item.adv_doc_no !== "-" ? `#${item.adv_doc_no}` : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-red-700">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          {item.is_cleared ? (
                            <Badge className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[10px]">
                              หักบัญชีแล้ว
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-[10px]">
                              รอหักบัญชี
                            </Badge>
                          )}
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
                            title="พิมพ์ใบสำคัญหักบัญชีเช็ค"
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
              <strong className="text-slate-800 font-mono">{filteredItems.length}</strong> ฉบับ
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
            รวมทั้งหมด: <strong className="font-mono font-bold text-slate-900">{totalCount}</strong> ฉบับ
          </span>
          <span className="text-slate-300">|</span>
          <span>
            มูลค่ารวม:{" "}
            <strong className="font-mono font-bold text-red-700 text-sm">
              {formatCurrency(totalAmount)}
            </strong>{" "}
            บาท
          </span>
          {selectedChequeNos.length > 0 && (
            <>
              <span className="text-slate-300">|</span>
              <span className="text-blue-700 font-semibold">
                เลือกแล้ว: <strong className="font-mono font-bold">{selectedChequeNos.length}</strong> ฉบับ (฿{formatCurrency(selectedChequesAmount)})
              </span>
            </>
          )}
          <span className="text-slate-300">|</span>
          <span className="hidden xl:inline text-slate-500 font-mono text-[11px]">
            [F6] หักบัญชี | [F5] ยกเลิกหักบัญชี | [F12] รีเฟรช | [F8] พิมพ์รายงาน | [F3] ออก
          </span>
        </div>

        {/* Right Side: Interactive Action Buttons (Standard Order) */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => handleOpenClear()}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5 shadow-xs"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>+ หักบัญชีเช็ค (F6)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenCancelClear}
            className="h-8 text-xs border-amber-300 hover:bg-amber-50 text-amber-800 flex items-center gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
            <span>ยกเลิกหักบัญชี (F5)</span>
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

      {/* ── 5. Batch Cheque Clearing Modal (RPM240 SCRN02 -> BIKRT7 STSRT7='C') ── */}
      <Dialog open={openClearModal} onOpenChange={setOpenClearModal}>
        <DialogContent className="max-w-2xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-blue-600 text-white text-xs font-mono font-bold px-2 py-0.5">
                  RPM240
                </Badge>
                <DialogTitle className="text-base font-bold text-slate-800">
                  บันทึกหักบัญชีเช็คธนาคาร (Cheque Clearance Processing)
                </DialogTitle>
              </div>
              <span className="text-xs text-slate-500 font-mono">
                Blueprint: REDSRC/RPM240S (SCRN02)
              </span>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
            {/* Step 1: Selected Cheques Review */}
            <div className="p-3.5 bg-blue-50/60 rounded-lg border border-blue-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-blue-900 flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-blue-700" />
                  รายการเช็คที่เลือกเพื่อตัดหักบัญชี ({selectedChequeItems.length} ฉบับ):
                </span>
                <span className="font-mono font-bold text-red-700 text-sm">
                  ยอดรวม: ฿{formatCurrency(selectedChequesAmount)}
                </span>
              </div>

              <div className="max-h-40 overflow-y-auto border border-blue-200 rounded bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-semibold text-slate-700 sticky top-0">
                    <tr>
                      <th className="p-1.5 text-center w-8">#</th>
                      <th className="p-1.5 text-center">เลขที่เช็ค</th>
                      <th className="p-1.5 text-center">วันครบกำหนด</th>
                      <th className="p-1.5 text-center">ธนาคาร</th>
                      <th className="p-1.5">ลูกค้า</th>
                      <th className="p-1.5 text-right">ยอดเงิน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedChequeItems.map((c, i) => (
                      <tr key={c.cheque_no} className="border-b border-slate-100">
                        <td className="p-1.5 text-center font-mono">{i + 1}</td>
                        <td className="p-1.5 text-center font-mono font-bold text-blue-700">{c.cheque_no}</td>
                        <td className="p-1.5 text-center font-mono">{c.due_date}</td>
                        <td className="p-1.5 text-center font-mono font-bold">{c.bank_code}</td>
                        <td className="p-1.5 truncate max-w-[180px]">{c.customer_name}</td>
                        <td className="p-1.5 text-right font-mono font-bold text-red-700">
                          {formatCurrency(c.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Step 2: Clearing Parameters (AS/400 SCRN02 S#DMY) */}
            <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                กำหนดวันที่และธนาคารที่หักบัญชี (Clear Date & Bank)
              </span>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-slate-700 font-semibold">วันที่หักบัญชี (DD/MM/YY)</Label>
                  <div className="mt-1">
                    <AS400DatePicker
                      value={clearDate}
                      onChange={setClearDate}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-slate-700 font-semibold">ธนาคารที่หักบัญชี</Label>
                  <select
                    value={clearBank}
                    onChange={(e) => setClearBank(e.target.value)}
                    className="mt-1 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                  >
                    <option value="SCB">SCB — ธนาคารไทยพาณิชย์</option>
                    <option value="BBL">BBL — ธนาคารกรุงเทพ</option>
                    <option value="KBANK">KBANK — ธนาคารกสิกรไทย</option>
                    <option value="KTB">KTB — ธนาคารกรุงไทย</option>
                    <option value="BAY">BAY — ธนาคารกรุงศรีอยุธยา</option>
                    <option value="SSR">SSR — สยามสหกรณ์</option>
                  </select>
                </div>
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">บันทึกช่วยจำ (หมายเหตุ)</Label>
                <Input
                  value={clearRemarks}
                  onChange={(e) => setClearRemarks(e.target.value)}
                  maxLength={50}
                  className="mt-1 h-8 text-xs"
                  placeholder="เช่น หักบัญชีเช็คมัดจำป้ายแดงเข้าบัญชีกระแสรายวัน"
                />
              </div>

              {/* Accounting preview */}
              <div className="p-2.5 bg-white border border-slate-200 rounded font-mono text-[11px] text-slate-600 space-y-1">
                <div className="font-bold text-slate-800">การบันทึกบัญชีอัตโนมัติ (GL Journal 175):</div>
                <div className="grid grid-cols-2">
                  <div>Dr. เงินฝากธนาคาร ({clearBank}) (111-200)</div>
                  <div className="text-right">฿{formatCurrency(selectedChequesAmount)} บาท</div>
                  <div>Cr. เช็ครับล่วงหน้า / มัดจำป้ายแดง (213-200)</div>
                  <div className="text-right">฿{formatCurrency(selectedChequesAmount)} บาท</div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-mono">
              [Enter] บันทึกหักบัญชี | [F12] ยกเลิก
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenClearModal(false)}
                className="h-8 text-xs border-slate-300"
              >
                ยกเลิก (F12)
              </Button>
              <Button
                size="sm"
                onClick={handleSaveClear}
                disabled={clearing || selectedChequeNos.length === 0}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
              >
                {clearing ? "กำลังประมวลผล..." : "ยืนยันหักบัญชี (Enter)"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 6. Cancel Cheque Clearing Modal (AS/400 F5 Reversal) ── */}
      <Dialog open={openCancelModal} onOpenChange={setOpenCancelModal}>
        <DialogContent className="max-w-md bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-amber-50 border-b border-amber-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              <DialogTitle className="text-base font-bold text-slate-800">
                ยกเลิกการหักบัญชีเช็ค (F5 - Cancel Clear Cheque)
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-3 text-xs">
            <p className="text-slate-700">
              ท่านต้องการยกเลิกการหักบัญชีเช็คจำนวน{" "}
              <strong className="text-amber-800 font-mono">
                {selectedChequeItems.filter((i) => i.is_cleared).length}
              </strong>{" "}
              ฉบับ ใช่หรือไม่?
            </p>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] space-y-1">
              {selectedChequeItems
                .filter((i) => i.is_cleared)
                .map((c) => (
                  <div key={c.cheque_no} className="flex justify-between">
                    <span>เช็ค #{c.cheque_no} ({c.bank_code})</span>
                    <span className="font-bold text-red-700">฿{formatCurrency(c.amount)}</span>
                  </div>
                ))}
            </div>

            <p className="text-[11px] text-slate-500">
              * การยกเลิกจะคืนสถานะเช็คกลับเป็น "รอหักบัญชี" และยกเลิกการบันทึกบัญชีหักบัญชีเดิม
            </p>
          </div>

          <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOpenCancelModal(false)}
              className="h-8 text-xs border-slate-300"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSaveCancelClear}
              disabled={cancelling}
              className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกหักบัญชี"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 7. Cheque Voucher Preview Modal (Voucher 175) ── */}
      <Dialog open={openVoucherModal} onOpenChange={setOpenVoucherModal}>
        <DialogContent className="max-w-3xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-100 border-b border-slate-200 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-blue-600" />
              <DialogTitle className="text-base font-bold text-slate-800">
                ตัวอย่างพิมพ์ใบสำคัญหักบัญชีเช็คธนาคาร (Doc 175)
              </DialogTitle>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              Voucher Code: 175
            </Badge>
          </DialogHeader>

          {voucherData && (
            <div id="printable-area" className="p-6 space-y-5 bg-white text-xs text-slate-800 font-sans print:p-0">
              {/* Official Header */}
              <div className="text-center border-b pb-4 border-slate-300 space-y-1">
                <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
                <h3 className="text-sm font-semibold text-slate-700">
                  ใบสำคัญการหักบัญชีเช็คธนาคาร เงินมัดจำป้ายแดง
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  BANK CHEQUE CLEARANCE VOUCHER (RPM240 / DOC 175)
                </p>
              </div>

              {/* Voucher Meta Info */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded border border-slate-200">
                <div className="space-y-1.5">
                  <p>
                    <span className="font-semibold text-slate-600">เลขที่เช็ค:</span>{" "}
                    <strong className="font-mono text-blue-700 text-sm">{voucherData.cheque_no}</strong>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">วันที่หน้าเช็ค:</span>{" "}
                    <span className="font-mono">{voucherData.cheque_date}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">วันครบกำหนด:</span>{" "}
                    <span className="font-mono">{voucherData.due_date}</span>
                  </p>
                </div>
                <div className="space-y-1.5 text-right">
                  <p>
                    <span className="font-semibold text-slate-600">ธนาคาร:</span>{" "}
                    <span className="font-mono font-bold text-slate-900">{voucherData.bank_code}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">อ้างอิงใบเบิกทดรอง:</span>{" "}
                    <span className="font-mono">#{voucherData.adv_doc_no}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">สถานะ:</span>{" "}
                    <span className={cn("font-bold", voucherData.is_cleared ? "text-emerald-700" : "text-amber-700")}>
                      {voucherData.status}
                    </span>
                  </p>
                </div>
              </div>

              {/* Line items table */}
              <div className="border border-slate-300 rounded overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700">
                    <tr>
                      <th className="p-2 text-center w-12">ลำดับ</th>
                      <th className="p-2">รายละเอียดเช็คและลูกค้า</th>
                      <th className="p-2 text-center">เลขตัวถัง (คัสซี)</th>
                      <th className="p-2 text-center">เลขเครื่อง</th>
                      <th className="p-2 text-right w-28">ยอดเงินหน้าเช็ค</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <td className="p-2 text-center font-mono">1</td>
                      <td className="p-2">
                        <div className="font-medium text-slate-900">{voucherData.customer_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          รหัสลูกค้า: {voucherData.customer_code} | ธนาคาร: {voucherData.bank_code}
                        </div>
                      </td>
                      <td className="p-2 text-center font-mono">{voucherData.chassis_no}</td>
                      <td className="p-2 text-center font-mono">{voucherData.engine_no}</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(voucherData.amount)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold border-t border-slate-300">
                    <tr>
                      <td colSpan={4} className="p-2 text-right text-slate-700">
                        ยอดเงินรวมสุทธิทั้งสิ้น:
                      </td>
                      <td className="p-2 text-right font-mono text-red-700 text-sm">
                        ฿{formatCurrency(voucherData.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Accounting Entries Blueprint */}
              <div className="border border-slate-200 rounded p-2.5 bg-slate-50/50 space-y-1.5 text-[11px]">
                <span className="font-bold text-slate-700">การบันทึกบัญชีแยกประเภท (GL Journal Voucher 175):</span>
                <div className="grid grid-cols-2 gap-2 text-slate-600 font-mono">
                  <div>Dr. เงินฝากธนาคาร ({voucherData.bank_code}) (111-200)</div>
                  <div className="text-right">{formatCurrency(voucherData.amount)} บาท</div>
                  <div>Cr. เช็ครับล่วงหน้า / มัดจำป้ายแดง (213-200)</div>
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
                  <p>สมุห์บัญชี</p>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-slate-400 mx-4"></div>
                  <p>ผู้มีอำนาจลงนาม</p>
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

      {/* ── 8. Report Print Preview Modal (RPM240 / RPR370P Full Tabular Report) ── */}
      <Dialog open={openReportModal} onOpenChange={setOpenReportModal}>
        <DialogContent className="max-w-5xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-slate-100 border-b border-slate-200 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-blue-600" />
              <DialogTitle className="text-base font-bold text-slate-800">
                ตัวอย่างก่อนพิมพ์: รายงานเช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (RPM240 / RPR370P)
              </DialogTitle>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              Total {filteredItems.length} Cheques
            </Badge>
          </DialogHeader>

          <div id="printable-area" className="p-6 space-y-4 max-h-[75vh] overflow-y-auto bg-white text-xs print:p-0 print:max-h-none print:overflow-visible">
            {/* Header info */}
            <div className="text-center border-b pb-3 border-slate-300">
              <h2 className="text-base font-bold text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
              <h3 className="text-sm font-semibold text-slate-700">
                รายงานเช็คหักบัญชีธนาคาร ตามเลขที่เช็ค เงินมัดจำป้ายแดง (RPM240 / RPR370P)
              </h3>
              <p className="text-[11px] text-slate-500 font-mono mt-1">
                ช่วงวันครบกำหนด: {fromDate || "ทั้งหมด"} ถึง {toDate || "ปัจจุบัน"} | ธนาคาร: {bankFilter === "ALL" ? "ทั้งหมด" : bankFilter} | วันที่ออกรายงาน: {new Date().toLocaleDateString("th-TH")}
              </p>
            </div>

            {/* Table */}
            <div className="border border-slate-300 rounded overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700">
                  <tr>
                    <th className="p-2 text-center w-10">#</th>
                    <th className="p-2 text-center w-24">เลขที่เช็ค</th>
                    <th className="p-2 text-center w-20">วันที่เช็ค</th>
                    <th className="p-2 text-center w-20">วันครบกำหนด</th>
                    <th className="p-2 text-center w-16">ธนาคาร</th>
                    <th className="p-2 text-center w-20">รหัสลูกค้า</th>
                    <th className="p-2 min-w-[160px]">ชื่อลูกค้า</th>
                    <th className="p-2 text-center w-36">เลขตัวถัง (คัสซี)</th>
                    <th className="p-2 text-center w-20">ใบเบิก</th>
                    <th className="p-2 text-right w-24">ยอดเงิน</th>
                    <th className="p-2 text-center w-20">สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item, idx) => (
                    <tr key={idx} className="border-b border-slate-200">
                      <td className="p-2 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="p-2 text-center font-mono font-bold text-blue-700">{item.cheque_no}</td>
                      <td className="p-2 text-center font-mono text-slate-600">{item.cheque_date}</td>
                      <td className="p-2 text-center font-mono text-slate-600">{item.due_date}</td>
                      <td className="p-2 text-center font-mono font-bold">{item.bank_code}</td>
                      <td className="p-2 text-center font-mono text-red-700">{item.customer_code}</td>
                      <td className="p-2 text-slate-800">{item.customer_name}</td>
                      <td className="p-2 text-center font-mono text-slate-700">{item.chassis_no}</td>
                      <td className="p-2 text-center font-mono text-slate-600">{item.adv_doc_no !== "-" ? `#${item.adv_doc_no}` : "-"}</td>
                      <td className="p-2 text-right font-mono font-bold text-red-700">{formatCurrency(item.amount)}</td>
                      <td className="p-2 text-center">
                        <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded", item.is_cleared ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800")}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-bold border-t border-slate-300">
                  <tr>
                    <td colSpan={9} className="p-2.5 text-right text-slate-700">
                      ยอดเงินรวมสุทธิทั้งสิ้น ({filteredItems.length} ฉบับ):
                    </td>
                    <td className="p-2.5 text-right font-mono text-red-700 text-sm">
                      ฿{formatCurrency(totalAmount)}
                    </td>
                    <td></td>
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
