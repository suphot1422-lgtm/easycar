"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  FileText,
  CheckSquare,
  Square,
  Eye,
  Calendar,
  Building2,
  ArrowRight,
  Layers,
  FileCheck,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  getICR110Vouchers,
  getICR110BatchVouchers,
  getICR110VoucherDetail,
  type ICR110VoucherItem,
  type ICM110VoucherDetailResponse,
  type ICM110LineItem,
} from "@/lib/api"

const PAGE_SIZE = 12

const DOC_TYPES = [
  { code: "ALL", name: "เอกสารทั้งหมด (All Documents)" },
  { code: "211", name: "211 — ใบรับสินค้า/อะไหล่ (Stock Issue In)" },
  { code: "212", name: "212 — ใบส่งคืนสินค้า/อะไหล่ (Stock Issue Out)" },
  { code: "213", name: "213 — ใบปรับปรุงยอดเพิ่ม (Stock Adjust In)" },
  { code: "214", name: "214 — ใบปรับปรุงยอดลด (Stock Adjust Out)" },
  { code: "220", name: "220 — ใบรับโอนย้ายคลังสินค้า (Transfer W/h : Rec.)" },
  { code: "221", name: "221 — ใบโอนย้ายคลังสินค้า (Transfer W/h : Issue)" },
  { code: "222", name: "222 — ใบรับโอนย้ายคลังภายใน (Transfer Job Number)" },
  { code: "614", name: "614 — ใบรับสินค้าเข้าคลัง (Goods Receipt)" },
  { code: "611", name: "611 — ใบรับสินค้าทั่วไป (Stock Receiving)" },
  { code: "115", name: "115 — ใบโอนย้ายคลังสินค้า (Warehouse Transfer)" },
  { code: "112", name: "112 — ใบขาย (Sales Voucher)" },
]

function getDocBadgeColor(dcd: string) {
  switch (dcd) {
    case "221":
    case "222":
    case "220":
    case "115":
      return "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950 dark:text-blue-300"
    case "211":
    case "611":
    case "614":
      return "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300"
    case "212":
      return "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300"
    case "213":
      return "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950 dark:text-teal-300"
    case "214":
      return "bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950 dark:text-purple-300"
    case "112":
      return "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-300"
    default:
      return "bg-slate-100 text-slate-800 border-slate-300"
  }
}

function getTodayFormatted() {
  const d = new Date()
  const day = String(d.getDate()).padStart(2, "0")
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const y = String(d.getFullYear()).slice(-2)
  return `${day}/${m}/${y}`
}

export default function ICR110CPage() {
  const router = useRouter()

  // AS/400 Header Parameters (ICR11001 DSPF)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [asYear, setAsYear] = useState("26")
  const [docCodeFilter, setDocCodeFilter] = useState("ALL")
  const [docNoFrom, setDocNoFrom] = useState("")
  const [docNoTo, setDocNoTo] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Subfile State
  const [items, setItems] = useState<ICR110VoucherItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [selectedVoucherKeys, setSelectedVoucherKeys] = useState<Set<string>>(new Set())

  // Single Voucher Print Modal
  const [singlePrintModalOpen, setSinglePrintModalOpen] = useState(false)
  const [singleVoucherDetail, setSingleVoucherDetail] = useState<ICM110VoucherDetailResponse | null>(null)
  const [singleLoading, setSingleLoading] = useState(false)

  // Batch Print Modal
  const [batchPrintModalOpen, setBatchPrintModalOpen] = useState(false)
  const [batchVouchersList, setBatchVouchersList] = useState<ICM110VoucherDetailResponse[]>([])
  const [batchLoading, setBatchLoading] = useState(false)

  // Daily Movement Summary Report Modal (ICR110PT)
  const [dailyReportModalOpen, setDailyReportModalOpen] = useState(false)

  // Fetch Vouchers list
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const pFrom = docNoFrom.trim() ? parseInt(docNoFrom.trim(), 10) : undefined
      const pTo = docNoTo.trim() ? parseInt(docNoTo.trim(), 10) : undefined

      const res = await getICR110Vouchers({
        company_code: companyCode,
        branch_code: branchCode,
        year: asYear,
        doc_code: docCodeFilter,
        doc_no_from: pFrom,
        doc_no_to: pTo,
        search: searchQuery.trim() || undefined,
        limit: 500,
      })

      setItems(res.items || [])
      setSelectedVoucherKeys(new Set())
    } catch (err) {
      console.error("Error fetching ICR110 vouchers:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, asYear, docCodeFilter, docNoFrom, docNoTo, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered & Paginated items
  const filteredItems = useMemo(() => {
    let result = [...items]
    if (docCodeFilter !== "ALL") {
      result = result.filter((i) => i.doc_code === docCodeFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.doc_no.toString().includes(q) ||
          i.doc_code.toLowerCase().includes(q) ||
          (i.ref_doc && i.ref_doc.toLowerCase().includes(q)) ||
          (i.items_summary && i.items_summary.toLowerCase().includes(q)) ||
          (i.serials_summary && i.serials_summary.toLowerCase().includes(q))
      )
    }
    return result
  }, [items, docCodeFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

  // Checkbox handlers for Batch Print
  const handleToggleSelectRow = (docKey: string) => {
    setSelectedVoucherKeys((prev) => {
      const next = new Set(prev)
      if (next.has(docKey)) {
        next.delete(docKey)
      } else {
        next.add(docKey)
      }
      return next
    })
  }

  const isAllSelected = useMemo(() => {
    if (filteredItems.length === 0) return false
    return filteredItems.every((i) => selectedVoucherKeys.has(`${i.doc_code}/${i.doc_no}`))
  }, [filteredItems, selectedVoucherKeys])

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedVoucherKeys(new Set())
    } else {
      const allKeys = new Set(filteredItems.map((i) => `${i.doc_code}/${i.doc_no}`))
      setSelectedVoucherKeys(allKeys)
    }
  }

  // Open Single Voucher Print Modal
  const handleOpenSinglePrint = async (docCode: string, docNo: number) => {
    setSingleLoading(true)
    setSinglePrintModalOpen(true)
    try {
      const detail = await getICR110VoucherDetail(docCode, docNo, companyCode, branchCode)
      setSingleVoucherDetail(detail)
    } catch (err) {
      console.error("Failed to load voucher detail for printing:", err)
      alert(`ไม่สามารถดึงข้อมูลเอกสาร ${docCode}/${docNo} สำหรับพิมพ์ได้`)
      setSinglePrintModalOpen(false)
    } finally {
      setSingleLoading(false)
    }
  }

  // Open Batch Voucher Print Modal
  const handleOpenBatchPrint = async () => {
    const keys = Array.from(selectedVoucherKeys)
    if (keys.length === 0) {
      alert("กรุณาเลือกเอกสารที่ต้องการพิมพ์อย่างน้อย 1 รายการ")
      return
    }

    setBatchLoading(true)
    setBatchPrintModalOpen(true)
    try {
      const payload = keys.map((k) => {
        const [dc, dn] = k.split("/")
        return {
          doc_code: dc,
          doc_no: parseInt(dn, 10),
          company_code: companyCode,
          branch_code: branchCode,
        }
      })

      const res = await getICR110BatchVouchers(payload)
      setBatchVouchersList(res.vouchers || [])
    } catch (err) {
      console.error("Failed to fetch batch vouchers:", err)
      alert("เกิดข้อผิดพลาดในการดึงข้อมูลเอกสารแบบชุด")
      setBatchPrintModalOpen(false)
    } finally {
      setBatchLoading(false)
    }
  }

  // ─── Isolated Hidden Iframe Printing (Rule 23 in AGENTS.md) ───
  const printViaIsolatedIframe = (
    elementId: string,
    title: string,
    orientation: "portrait" | "landscape" = "portrait"
  ) => {
    const printArea = document.getElementById(elementId)
    if (!printArea) {
      alert("ไม่พบส่วนที่ต้องการพิมพ์")
      return
    }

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
          <style>
            @page {
              size: A4 ${orientation};
              margin: 8mm 10mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            }
            body {
              margin: 0;
              padding: 0;
              background: #fff;
              color: #000;
              font-size: 11px;
            }
            #print-single-voucher-area,
            .print-page,
            #print-daily-report-area {
              width: 100% !important;
              min-height: ${orientation === "landscape" ? "185mm" : "270mm"} !important;
              padding: 0 !important;
              border: none !important;
              box-shadow: none !important;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .print-page {
              page-break-after: always !important;
              break-after: page !important;
            }
            table {
              width: 100%;
              border-collapse: collapse;
            }
            th, td {
              border: 1px solid #475569;
              padding: 4px 6px;
            }
            th {
              background-color: #f1f5f9 !important;
              font-weight: bold;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-mono { font-family: monospace, Courier, monospace; }
            .font-bold { font-weight: bold; }
            .font-semibold { font-weight: 600; }
            .signatures { margin-top: 16px; page-break-inside: avoid; }
            .border { border: 1px solid #475569; }
            .border-2 { border: 2px solid #0f172a; }
            .border-b { border-bottom: 1px solid #475569; }
            .border-b-2 { border-bottom: 2px solid #0f172a; }
            .border-t { border-top: 1px solid #475569; }
            .border-t-2 { border-top: 2px solid #475569; }
            .border-dashed { border-style: dashed; }
            .bg-slate-50 { background-color: #f8fafc !important; }
            .bg-slate-100 { background-color: #f1f5f9 !important; }
            .text-slate-500 { color: #64748b; }
            .text-slate-600 { color: #475569; }
            .text-slate-700 { color: #334155; }
            .text-slate-800 { color: #1e293b; }
            .text-slate-900 { color: #0f172a; }
            .text-blue-700 { color: #1d4ed8; }
            .text-blue-800 { color: #1e40af; }
            .text-rose-700 { color: #be123c; }
            .text-rose-800 { color: #9f1239; }
            .grid { display: grid; }
            .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
            .gap-3 { gap: 12px; }
            .gap-4 { gap: 16px; }
            .space-y-1 > * + * { margin-top: 4px; }
            .p-1 { padding: 4px; }
            .p-1\\.5 { padding: 6px; }
            .p-2 { padding: 8px; }
            .p-3 { padding: 12px; }
            .pb-2 { padding-bottom: 8px; }
            .pb-3 { padding-bottom: 12px; }
            .pt-2 { padding-top: 8px; }
            .pt-4 { padding-top: 16px; }
            .mb-3 { margin-bottom: 12px; }
            .mb-4 { margin-bottom: 16px; }
            .mb-6 { margin-bottom: 24px; }
            .mt-0\\.5 { margin-top: 2px; }
            .mt-1 { margin-top: 4px; }
            .mt-3 { margin-top: 12px; }
            .my-3 { margin-top: 12px; margin-bottom: 12px; }
            .h-10 { height: 40px; }
            .flex { display: flex; }
            .justify-between { justify-content: space-between; }
            .items-start { align-items: flex-start; }
            .items-center { align-items: center; }
            .text-xs { font-size: 11px; }
            .text-sm { font-size: 13px; }
            .text-base { font-size: 15px; }
            .text-\\[10px\\] { font-size: 10px; }
            .text-\\[11px\\] { font-size: 11px; }
            .text-\\[9px\\] { font-size: 9px; }
            .rounded { border-radius: 4px; }
            .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .w-full { width: 100%; }
            .leading-tight { line-height: 1.25; }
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
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 1500)
    }, 400)
  }

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (singlePrintModalOpen) {
          setSinglePrintModalOpen(false)
        } else if (batchPrintModalOpen) {
          setBatchPrintModalOpen(false)
        } else if (dailyReportModalOpen) {
          setDailyReportModalOpen(false)
        } else {
          router.push("/inventory")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (selectedVoucherKeys.size > 0) {
          handleOpenBatchPrint()
        }
      } else if (e.key === "F9") {
        e.preventDefault()
        setDailyReportModalOpen(true)
      } else if (e.key === "Enter" && !singlePrintModalOpen && !batchPrintModalOpen && !dailyReportModalOpen) {
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, singlePrintModalOpen, batchPrintModalOpen, dailyReportModalOpen, selectedVoucherKeys])

  // Export Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICR110C",
      reportTitle: "รายงานและพิมพ์ใบสำคัญ รับ/เบิก/โอน สินค้า (Print Stock Voucher - ICM111P)",
      params: {
        "บริษัท": `${companyCode} — บ.ระยองอีซูซุเซลส์ จก.`,
        "สาขา": `${branchCode} — สำนักงานใหญ่`,
        "ปี พ.ศ.": asYear,
        "ประเภทเอกสาร": docCodeFilter,
        "ช่วงเลขที่": `${docNoFrom || "ต้นงวด"} ถึง ${docNoTo || "ปลายงวด"}`,
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "รหัสเอกสาร",
        "ประเภทเอกสาร",
        "เลขที่เอกสาร",
        "คลังต้นทาง",
        "คลังปลายทาง",
        "รหัสสินค้า / คัสซี",
        "เอกสารอ้างอิง / หมายเหตุ",
        "จำนวน",
        "มูลค่ารวม (บาท)",
        "สถานะ",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        r.doc_code,
        r.doc_code_name,
        r.doc_no,
        `${r.from_wh} (${r.from_wh_name})`,
        r.to_wh ? `${r.to_wh} (${r.to_wh_name})` : "-",
        r.serials_summary || r.items_summary || "-",
        r.ref_doc || "-",
        r.total_qty,
        r.total_amount,
        r.status === "A" ? "ปกติ" : "ยกเลิก",
      ]),
      summary: {
        "จำนวนเอกสาร": `${filteredItems.length} รายการ`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
      },
    })
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50/50 overflow-hidden select-none">
      {/* ──────────────────────────────────────────────────────────── */}
      {/* 1. AS/400 Header Parameter Control Bar (ICR11001 DSPF)         */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-none p-2.5 bg-white border-b border-slate-200 shadow-sm z-10 space-y-2">
        {/* Title & System Tag */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICR110C
            </span>
            <span className="text-sm font-bold text-slate-800">
              พิมพ์แบบฟอร์ม รับ/เบิก/โอน สินค้าเข้าคลัง (Listing Daily Internal Stock Adjustment Voucher)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden md:inline">
              [AS/400: BIKIT2 / BIKIT1 ⨝ ICM111P]
            </span>
          </div>

          <div className="flex items-center gap-2">
            {selectedVoucherKeys.size > 0 && (
              <Button
                size="sm"
                onClick={handleOpenBatchPrint}
                className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm animate-pulse"
                title="พิมพ์แบบฟอร์ม A4 ทุกใบที่เลือกต่อเนื่อง (F8)"
              >
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                พิมพ์เป็นชุด ({selectedVoucherKeys.size} ใบ) (F8)
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setDailyReportModalOpen(true)}
              className="h-7 px-2.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-50"
              title="ดูรายงานสรุปการเคลื่อนไหวสต็อกประจำวัน (F9)"
            >
              <Layers className="h-3.5 w-3.5 mr-1 text-slate-500" />
              รายงานสรุป (F9)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200 hover:bg-slate-50"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช
            </Button>
          </div>
        </div>

        {/* 2-Row Filter Bar matching DSPF ICR11001 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 pt-1 border-t border-slate-100 text-xs items-center">
          {/* Company (CMP) - Locked Red */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">บริษัท:</span>
            <div className="flex-1 font-bold text-red-700 dark:text-red-400 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs truncate">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </div>
          </div>

          {/* Branch (BRN) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">สาขา:</span>
            <div className="flex-1 font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs truncate">
              00 — สำนักงานใหญ่
            </div>
          </div>

          {/* Year (YEAR) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium whitespace-nowrap">ปี พ.ศ.:</span>
            <Input
              value={asYear}
              onChange={(e) => setAsYear(e.target.value)}
              onFocus={(e) => e.target.select()}
              maxLength={2}
              className="h-7 w-16 text-center font-mono font-bold text-xs bg-slate-50 border-slate-200"
              title="ปี พ.ศ. 2 หลัก (เช่น 26)"
            />
          </div>

          {/* Document Code (DCD) */}
          <div className="flex items-center gap-1.5 lg:col-span-2">
            <span className="text-slate-500 font-medium whitespace-nowrap">รหัสเอกสาร:</span>
            <Select
              value={docCodeFilter}
              onValueChange={(val) => {
                setDocCodeFilter(val)
                setPage(1)
                setSelectedRowIndex(null)
              }}
            >
              <SelectTrigger className="h-7 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="ประเภทเอกสาร" />
              </SelectTrigger>
              <SelectContent className="max-h-72 !bg-white dark:!bg-slate-900 border border-slate-300 shadow-2xl z-[9999]">
                {DOC_TYPES.map((dt) => (
                  <SelectItem key={dt.code} value={dt.code} className="text-xs">
                    {dt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่, แชสซี, หมายเหตุ..."
              className="h-7 pl-8 text-xs bg-slate-50 border-slate-200"
            />
          </div>
        </div>

        {/* Range Row (DNO1 - DNO2) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium">ช่วงเลขที่เอกสาร (DNO):</span>
            <Input
              value={docNoFrom}
              onChange={(e) => setDocNoFrom(e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder="จากเลขที่ (เช่น 100001)"
              className="h-6 w-32 font-mono text-xs bg-slate-50 border-slate-200"
            />
            <span className="text-slate-400 font-bold">-</span>
            <Input
              value={docNoTo}
              onChange={(e) => setDocNoTo(e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder="ถึงเลขที่ (เช่น 100050)"
              className="h-6 w-32 font-mono text-xs bg-slate-50 border-slate-200"
            />
            <Button
              size="sm"
              onClick={fetchData}
              className="h-6 px-2.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              ค้นหา (Enter)
            </Button>
            {(docNoFrom || docNoTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDocNoFrom("")
                  setDocNoTo("")
                }}
                className="h-6 px-2 text-[11px] text-slate-500 hover:text-slate-800"
              >
                ล้างช่วงเลขที่
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
            <span>
              💡 <strong>เคล็ดลับ:</strong> ดับเบิลคลิกที่แถวเพื่อเปิดดูและสั่งพิมพ์แบบฟอร์ม A4 (ICM111P) ได้ทันที
            </span>
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 2. Main Subfile Table (Screen-Fit, Monospace, Sticky Header)  */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-1 p-2.5 overflow-hidden flex flex-col min-h-0">
        <div className="flex-1 bg-white rounded border border-slate-200 shadow-sm overflow-auto">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px] select-none">
              <TableRow className="h-8">
                <TableHead className="w-10 text-center p-0">
                  <div className="flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleToggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      title={isAllSelected ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}
                    />
                  </div>
                </TableHead>
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-24 font-bold">วันที่เอกสาร</TableHead>
                <TableHead className="w-20 font-bold">รหัส</TableHead>
                <TableHead className="w-28 font-bold">เลขที่เอกสาร</TableHead>
                <TableHead className="w-48 font-bold">คลัง (ต้นทาง ➔ ปลายทาง)</TableHead>
                <TableHead className="w-48 font-bold">สินค้า / แชสซี</TableHead>
                <TableHead className="min-w-[180px] font-bold">เอกสารอ้างอิง / หมายเหตุ</TableHead>
                <TableHead className="w-20 text-center font-bold">จำนวน</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                <TableHead className="w-24 text-center font-bold">สั่งพิมพ์</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลใบสำคัญรับ-เบิก-โอน จาก AS/400 (BIKIT2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-48 text-center text-slate-400">
                    <FileText className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    ไม่พบข้อมูลเอกสารตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const docKey = `${r.doc_code}/${r.doc_no}`
                  const isChecked = selectedVoucherKeys.has(docKey)
                  const isSelected = selectedRowIndex === actualIdx

                  return (
                    <TableRow
                      key={`row-${r.company_code}-${r.branch_code}-${r.doc_code}-${r.doc_no}-${actualIdx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      onDoubleClick={() => handleOpenSinglePrint(r.doc_code, r.doc_no)}
                      className={cn(
                        "h-8 py-1 px-2 cursor-pointer transition-colors select-none",
                        isChecked
                          ? "bg-blue-50/70 border-l-2 border-l-blue-600"
                          : isSelected
                          ? "bg-slate-50 font-semibold"
                          : "hover:bg-slate-50/80 text-slate-700"
                      )}
                      title="ดับเบิลคลิกเพื่อเปิดดูและสั่งพิมพ์แบบฟอร์ม A4 (ICM111P)"
                    >
                      {/* Checkbox */}
                      <TableCell
                        className="text-center p-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleSelectRow(docKey)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </div>
                      </TableCell>

                      {/* No. */}
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>

                      {/* Date */}
                      <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                        {r.doc_date_formatted}
                      </TableCell>

                      {/* Doc Code Badge */}
                      <TableCell className="py-1">
                        <Badge
                          variant="outline"
                          className={cn("px-1.5 py-0 text-[10px] font-mono font-bold", getDocBadgeColor(r.doc_code))}
                        >
                          {r.doc_code}
                        </Badge>
                      </TableCell>

                      {/* Doc No */}
                      <TableCell className="font-mono text-[12px] font-bold text-slate-900 py-1">
                        {r.doc_no}
                      </TableCell>

                      {/* Warehouses */}
                      <TableCell className="py-1 text-[11px] text-slate-700 truncate max-w-[190px]">
                        <span className="font-semibold text-slate-900">{r.from_wh}</span>
                        {r.from_wh_name ? ` (${r.from_wh_name})` : ""}
                        {r.to_wh && (
                          <>
                            <ArrowRight className="inline-block h-3 w-3 mx-1 text-slate-400" />
                            <span className="font-semibold text-blue-700">{r.to_wh}</span>
                            {r.to_wh_name ? ` (${r.to_wh_name})` : ""}
                          </>
                        )}
                      </TableCell>

                      {/* Items / Chassis summary */}
                      <TableCell className="py-1 text-[11px] font-mono text-slate-700 truncate max-w-[190px]">
                        {r.serials_summary ? (
                          <span className="text-blue-700 font-bold">{r.serials_summary}</span>
                        ) : r.items_summary ? (
                          <span>{r.items_summary}</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </TableCell>

                      {/* Ref / Remarks */}
                      <TableCell className="py-1 text-slate-800 font-medium truncate max-w-[220px]">
                        {r.ref_doc || "-"}
                      </TableCell>

                      {/* Total Qty */}
                      <TableCell className="text-center font-mono text-[11px] text-slate-700 py-1">
                        <strong>{r.total_qty.toLocaleString()}</strong>{" "}
                        <span className="text-[10px] text-slate-500">
                          ({r.line_count} รายการ)
                        </span>
                      </TableCell>

                      {/* Total Amount */}
                      <TableCell className="text-right font-mono text-[12px] font-bold text-rose-700 py-1">
                        {formatCurrency(r.total_amount)}
                      </TableCell>

                      {/* Status */}
                      <TableCell className="text-center py-1">
                        {r.status === "A" ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ปกติ
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            ยกเลิก
                          </span>
                        )}
                      </TableCell>

                      {/* Print Button */}
                      <TableCell className="text-center py-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenSinglePrint(r.doc_code, r.doc_no)
                          }}
                          className="h-6 px-2 text-[11px] text-blue-700 hover:bg-blue-50 hover:text-blue-800"
                          title="พิมพ์แบบฟอร์ม A4 (ICM111P)"
                        >
                          <Printer className="h-3 w-3 mr-1" /> พิมพ์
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

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 3. Sticky Bottom Action Bar                                  */}
      {/* ──────────────────────────────────────────────────────────── */}
      <div className="flex-none bg-white border-t border-slate-200 px-4 py-2 shadow-md flex items-center justify-between gap-4 text-xs z-20">
        <div className="flex items-center gap-4 text-slate-600">
          <span>
            เอกสารทั้งหมด: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> รายการ
          </span>
          {selectedVoucherKeys.size > 0 && (
            <span className="text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              เลือกแล้ว: <strong className="font-mono">{selectedVoucherKeys.size}</strong> ใบ
            </span>
          )}
          <span>
            มูลค่ารวม:{" "}
            <strong className="text-rose-700 font-mono text-sm">{formatCurrency(totalAmount)}</strong> บาท
          </span>
        </div>

        {/* Pagination */}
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
            หน้า {page} / {totalPages}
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

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {selectedVoucherKeys.size > 0 && (
            <Button
              size="sm"
              onClick={handleOpenBatchPrint}
              className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์เป็นชุด (F8)
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            title="ส่งออกรายงาน Excel (F6)"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (F6)
          </Button>

          <Button
            size="sm"
            onClick={() => router.push("/inventory")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
            title="ออกจากโปรแกรม (F3)"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 4. Single Voucher Print Preview Modal (ICM111P Layout)        */}
      {/* ──────────────────────────────────────────────────────────── */}
      <Dialog open={singlePrintModalOpen} onOpenChange={setSinglePrintModalOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-slate-100 max-h-[95vh] flex flex-col">
          <DialogHeader className="p-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-400" />
              ตัวอย่างพิมพ์แบบฟอร์มเอกสาร (ICM111P) —{" "}
              {singleVoucherDetail?.header.doc_code_name || "แบบฟอร์มเอกสารคลังสินค้า"}
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() =>
                  printViaIsolatedIframe(
                    "print-single-voucher-area",
                    `พิมพ์เอกสาร ${singleVoucherDetail?.header.doc_code || ""}-${singleVoucherDetail?.header.doc_no || ""}`
                  )
                }
                className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                พิมพ์เอกสาร A4
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSinglePrintModalOpen(false)}
                className="h-7 text-xs bg-white text-slate-800 hover:bg-slate-100 border-slate-300"
              >
                ปิด (F3)
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-4 flex justify-center">
            {singleLoading ? (
              <div className="p-12 text-center text-slate-500">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                กำลังโหลดรายละเอียดแบบฟอร์มเอกสาร...
              </div>
            ) : singleVoucherDetail ? (
              <div
                id="print-single-voucher-area"
                className="bg-white w-[210mm] min-h-[297mm] p-8 shadow-md border border-slate-300 text-slate-800 text-xs flex flex-col justify-between"
              >
                <div>
                  {/* Company Header */}
                  <div className="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between items-start">
                    <div>
                      <h1 className="text-base font-bold text-slate-900 leading-tight">
                        บริษัท ระยองอีซูซุเซลส์ จำกัด
                      </h1>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        สำนักงานใหญ่ 99 หมู่ 1 ถ.สุขุมวิท ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000
                      </div>
                      <div className="text-[11px] text-slate-600">
                        เลขประจำตัวผู้เสียภาษี: 0215536000085
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="border-2 border-slate-800 px-3 py-1.5 rounded bg-slate-50 inline-block text-center">
                        <div className="text-sm font-bold text-slate-900">
                          {singleVoucherDetail.header.doc_code_name}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          รหัสเอกสาร: {singleVoucherDetail.header.doc_code}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Header Meta Box */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-400 p-3 bg-slate-50/50 mb-4 rounded">
                    <div className="space-y-1">
                      <div>
                        <span className="text-slate-500">เลขที่เอกสาร:</span>{" "}
                        <strong className="font-mono text-sm font-bold text-slate-900">
                          {singleVoucherDetail.header.doc_code}-{singleVoucherDetail.header.doc_no}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">วันที่เอกสาร:</span>{" "}
                        <strong className="font-mono">{singleVoucherDetail.header.doc_date_formatted}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">งวดบัญชี:</span>{" "}
                        <strong className="font-mono">{singleVoucherDetail.header.period}</strong>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div>
                        <span className="text-slate-500">การเคลื่อนไหว:</span>{" "}
                        <strong>
                          [{singleVoucherDetail.header.movement_code}] {singleVoucherDetail.header.movement_name}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">คลังต้นทาง:</span>{" "}
                        <strong>
                          {singleVoucherDetail.header.from_whs}{" "}
                          {singleVoucherDetail.header.from_whs_name ? `(${singleVoucherDetail.header.from_whs_name})` : ""}
                        </strong>
                      </div>
                      {singleVoucherDetail.header.to_whs && (
                        <div>
                          <span className="text-slate-500">คลังปลายทาง:</span>{" "}
                          <strong>
                            {singleVoucherDetail.header.to_whs}{" "}
                            {singleVoucherDetail.header.to_whs_name ? `(${singleVoucherDetail.header.to_whs_name})` : ""}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>

                  {singleVoucherDetail.header.description && (
                    <div className="mb-3 text-[11px] text-slate-700 bg-slate-50 p-2 border border-slate-300 rounded">
                      <strong>หมายเหตุ/คำอธิบาย:</strong> {singleVoucherDetail.header.description}
                    </div>
                  )}

                  {/* Line Items Table */}
                  <table className="w-full border-collapse border border-slate-400 text-xs mb-4">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-400 text-[11px]">
                        <th className="border border-slate-400 p-1.5 w-10 text-center">ลำดับ</th>
                        <th className="border border-slate-400 p-1.5 w-24">รหัสสินค้า</th>
                        <th className="border border-slate-400 p-1.5">รายการสินค้า / รายละเอียด</th>
                        <th className="border border-slate-400 p-1.5 w-28">แชสซี / ซีเรียล</th>
                        <th className="border border-slate-400 p-1.5 w-16 text-right">จำนวน</th>
                        <th className="border border-slate-400 p-1.5 w-14 text-center">หน่วย</th>
                        <th className="border border-slate-400 p-1.5 w-24 text-right">ราคา/หน่วย</th>
                        <th className="border border-slate-400 p-1.5 w-28 text-right">จำนวนเงิน (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {singleVoucherDetail.items.map((it: ICM110LineItem, idx: number) => (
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
                          {singleVoucherDetail.header.total_qty.toLocaleString()}
                        </td>
                        <td className="border border-slate-400 p-2 text-center">ชิ้น</td>
                        <td className="border border-slate-400 p-2"></td>
                        <td className="border border-slate-400 p-2 text-right font-mono text-sm text-slate-900">
                          {formatCurrency(singleVoucherDetail.header.total_amount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>

                  {/* Thai Baht Text Box */}
                  <div className="border border-slate-400 p-2 bg-slate-50 font-semibold mb-6 flex justify-between text-xs">
                    <span>( ตัวอักษร: )</span>
                    <span className="font-bold text-slate-800">
                      {thaiBahtText(singleVoucherDetail.header.total_amount)}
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
                    Report Reference: HTLLIB/ICM111P | Printed Date: {getTodayFormatted()}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 5. Batch Voucher Print Modal (Continuous A4 Pages)           */}
      {/* ──────────────────────────────────────────────────────────── */}
      <Dialog open={batchPrintModalOpen} onOpenChange={setBatchPrintModalOpen}>
        <DialogContent className="max-w-5xl p-0 overflow-hidden bg-slate-100 max-h-[96vh] flex flex-col">
          <DialogHeader className="p-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-400" />
              พิมพ์แบบฟอร์มเอกสารเป็นชุด (Batch Print — {batchVouchersList.length} ใบ)
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() =>
                  printViaIsolatedIframe(
                    "print-batch-vouchers-container",
                    `พิมพ์แบบฟอร์มเอกสารเป็นชุด (${batchVouchersList.length} ใบ)`,
                    "portrait"
                  )
                }
                className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                สั่งพิมพ์ทั้งหมด {batchVouchersList.length} ใบ (A4)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBatchPrintModalOpen(false)}
                className="h-7 text-xs bg-white text-slate-800 hover:bg-slate-100 border-slate-300"
              >
                ปิด (F3)
              </Button>
            </div>
          </DialogHeader>

          <div id="print-batch-vouchers-container" className="flex-1 overflow-auto p-4 flex flex-col items-center gap-6">
            {batchLoading ? (
              <div className="p-16 text-center text-slate-500">
                <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-3 text-blue-500" />
                กำลังรวบรวมแบบฟอร์มเอกสารทุกใบที่เลือก...
              </div>
            ) : batchVouchersList.length === 0 ? (
              <div className="p-16 text-center text-slate-500">
                ไม่พบข้อมูลเอกสารสำหรับพิมพ์
              </div>
            ) : (
              batchVouchersList.map((vDetail, vIdx) => (
                <div
                  key={`batch-v-${vIdx}`}
                  className="bg-white w-[210mm] min-h-[297mm] p-8 shadow-md border border-slate-300 text-slate-800 text-xs flex flex-col justify-between print-page"
                  style={{ pageBreakAfter: "always", breakAfter: "page" }}
                >
                  <div>
                    {/* Company Header */}
                    <div className="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between items-start">
                      <div>
                        <h1 className="text-base font-bold text-slate-900 leading-tight">
                          บริษัท ระยองอีซูซุเซลส์ จำกัด
                        </h1>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          สำนักงานใหญ่ 99 หมู่ 1 ถ.สุขุมวิท ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000
                        </div>
                        <div className="text-[11px] text-slate-600">
                          เลขประจำตัวผู้เสียภาษี: 0215536000085
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="border-2 border-slate-800 px-3 py-1.5 rounded bg-slate-50 inline-block text-center">
                          <div className="text-sm font-bold text-slate-900">
                            {vDetail.header.doc_code_name}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            รหัสเอกสาร: {vDetail.header.doc_code} (ใบที่ {vIdx + 1}/{batchVouchersList.length})
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Header Meta Box */}
                    <div className="grid grid-cols-2 gap-4 border border-slate-400 p-3 bg-slate-50/50 mb-4 rounded">
                      <div className="space-y-1">
                        <div>
                          <span className="text-slate-500">เลขที่เอกสาร:</span>{" "}
                          <strong className="font-mono text-sm font-bold text-slate-900">
                            {vDetail.header.doc_code}-{vDetail.header.doc_no}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">วันที่เอกสาร:</span>{" "}
                          <strong className="font-mono">{vDetail.header.doc_date_formatted}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500">งวดบัญชี:</span>{" "}
                          <strong className="font-mono">{vDetail.header.period}</strong>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div>
                          <span className="text-slate-500">การเคลื่อนไหว:</span>{" "}
                          <strong>
                            [{vDetail.header.movement_code}] {vDetail.header.movement_name}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">คลังต้นทาง:</span>{" "}
                          <strong>
                            {vDetail.header.from_whs}{" "}
                            {vDetail.header.from_whs_name ? `(${vDetail.header.from_whs_name})` : ""}
                          </strong>
                        </div>
                        {vDetail.header.to_whs && (
                          <div>
                            <span className="text-slate-500">คลังปลายทาง:</span>{" "}
                            <strong>
                              {vDetail.header.to_whs}{" "}
                              {vDetail.header.to_whs_name ? `(${vDetail.header.to_whs_name})` : ""}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>

                    {vDetail.header.description && (
                      <div className="mb-3 text-[11px] text-slate-700 bg-slate-50 p-2 border border-slate-300 rounded">
                        <strong>หมายเหตุ/คำอธิบาย:</strong> {vDetail.header.description}
                      </div>
                    )}

                    {/* Line Items Table */}
                    <table className="w-full border-collapse border border-slate-400 text-xs mb-4">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-400 text-[11px]">
                          <th className="border border-slate-400 p-1.5 w-10 text-center">ลำดับ</th>
                          <th className="border border-slate-400 p-1.5 w-24">รหัสสินค้า</th>
                          <th className="border border-slate-400 p-1.5">รายการสินค้า / รายละเอียด</th>
                          <th className="border border-slate-400 p-1.5 w-28">แชสซี / ซีเรียล</th>
                          <th className="border border-slate-400 p-1.5 w-16 text-right">จำนวน</th>
                          <th className="border border-slate-400 p-1.5 w-14 text-center">หน่วย</th>
                          <th className="border border-slate-400 p-1.5 w-24 text-right">ราคา/หน่วย</th>
                          <th className="border border-slate-400 p-1.5 w-28 text-right">จำนวนเงิน (บาท)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vDetail.items.map((it: ICM110LineItem, idx: number) => (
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
                            {vDetail.header.total_qty.toLocaleString()}
                          </td>
                          <td className="border border-slate-400 p-2 text-center">ชิ้น</td>
                          <td className="border border-slate-400 p-2"></td>
                          <td className="border border-slate-400 p-2 text-right font-mono text-sm text-slate-900">
                            {formatCurrency(vDetail.header.total_amount)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>

                    {/* Thai Baht Text Box */}
                    <div className="border border-slate-400 p-2 bg-slate-50 font-semibold mb-6 flex justify-between text-xs">
                      <span>( ตัวอักษร: )</span>
                      <span className="font-bold text-slate-800">
                        {thaiBahtText(vDetail.header.total_amount)}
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
                      Report Reference: HTLLIB/ICM111P | Printed Date: {getTodayFormatted()}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* 6. Daily Movement Summary Report Modal (ICR110PT Layout)     */}
      {/* ──────────────────────────────────────────────────────────── */}
      <Dialog open={dailyReportModalOpen} onOpenChange={setDailyReportModalOpen}>
        <DialogContent className="max-w-5xl p-0 overflow-hidden bg-slate-100 max-h-[95vh] flex flex-col">
          <DialogHeader className="p-3 bg-slate-900 text-white flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-400" />
              สมุดรายวันการเคลื่อนไหวสินค้าคงคลัง (Listing Daily Stock Movement - ICR110PT)
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() =>
                  printViaIsolatedIframe(
                    "print-daily-report-area",
                    "สมุดรายวันการเคลื่อนไหวสินค้าคงคลัง (ICR110PT)",
                    "landscape"
                  )
                }
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                <Printer className="h-3.5 w-3.5 mr-1.5" />
                พิมพ์รายงาน A4 แนวนอน
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDailyReportModalOpen(false)}
                className="h-7 text-xs bg-white text-slate-800 hover:bg-slate-100 border-slate-300"
              >
                ปิด (F3)
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-4 flex justify-center">
            <div
              id="print-daily-report-area"
              className="bg-white w-[297mm] min-h-[210mm] p-8 shadow-md border border-slate-300 text-slate-800 text-xs flex flex-col justify-between"
            >
              <div>
                {/* AS/400 Report Header */}
                <div className="border-b-2 border-slate-800 pb-2 mb-3">
                  <div className="flex justify-between items-start text-xs font-mono">
                    <div>
                      <div><strong>Invent - ICR110</strong></div>
                      <div>Proc.Date: <strong>{getTodayFormatted()}</strong></div>
                    </div>
                    <div className="text-center">
                      <div className="text-sm font-bold">Rayong Isuzu Sales Co., Ltd.</div>
                      <div className="text-xs font-semibold">Listing Daily Stock Movement</div>
                      <div className="text-[11px] text-slate-600">
                        Company: <strong>99 — บ.ระยองอีซูซุเซลส์ จก.</strong> | Branch: <strong>00 — สำนักงานใหญ่</strong>
                      </div>
                    </div>
                    <div className="text-right">
                      <div>Page: <strong>1</strong></div>
                      <div>AS DATE: <strong>{getTodayFormatted()}</strong></div>
                    </div>
                  </div>
                </div>

                {/* Report Table */}
                <table className="w-full border-collapse border border-slate-400 text-[11px] mb-4">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-400 font-semibold text-slate-800">
                      <th className="border border-slate-400 p-1 text-center w-8">No.</th>
                      <th className="border border-slate-400 p-1 w-18">Doc.Date</th>
                      <th className="border border-slate-400 p-1 w-12 text-center">Code</th>
                      <th className="border border-slate-400 p-1 w-20">Doc.No</th>
                      <th className="border border-slate-400 p-1 w-24">Wh (Frm ➔ To)</th>
                      <th className="border border-slate-400 p-1 w-28">Chassis / Serial</th>
                      <th className="border border-slate-400 p-1">Description / Remarks</th>
                      <th className="border border-slate-400 p-1 w-16 text-right">Qty</th>
                      <th className="border border-slate-400 p-1 w-24 text-right">Total Amount</th>
                      <th className="border border-slate-400 p-1 w-14 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((it, idx) => (
                      <tr key={idx} className="border-b border-slate-300 font-mono">
                        <td className="border border-slate-300 p-1 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 p-1">{it.doc_date_formatted}</td>
                        <td className="border border-slate-300 p-1 text-center font-bold text-blue-700">{it.doc_code}</td>
                        <td className="border border-slate-300 p-1 font-bold text-slate-900">{it.doc_no}</td>
                        <td className="border border-slate-300 p-1 text-[10px]">
                          {it.from_wh} {it.to_wh ? `➔ ${it.to_wh}` : ""}
                        </td>
                        <td className="border border-slate-300 p-1 font-bold text-blue-800 text-[10px]">
                          {it.serials_summary || it.items_summary || "-"}
                        </td>
                        <td className="border border-slate-300 p-1 font-sans text-slate-700 truncate max-w-[200px]">
                          {it.ref_doc || "-"}
                        </td>
                        <td className="border border-slate-300 p-1 text-right font-bold">{it.total_qty.toLocaleString()}</td>
                        <td className="border border-slate-300 p-1 text-right font-bold text-rose-700">
                          {formatCurrency(it.total_amount)}
                        </td>
                        <td className="border border-slate-300 p-1 text-center text-[10px]">
                          {it.status === "A" ? "Active" : "Void"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                      <td colSpan={7} className="border border-slate-400 p-1.5 text-right font-sans">
                        รวมทั้งสิ้น ({filteredItems.length} รายการ):
                      </td>
                      <td className="border border-slate-400 p-1.5 text-right font-mono">
                        {filteredItems.reduce((acc, c) => acc + c.total_qty, 0).toLocaleString()}
                      </td>
                      <td className="border border-slate-400 p-1.5 text-right font-mono text-rose-800">
                        {formatCurrency(totalAmount)}
                      </td>
                      <td className="border border-slate-400 p-1.5"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-400 flex justify-between items-center text-[10px] text-slate-500 font-mono">
                <div>*** End Of Report ***</div>
                <div>User ID: SYSADMIN | WSID: WS01 | Ref: DAYSRC/ICR110PT</div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
