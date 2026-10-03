"use client"

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Printer,
  FileSpreadsheet,
  Search,
  RotateCcw,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Filter,
  ArrowUpDown,
  Car,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  Building2,
  DollarSign,
  User,
  Calendar,
  Receipt,
  FileCheck,
  LogOut,
} from "lucide-react"

import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  getCarArOutstanding,
  getCarArOutstandingDetail,
  CarArOutstandingItem,
  CarArReceiptItem,
} from "@/lib/api"
import { exportReportToExcel, ReportExportOptions } from "@/lib/report-exporter"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"

const PAGE_SIZE = 10

const COMPANY_OPTIONS = [
  { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
  { code: "88", name: "บ.ระยองอีซูซุเซลส์ จก. (สาขา)" },
]

const BRANCH_OPTIONS = [
  { code: "ALL", name: "ทุกสาขา (All Branches)" },
  { code: "00", name: "00 — สำนักงานใหญ่" },
  { code: "01", name: "01 — สาขาปลวกแดง" },
]

const DEPARTMENT_OPTIONS = [
  { code: "ALL", name: "ทุกแผนก (All Departments)" },
  { code: "01", name: "01 — ฝ่ายขายรถยนต์" },
  { code: "11", name: "11 — ฝ่ายขาย" },
  { code: "18", name: "18 — สาขา CK" },
  { code: "20", name: "20 — สาขามาบตาพุด" },
  { code: "22", name: "22 — สาขา CK เซลล์" },
]

const DOC_CODE_OPTIONS = [
  { code: "ALL", name: "ทุกประเภทเอกสาร (All Documents)" },
  { code: "102", name: "102 — เอกสารคำขอซื้อรถยนต์ (Car Booking Order)" },
  { code: "115", name: "115 — เอกสารอนุมัติขายรถยนต์ (Approved Sales)" },
  { code: "123", name: "123 — เอกสารต่อประกันภัยปีถัดไป (Insurance)" },
  { code: "124", name: "124 — เอกสารต่อทะเบียนปีถัดไป (Registration)" },
  { code: "503", name: "503 — การติดตั้งของแถม (Accessories)" },
]

const SORT_OPTIONS = [
  { code: "1", name: "1 — รหัสลูกค้า (Customer Code)" },
  { code: "2", name: "2 — เลขที่เอกสาร (Document No.)" },
  { code: "3", name: "3 — วันที่เอกสาร (Document Date)" },
  { code: "4", name: "4 — ยอดคงค้างมากไปน้อย (Outstanding Balance)" },
]

const REPORT_TYPE_OPTIONS = [
  { code: "1", name: "1 — ภาษาไทย (Thai)" },
  { code: "2", name: "2 — ภาษาอังกฤษ (English)" },
  { code: "3", name: "3 — ทั้งสองภาษา (Both)" },
]

export default function CRR250CPage() {
  const router = useRouter()
  const printFrameRef = useRef<HTMLIFrameElement>(null)

  // Filters State per AS/400 CRR25001
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("ALL")
  const [departmentCode, setDepartmentCode] = useState<string>("ALL")
  const [docCode, setDocCode] = useState<string>("ALL")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [customerFrom, setCustomerFrom] = useState<string>("")
  const [customerTo, setCustomerTo] = useState<string>("")
  const [docNoFrom, setDocNoFrom] = useState<string>("")
  const [docNoTo, setDocNoTo] = useState<string>("")
  const [outstandingOnly, setOutstandingOnly] = useState<boolean>(true)
  const [sortBy, setSortBy] = useState<string>("1")
  const [reportType, setReportType] = useState<string>("1")
  const [search, setSearch] = useState<string>("")

  // Data & Pagination
  const [items, setItems] = useState<CarArOutstandingItem[]>([])
  const [totalRecords, setTotalRecords] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [loading, setLoading] = useState<boolean>(true)
  const [summary, setSummary] = useState({
    total_records: 0,
    total_amount: 0,
    total_balance: 0,
    total_paid: 0,
  })

  // Detail Modal State
  const [selectedDoc, setSelectedDoc] = useState<CarArOutstandingItem | null>(null)
  const [modalLoading, setModalLoading] = useState<boolean>(false)
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false)

  const pageBalance = useMemo(
    () => items.reduce((acc, it) => acc + (it.balance || 0), 0),
    [items]
  )
  const pageAmount = useMemo(
    () => items.reduce((acc, it) => acc + (it.amount || 0), 0),
    [items]
  )

  // Fetch Data Function
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const res = await getCarArOutstanding({
        company_code: companyCode,
        branch_code: branchCode === "ALL" ? undefined : branchCode,
        department_code: departmentCode === "ALL" ? undefined : departmentCode,
        doc_code: docCode === "ALL" ? undefined : docCode,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        customer_from: customerFrom || undefined,
        customer_to: customerTo || undefined,
        doc_no_from: docNoFrom ? parseInt(docNoFrom) : undefined,
        doc_no_to: docNoTo ? parseInt(docNoTo) : undefined,
        outstanding_only: outstandingOnly,
        select_by: sortBy,
        report_type: reportType,
        search: search.trim() || undefined,
        page: currentPage,
        page_size: PAGE_SIZE,
      })

      setItems(res.items || [])
      setTotalRecords(res.total || 0)
      setTotalPages(res.total_pages || 1)
      if (res.summary) {
        setSummary(res.summary)
      }
    } catch (err) {
      console.error("Error fetching CRR250C data:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [
    companyCode,
    branchCode,
    departmentCode,
    docCode,
    dateFrom,
    dateTo,
    customerFrom,
    customerTo,
    docNoFrom,
    docNoTo,
    outstandingOnly,
    sortBy,
    reportType,
    search,
    currentPage,
  ])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Reset Filters
  const handleResetFilters = () => {
    setCompanyCode("99")
    setBranchCode("ALL")
    setDepartmentCode("ALL")
    setDocCode("ALL")
    setDateFrom("")
    setDateTo("")
    setCustomerFrom("")
    setCustomerTo("")
    setDocNoFrom("")
    setDocNoTo("")
    setOutstandingOnly(true)
    setSortBy("1")
    setReportType("1")
    setSearch("")
    setCurrentPage(1)
  }

  // Open Detail Modal
  const handleOpenDetail = async (row: CarArOutstandingItem) => {
    try {
      setModalLoading(true)
      setShowDetailModal(true)
      setSelectedDoc(row)
      const detail = await getCarArOutstandingDetail(
        row.doc_no,
        row.doc_code,
        row.company_code,
        row.branch_code
      )
      setSelectedDoc(detail)
    } catch (err) {
      console.error("Error loading detail:", err)
    } finally {
      setModalLoading(false)
    }
  }

  // Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (showDetailModal) {
          setShowDetailModal(false)
        } else {
          router.push("/car-sales")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F8") {
        e.preventDefault()
        if (showDetailModal && selectedDoc) {
          handlePrintVoucher(selectedDoc)
        } else {
          handlePrintReport()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [showDetailModal, selectedDoc, router, fetchData])

  // Single Voucher / Statement Print Engine (CRM250P / CRM240P)
  const handlePrintVoucher = (doc: CarArOutstandingItem) => {
    const thaiWords = thaiBahtText(doc.balance)
    const companyTitle =
      doc.company_code === "88"
        ? "บริษัท ระยองอีซูซุเซลส์ จำกัด (สาขา)"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>ใบแจ้งหนี้คงค้าง / ใบสำคัญ — ${doc.doc_no}</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          body {
            font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 13px;
            color: #0f172a;
            margin: 0;
            line-height: 1.5;
          }
          .header-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          .header-table td { vertical-align: top; }
          .company-title { font-size: 18px; font-weight: bold; color: #0284c7; }
          .report-title { font-size: 16px; font-weight: bold; margin-top: 4px; }
          .meta-text { font-size: 11px; color: #475569; }
          .badge {
            display: inline-block;
            padding: 3px 8px;
            border-radius: 4px;
            font-size: 11px;
            font-weight: 600;
          }
          .badge-unpaid { background: #fee2e2; color: #991b1b; }
          .badge-partial { background: #fef3c7; color: #92400e; }
          .badge-paid { background: #dcfce7; color: #166534; }
          .box-container {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 10px 14px;
            margin-bottom: 12px;
            background: #f8fafc;
          }
          .box-title {
            font-weight: bold;
            font-size: 12px;
            color: #1e293b;
            border-bottom: 1px dashed #cbd5e1;
            padding-bottom: 4px;
            margin-bottom: 8px;
            text-transform: uppercase;
          }
          .grid-2 { display: flex; gap: 12px; }
          .grid-2 > div { flex: 1; }
          .data-row { display: flex; margin-bottom: 4px; font-size: 12px; }
          .data-label { width: 130px; color: #64748b; font-weight: 500; }
          .data-value { flex: 1; color: #0f172a; font-weight: 600; }
          .data-value-highlight { color: #0284c7; }
          table.data-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
            font-size: 12px;
          }
          table.data-table th, table.data-table td {
            border: 1px solid #cbd5e1;
            padding: 6px 8px;
          }
          table.data-table th { background: #f1f5f9; font-weight: bold; text-align: center; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .financial-summary {
            margin-top: 14px;
            border: 2px solid #0284c7;
            border-radius: 6px;
            padding: 10px 14px;
            background: #f0f9ff;
          }
          .financial-row {
            display: flex;
            justify-content: space-between;
            padding: 4px 0;
            font-size: 13px;
          }
          .financial-total {
            border-top: 1.5px solid #0284c7;
            margin-top: 6px;
            padding-top: 6px;
            font-size: 15px;
            font-weight: bold;
            color: #0369a1;
          }
          .baht-text {
            background: #e0f2fe;
            padding: 6px 10px;
            border-radius: 4px;
            font-weight: bold;
            color: #0369a1;
            font-size: 12px;
            margin-top: 6px;
            text-align: center;
          }
          .signatures {
            margin-top: 30px;
            display: flex;
            justify-content: space-between;
          }
          .sig-box {
            width: 30%;
            text-align: center;
            font-size: 11px;
            color: #334155;
          }
          .sig-line {
            border-bottom: 1px solid #475569;
            height: 45px;
            margin-bottom: 6px;
          }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td>
              <div class="company-title">${companyTitle}</div>
              <div class="report-title">ใบแจ้งหนี้คงค้าง / ใบสำคัญแสดงยอดคงค้าง (CRM250P)</div>
              <div class="meta-text">สาขา: ${doc.branch_name || "สำนักงานใหญ่"} | แผนก: ${doc.department_name || doc.department_code}</div>
            </td>
            <td class="text-right">
              <div class="meta-text">เลขที่เอกสาร: <strong style="font-size: 14px; color:#0f172a;">${doc.doc_no}</strong></div>
              <div class="meta-text">ประเภท: <strong>${doc.doc_name}</strong></div>
              <div class="meta-text">วันที่เอกสาร: <strong>${doc.doc_date || "-"}</strong></div>
              <div class="meta-text">วันครบกำหนด: <strong>${doc.due_date || "-"}</strong></div>
              <div style="margin-top:4px;">
                <span class="badge ${
                  doc.balance <= 0
                    ? "badge-paid"
                    : doc.paid_amount > 0
                    ? "badge-partial"
                    : "badge-unpaid"
                }">
                  ${doc.payment_status_text}
                </span>
              </div>
            </td>
          </tr>
        </table>

        <div class="grid-2">
          <!-- Customer Box -->
          <div class="box-container">
            <div class="box-title">ข้อมูลลูกค้า (Customer Information)</div>
            <div class="data-row">
              <span class="data-label">รหัสลูกค้า:</span>
              <span class="data-value">${doc.customer_code}</span>
            </div>
            <div class="data-row">
              <span class="data-label">ชื่อลูกค้า:</span>
              <span class="data-value data-value-highlight">${doc.customer_name}</span>
            </div>
            <div class="data-row">
              <span class="data-label">เลขประจำตัวผู้เสียภาษี:</span>
              <span class="data-value">${doc.customer_tax_id || "-"}</span>
            </div>
            <div class="data-row">
              <span class="data-label">ที่อยู่:</span>
              <span class="data-value">${doc.customer_address1 || doc.customer_address2 || "-"}</span>
            </div>
            <div class="data-row">
              <span class="data-label">เบอร์โทรศัพท์:</span>
              <span class="data-value">${doc.customer_phone || "-"}</span>
            </div>
          </div>

          <!-- Vehicle Box (If Available) -->
          <div class="box-container">
            <div class="box-title">ข้อมูลรถยนต์ / รายการอ้างอิง (Vehicle Details)</div>
            <div class="data-row">
              <span class="data-label">เลขที่คำขอซื้อ:</span>
              <span class="data-value">${doc.order_no || doc.doc_no}</span>
            </div>
            <div class="data-row">
              <span class="data-label">รุ่นรถยนต์:</span>
              <span class="data-value">${doc.model_name || doc.model_code || "-"}</span>
            </div>
            <div class="data-row">
              <span class="data-label">เลขคัสซี (Chassis):</span>
              <span class="data-value font-mono">${doc.chassis_no || "-"}</span>
            </div>
            <div class="data-row">
              <span class="data-label">สีรถยนต์:</span>
              <span class="data-value">${doc.color_name || doc.color_code || "-"}</span>
            </div>
            <div class="data-row">
              <span class="data-label">เลขเครื่องยนต์:</span>
              <span class="data-value font-mono">${doc.engine_no || "-"}</span>
            </div>
          </div>
        </div>

        <!-- Receipts / Clearing History -->
        <div class="box-container" style="background:#fff; margin-top: 4px;">
          <div class="box-title">ประวัติการชำระเงิน / ตัดรับชำระ (Payment Receipts & Clearing - BIKAM5)</div>
          ${
            doc.receipts && doc.receipts.length > 0
              ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 50px;">ลำดับ</th>
                  <th style="width: 120px;">ประเภทเอกสาร</th>
                  <th style="width: 110px;">เลขที่ใบเสร็จ</th>
                  <th style="width: 110px;">วันที่ชำระ</th>
                  <th class="text-right">จำนวนเงินที่ชำระ (บาท)</th>
                </tr>
              </thead>
              <tbody>
                ${doc.receipts
                  .map(
                    (rc, idx) => `
                  <tr>
                    <td class="text-center">${idx + 1}</td>
                    <td>${rc.receipt_doc_name} (${rc.receipt_doc_code})</td>
                    <td class="text-center font-mono font-bold">${rc.receipt_no}</td>
                    <td class="text-center">${rc.receipt_date || "-"}</td>
                    <td class="text-right font-bold text-emerald-700">${formatCurrency(rc.receipt_amount)}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          `
              : `<div style="padding: 10px; text-align: center; color: #94a3b8; font-style: italic;">ยังไม่มีประวัติการตัดรับชำระเงินสำหรับเอกสารนี้</div>`
          }
        </div>

        <!-- Financial Summary -->
        <div class="financial-summary">
          <div class="financial-row">
            <span>ยอดเงินรวมตามเอกสาร (Original Amount):</span>
            <strong style="font-size: 14px;">${formatCurrency(doc.amount)} บาท</strong>
          </div>
          <div class="financial-row" style="color: #059669;">
            <span>หัก: จำนวนเงินที่ชำระแล้ว (Paid Amount):</span>
            <strong>- ${formatCurrency(doc.paid_amount)} บาท</strong>
          </div>
          <div class="financial-row financial-total">
            <span>ยอดคงค้างสุทธิที่ต้องชำระ (Outstanding Balance):</span>
            <span style="font-size: 16px;">${formatCurrency(doc.balance)} บาท</span>
          </div>
          <div class="baht-text">
            (ตัวหนังสือ: ${thaiWords})
          </div>
        </div>

        <!-- Signatures -->
        <div class="signatures">
          <div class="sig-box">
            <div class="sig-line"></div>
            <div>ผู้รับวางบิล / ลูกค้า</div>
            <div style="font-size: 10px; color:#64748b; margin-top:2px;">วันที่: ......./......./.......</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div>พนักงานขาย / ผู้ส่งมอบ</div>
            <div style="font-size: 10px; color:#64748b; margin-top:2px;">วันที่: ......./......./.......</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div>สมุห์บัญชี / ผู้มีอำนาจลงนาม</div>
            <div style="font-size: 10px; color:#64748b; margin-top:2px;">วันที่: ......./......./.......</div>
          </div>
        </div>
      </body>
      </html>
    `

    if (printFrameRef.current) {
      const iframeDoc =
        printFrameRef.current.contentDocument ||
        printFrameRef.current.contentWindow?.document
      if (iframeDoc) {
        iframeDoc.open()
        iframeDoc.write(html)
        iframeDoc.close()
        setTimeout(() => {
          printFrameRef.current?.contentWindow?.focus()
          printFrameRef.current?.contentWindow?.print()
        }, 300)
      }
    }
  }

  // Full Audit Report Print Engine (CRR250PT - A4 Landscape)
  const handlePrintReport = () => {
    const printDate = new Date().toLocaleDateString("th-TH", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    })
    const printTime = new Date().toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
    })

    const branchLabel =
      BRANCH_OPTIONS.find((b) => b.code === branchCode)?.name || "ทุกสาขา"
    const periodLabel =
      dateFrom || dateTo
        ? `${dateFrom || "..."} ถึง ${dateTo || "..."}`
        : "ทั้งหมดทุกช่วงเวลา"

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>รายงานใบสั่งซื้อ/ขอซื้อรถยนต์และลูกหนี้คงค้าง — CRR250PT</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 landscape; margin: 10mm 12mm; }
          body {
            font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 11px;
            color: #0f172a;
            margin: 0;
          }
          .report-header {
            width: 100%;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 6px;
            margin-bottom: 8px;
          }
          .title { font-size: 16px; font-weight: bold; text-align: center; }
          .subtitle { font-size: 13px; font-weight: 600; text-align: center; color: #334155; margin-top: 2px; }
          .meta-bar {
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            color: #475569;
            margin-top: 4px;
          }
          table.report-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
          }
          table.report-table th, table.report-table td {
            border: 1px solid #94a3b8;
            padding: 4px 6px;
          }
          table.report-table th {
            background: #f1f5f9;
            font-weight: bold;
            text-align: center;
          }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .font-mono { font-family: monospace; }
          .font-bold { font-weight: bold; }
          .summary-box {
            margin-top: 10px;
            border: 1.5px solid #0f172a;
            padding: 6px 12px;
            display: flex;
            justify-content: space-between;
            font-weight: bold;
            font-size: 11px;
            background: #f8fafc;
          }
          .signatures {
            margin-top: 24px;
            display: flex;
            justify-content: space-between;
          }
          .sig-block {
            width: 22%;
            text-align: center;
            font-size: 10px;
          }
          .sig-line {
            border-bottom: 1px solid #475569;
            height: 40px;
            margin-bottom: 4px;
          }
        </style>
      </head>
      <body>
        <div class="report-header">
          <div class="title">บริษัท ระยองอีซูซุเซลส์ จำกัด (Rayong Isuzu Sales Co., Ltd.)</div>
          <div class="subtitle">รายงานใบสั่งซื้อ/ขอซื้อรถยนต์และลูกหนี้คงค้าง (Listing C/O Outstanding By Customer — CRR250)</div>
          <div class="meta-bar">
            <span>สาขา: ${branchLabel} | ช่วงวันที่: ${periodLabel}</span>
            <span>วันที่พิมพ์: ${printDate} ${printTime} | หน้า 1/1</span>
          </div>
        </div>

        <table class="report-table">
          <thead>
            <tr>
              <th style="width: 30px;">ลำดับ</th>
              <th style="width: 75px;">รหัสลูกค้า</th>
              <th>ชื่อลูกค้า</th>
              <th style="width: 45px;">แผนก</th>
              <th style="width: 90px;">ประเภทเอกสาร</th>
              <th style="width: 75px;">เลขที่เอกสาร</th>
              <th style="width: 65px;">วันที่เอกสาร</th>
              <th style="width: 65px;">วันครบกำหนด</th>
              <th style="width: 100px;">เลขคัสซี (Chassis)</th>
              <th class="text-right" style="width: 85px;">ยอดตามเอกสาร</th>
              <th class="text-right" style="width: 85px;">ชำระแล้ว</th>
              <th class="text-right" style="width: 90px;">ยอดคงค้าง</th>
              <th style="width: 70px;">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item, idx) => `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td class="font-mono text-center font-bold">${item.customer_code}</td>
                <td>${item.customer_name}</td>
                <td class="text-center">${item.department_code}</td>
                <td>${item.doc_name}</td>
                <td class="text-center font-mono font-bold">${item.doc_no}</td>
                <td class="text-center">${item.doc_date || "-"}</td>
                <td class="text-center">${item.due_date || "-"}</td>
                <td class="font-mono text-center">${item.chassis_no || "-"}</td>
                <td class="text-right">${formatCurrency(item.amount)}</td>
                <td class="text-right">${formatCurrency(item.paid_amount)}</td>
                <td class="text-right font-bold" style="color: #b91c1c;">${formatCurrency(item.balance)}</td>
                <td class="text-center">${item.payment_status_text}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>

        <div class="summary-box">
          <span>รวมทั้งสิ้น: ${summary.total_records.toLocaleString()} รายการ</span>
          <span>ยอดตามเอกสาร: ${formatCurrency(summary.total_amount)} บาท</span>
          <span>ชำระแล้ว: ${formatCurrency(summary.total_paid)} บาท</span>
          <span style="color: #b91c1c;">ยอดคงค้างรวม: ${formatCurrency(summary.total_balance)} บาท</span>
        </div>

        <div class="signatures">
          <div class="sig-block">
            <div class="sig-line"></div>
            <div>ผู้จัดทำรายงาน</div>
          </div>
          <div class="sig-block">
            <div class="sig-line"></div>
            <div>ผู้ตรวจสอบ</div>
          </div>
          <div class="sig-block">
            <div class="sig-line"></div>
            <div>สมุห์บัญชี</div>
          </div>
          <div class="sig-block">
            <div class="sig-line"></div>
            <div>ผู้จัดการฝ่ายบริหาร / ผู้อนุมัติ</div>
          </div>
        </div>
      </body>
      </html>
    `

    if (printFrameRef.current) {
      const iframeDoc =
        printFrameRef.current.contentDocument ||
        printFrameRef.current.contentWindow?.document
      if (iframeDoc) {
        iframeDoc.open()
        iframeDoc.write(html)
        iframeDoc.close()
        setTimeout(() => {
          printFrameRef.current?.contentWindow?.focus()
          printFrameRef.current?.contentWindow?.print()
        }, 300)
      }
    }
  }

  // Export Excel
  const handleExportExcel = () => {
    const exportOpts: ReportExportOptions = {
      reportCode: "CRR250C",
      reportTitle: "รายงานใบสั่งซื้อ/ขอซื้อรถยนต์และลูกหนี้คงค้าง (Listing C/O Outstanding By Customer)",
      params: {
        สาขา: BRANCH_OPTIONS.find((b) => b.code === branchCode)?.name || "ทุกสาขา",
        ช่วงวันที่: dateFrom || dateTo ? `${dateFrom || "..."} - ${dateTo || "..."}` : "ทั้งหมด",
        กรองเฉพาะยอดคงค้าง: outstandingOnly ? "ใช่ (> 0 บาท)" : "ทั้งหมด",
        เรียงลำดับ: SORT_OPTIONS.find((s) => s.code === sortBy)?.name || "",
      },
      headers: [
        "ลำดับ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "แผนก",
        "ประเภทเอกสาร",
        "เลขที่เอกสาร",
        "วันที่เอกสาร",
        "วันครบกำหนด",
        "เลขคัสซี",
        "ยอดตามเอกสาร",
        "ชำระแล้ว",
        "ยอดคงค้าง",
        "สถานะ",
      ],
      rows: items.map((item, idx) => [
        idx + 1,
        item.customer_code,
        item.customer_name,
        item.department_name || item.department_code,
        item.doc_name,
        item.doc_no,
        item.doc_date,
        item.due_date,
        item.chassis_no || "",
        item.amount,
        item.paid_amount,
        item.balance,
        item.payment_status_text,
      ]),
      summary: {
        "จำนวนรายการรวม (รายการ)": summary.total_records,
        "ยอดรวมตามเอกสาร (บาท)": summary.total_amount,
        "ชำระแล้วรวม (บาท)": summary.total_paid,
        "ยอดคงค้างรวมทั้งสิ้น (บาท)": summary.total_balance,
      },
    }
    exportReportToExcel(exportOpts)
  }

  return (
    <div className="-m-3 sm:-m-4 flex-1 min-h-0 flex flex-col h-[calc(100vh-52px)] max-h-[calc(100vh-52px)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-hidden">
      {/* Hidden print iframe */}
      <iframe ref={printFrameRef} className="hidden" title="print_frame" />

      {/* Top Ultra-Compact Breadcrumb & Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-md">
              <Car className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 leading-none mb-0.5">
                <span>ระบบขายรถยนต์ (Car Sales)</span>
                <span>/</span>
                <span className="text-blue-600 dark:text-blue-400 font-bold">CRR250C</span>
                <span>/</span>
                <span className="inline-flex items-center px-1 py-0 rounded text-[9px] font-medium bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  AS/400: CRR250 / BIKAM4 + BIKOM5
                </span>
              </div>
              <h1 className="text-sm md:text-base font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 leading-tight">
                รายงานใบสั่งซื้อ/ขอซื้อรถยนต์และลูกหนี้คงค้าง
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 hidden lg:inline">
                  (Listing C/O &amp; A/R Outstanding By Customer)
                </span>
              </h1>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 pt-2 flex-1 min-h-0 flex flex-col gap-2 overflow-auto">
        {/* Ultra-Compact Filter Card (AS/400 CRR25001 Standard) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              <span>เงื่อนไขการค้นหาและออกรายงาน (AS/400 CRR25001 Formats)</span>
            </div>
            <button
              onClick={handleResetFilters}
              className="text-[10px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างตัวกรอง</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
            {/* Company */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                บริษัท
              </label>
              <input
                type="text"
                disabled
                value="99 — บ.ระยองอีซูซุเซลส์ จก."
                className="w-full px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-red-700 dark:text-red-400 font-bold text-xs h-7 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            {/* Branch */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                สาขา
              </label>
              <select
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {BRANCH_OPTIONS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Department */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                แผนก
              </label>
              <select
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {DEPARTMENT_OPTIONS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Document Type */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                ประเภทเอกสาร
              </label>
              <select
                value={docCode}
                onChange={(e) => setDocCode(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {DOC_CODE_OPTIONS.map((dc) => (
                  <option key={dc.code} value={dc.code}>
                    {dc.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Date From - To */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                วันที่เอกสาร จาก
              </label>
              <AS400DatePicker
                value={dateFrom}
                onChange={setDateFrom}
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                วันที่เอกสาร ถึง
              </label>
              <AS400DatePicker
                value={dateTo}
                onChange={setDateTo}
              />
            </div>

            {/* Customer Code Range */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                รหัสลูกค้า จาก (7 หลัก)
              </label>
              <input
                type="text"
                value={customerFrom}
                onChange={(e) => setCustomerFrom(e.target.value)}
                maxLength={7}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono h-7 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                ถึงรหัสลูกค้า (7 หลัก)
              </label>
              <input
                type="text"
                value={customerTo}
                onChange={(e) => setCustomerTo(e.target.value)}
                maxLength={7}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono h-7 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Doc No Range */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                เลขที่เอกสาร จาก
              </label>
              <input
                type="number"
                value={docNoFrom}
                onChange={(e) => setDocNoFrom(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono h-7 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                เลขที่เอกสาร ถึง
              </label>
              <input
                type="number"
                value={docNoTo}
                onChange={(e) => setDocNoTo(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono h-7 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Sort By */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                เรียงลำดับตาม
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {SORT_OPTIONS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Report Language */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                ภาษาของรายงาน
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {REPORT_TYPE_OPTIONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Search & Outstanding Checkbox Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 w-full sm:w-auto flex-1">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  placeholder="ค้นหาลูกค้า, เลขที่เอกสาร, เลขคัสซี..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setCurrentPage(1)
                  }}
                  onKeyDown={(e) => e.key === "Enter" && fetchData()}
                  className="w-full pl-8 pr-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs text-slate-800 dark:text-slate-200 h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <label className="flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={outstandingOnly}
                  onChange={(e) => {
                    setOutstandingOnly(e.target.checked)
                    setCurrentPage(1)
                  }}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer"
                />
                เฉพาะยอดคงค้าง &gt; 0 บาท (Outstanding Only)
              </label>
            </div>

            <button
              onClick={() => {
                setCurrentPage(1)
                fetchData()
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded shadow-sm h-7 transition-colors shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>ค้นหาข้อมูล (Enter)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Data Table — Strict 10-Row Standard */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-center w-12">ลำดับ</th>
                <th className="py-2.5 px-3 w-24">รหัสลูกค้า</th>
                <th className="py-2.5 px-3">ชื่อลูกค้า</th>
                <th className="py-2.5 px-2 text-center w-14">แผนก</th>
                <th className="py-2.5 px-3 w-36">ประเภทเอกสาร</th>
                <th className="py-2.5 px-3 text-center w-24">เลขที่เอกสาร</th>
                <th className="py-2.5 px-3 text-center w-24">วันที่เอกสาร</th>
                <th className="py-2.5 px-3 text-center w-24">ครบกำหนด</th>
                <th className="py-2.5 px-3 text-right w-28">ยอดตามเอกสาร</th>
                <th className="py-2.5 px-3 text-right w-28">ชำระแล้ว</th>
                <th className="py-2.5 px-3 text-right w-32 font-bold text-red-700 dark:text-red-400">
                  ยอดคงค้าง
                </th>
                <th className="py-2.5 px-3 text-center w-28">สถานะชำระ</th>
                <th className="py-2.5 px-3 text-center w-24">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-400">
                    <RotateCcw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูลลูกหนี้และคำขอซื้อคงค้าง (BIKAM4)...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-400 italic">
                    ไม่พบข้อมูลเอกสารหรือลูกหนี้คงค้างตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                items.map((row, index) => {
                  const itemIndex = (currentPage - 1) * PAGE_SIZE + index + 1
                  return (
                    <tr
                      key={`${row.doc_code}-${row.doc_no}-${index}`}
                      onDoubleClick={() => handleOpenDetail(row)}
                      className={cn(
                        "hover:bg-blue-50/60 dark:hover:bg-blue-950/20 transition-colors cursor-pointer",
                        index % 2 === 1 && "bg-slate-50/50 dark:bg-slate-900/50"
                      )}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสาร"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-500 font-mono">
                        {itemIndex}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {row.customer_code}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                        <div>{row.customer_name}</div>
                        {row.chassis_no && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            คัสซี: {row.chassis_no}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-600 dark:text-slate-400">
                        {row.department_code}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant="outline"
                          className="text-[11px] font-normal bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                        >
                          {row.doc_name}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        {row.doc_no}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-400">
                        {row.doc_date || "-"}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-400">
                        {row.due_date || "-"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                        {formatCurrency(row.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                        {formatCurrency(row.paid_amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-red-600 dark:text-red-400">
                        {formatCurrency(row.balance)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge
                          className={cn(
                            "text-[10px] px-2 py-0.5 font-medium",
                            row.balance <= 0
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200"
                              : row.paid_amount > 0
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200"
                              : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-200"
                          )}
                        >
                          {row.payment_status_text}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDetail(row)
                          }}
                          className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                          title="ดูรายละเอียดและพิมพ์ใบแจ้งหนี้"
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sticky Bottom Summary Bar & Pagination */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-4 py-2 flex items-center justify-between text-xs gap-3 z-20">
        <div className="w-full flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
          {/* Summary Totals */}
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400 font-mono">
            <div>
              <span>รวมหน้านี้: </span>
              <strong className="text-slate-900 dark:text-white">
                {items.length}
              </strong>{" "}
              รายการ
            </div>
            {pageBalance > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <div>
                  <span>คงค้างหน้านี้: </span>
                  <strong className="text-emerald-700 dark:text-emerald-400 font-bold">
                    ฿{formatCurrency(pageBalance)}
                  </strong>{" "}
                  บาท
                </div>
              </>
            )}
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <div>
              <span>รวมทั้งสิ้น: </span>
              <strong className="text-slate-800 dark:text-slate-200 font-bold">
                {summary.total_records.toLocaleString()}
              </strong>{" "}
              รายการ
            </div>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <div>
              <span>ยอดคงค้างรวมทั้งสิ้น: </span>
              <strong className="text-red-700 dark:text-red-400 font-bold">
                ฿{formatCurrency(summary.total_balance)}
              </strong>{" "}
              บาท
            </div>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-2">
            <span className="text-slate-500">
              หน้า <strong className="font-mono text-slate-700 dark:text-slate-300">{currentPage}</strong> จาก{" "}
              <strong className="font-mono text-slate-700 dark:text-slate-300">{totalPages || 1}</strong>
            </span>
            <button
              disabled={currentPage <= 1 || loading}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={currentPage >= totalPages || loading}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Action Function Key Buttons Group (AS/400 Bottom Standard) */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors"
              title="พิมพ์รายงานสรุป A4 Landscape (F8)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์รายงาน (F8)</span>
            </button>

            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
              title="ส่งออกรายงานเป็นไฟล์ Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก Excel</span>
            </button>

            <button
              onClick={() => router.push("/car-sales")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white shadow-sm transition-colors"
              title="ออกจากโปรแกรม (F3)"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออก (F3)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Detail Modal with Prominent Print Voucher Button */}
      {showDetailModal && selectedDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded-lg">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    รายละเอียดเอกสาร &amp; ยอดคงค้าง #{selectedDoc.doc_no}
                    <Badge
                      className={cn(
                        "text-[10px] font-medium ml-1",
                        selectedDoc.balance <= 0
                          ? "bg-emerald-100 text-emerald-800"
                          : selectedDoc.paid_amount > 0
                          ? "bg-amber-100 text-amber-800"
                          : "bg-red-100 text-red-800"
                      )}
                    >
                      {selectedDoc.payment_status_text}
                    </Badge>
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedDoc.doc_name} ({selectedDoc.doc_code}) — {selectedDoc.branch_name}
                  </p>
                </div>
              </div>

              {/* Header Print Voucher Button (High Priority User Request) */}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => handlePrintVoucher(selectedDoc)}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 shadow-sm flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบแจ้งหนี้ / ใบสำคัญ (CRM250P)
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowDetailModal(false)}
                  className="h-8 w-8 p-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 md:p-6 overflow-y-auto space-y-4 text-xs">
              {/* Financial Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <div className="text-slate-500 font-medium mb-1">ยอดเงินตามเอกสาร</div>
                  <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100">
                    {formatCurrency(selectedDoc.amount)} บาท
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Original Invoice Amount</div>
                </div>

                <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <div className="text-emerald-700 dark:text-emerald-400 font-medium mb-1">ชำระแล้ว</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedDoc.paid_amount)} บาท
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-500 mt-0.5">
                    Total Cleared Receipts
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-800/50 bg-red-50/50 dark:bg-red-950/20">
                  <div className="text-red-700 dark:text-red-400 font-medium mb-1">ยอดคงค้างสุทธิ</div>
                  <div className="text-lg font-bold font-mono text-red-700 dark:text-red-400">
                    {formatCurrency(selectedDoc.balance)} บาท
                  </div>
                  <div className="text-[10px] text-red-600 dark:text-red-500 mt-0.5">
                    Outstanding Balance Due
                  </div>
                </div>
              </div>

              {/* Thai Baht text */}
              <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-blue-800 dark:text-blue-300 font-medium text-center">
                จำนวนเงินคงค้างเป็นตัวหนังสือ: {thaiBahtText(selectedDoc.balance)}
              </div>

              {/* Customer & Document Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Customer Details */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 pb-1 border-b border-slate-200 dark:border-slate-800">
                    <User className="w-3.5 h-3.5 text-blue-600" />
                    ข้อมูลลูกค้า
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <span className="text-slate-500">รหัสลูกค้า:</span>
                    <span className="col-span-2 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {selectedDoc.customer_code}
                    </span>

                    <span className="text-slate-500">ชื่อลูกค้า:</span>
                    <span className="col-span-2 font-semibold text-blue-700 dark:text-blue-400">
                      {selectedDoc.customer_name}
                    </span>

                    <span className="text-slate-500">เลขผู้เสียภาษี:</span>
                    <span className="col-span-2 font-mono">
                      {selectedDoc.customer_tax_id || "-"}
                    </span>

                    <span className="text-slate-500">ที่อยู่:</span>
                    <span className="col-span-2 text-slate-700 dark:text-slate-300">
                      {selectedDoc.customer_address1 || selectedDoc.customer_address2 || "-"}
                    </span>

                    <span className="text-slate-500">เบอร์โทรศัพท์:</span>
                    <span className="col-span-2 font-mono">
                      {selectedDoc.customer_phone || "-"}
                    </span>
                  </div>
                </div>

                {/* Document & Vehicle Details */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 pb-1 border-b border-slate-200 dark:border-slate-800">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    รายละเอียดเอกสาร &amp; รถยนต์
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <span className="text-slate-500">เลขที่เอกสาร:</span>
                    <span className="col-span-2 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {selectedDoc.doc_no} (ประเภท {selectedDoc.doc_code})
                    </span>

                    <span className="text-slate-500">วันที่เอกสาร:</span>
                    <span className="col-span-2 font-mono">
                      {selectedDoc.doc_date || "-"}
                    </span>

                    <span className="text-slate-500">วันครบกำหนด:</span>
                    <span className="col-span-2 font-mono">
                      {selectedDoc.due_date || "-"}
                    </span>

                    <span className="text-slate-500">สาขา / แผนก:</span>
                    <span className="col-span-2">
                      {selectedDoc.branch_name} / {selectedDoc.department_name}
                    </span>

                    <span className="text-slate-500">รุ่นรถ / สี:</span>
                    <span className="col-span-2">
                      {selectedDoc.model_name || selectedDoc.model_code || "-"} /{" "}
                      {selectedDoc.color_name || selectedDoc.color_code || "-"}
                    </span>

                    <span className="text-slate-500">เลขคัสซี:</span>
                    <span className="col-span-2 font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {selectedDoc.chassis_no || "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Receipts & Clearing Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="p-2.5 bg-slate-100 dark:bg-slate-800 font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Receipt className="w-3.5 h-3.5 text-blue-600" />
                  ประวัติการชำระเงินและตัดยอดลูกหนี้ (Receipts &amp; Clearing History — BIKAM5)
                </div>
                {selectedDoc.receipts && selectedDoc.receipts.length > 0 ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2 px-3 text-center w-12">ลำดับ</th>
                        <th className="py-2 px-3">ประเภทเอกสารรับเงิน</th>
                        <th className="py-2 px-3 text-center">เลขที่ใบเสร็จ</th>
                        <th className="py-2 px-3 text-center">วันที่รับชำระ</th>
                        <th className="py-2 px-3 text-right">จำนวนเงิน (บาท)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedDoc.receipts.map((rc, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="py-2 px-3 text-center text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                            {rc.receipt_doc_name} ({rc.receipt_doc_code})
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                            {rc.receipt_no}
                          </td>
                          <td className="py-2 px-3 text-center font-mono">{rc.receipt_date || "-"}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(rc.receipt_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-4 text-center text-slate-400 italic">
                    ยังไม่มีข้อมูลการตัดรับชำระสำหรับเอกสารนี้ในระบบลูกหนี้
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDetailModal(false)}
                className="text-xs h-8"
              >
                ปิดหน้าต่าง (F3)
              </Button>

              <Button
                size="sm"
                onClick={() => handlePrintVoucher(selectedDoc)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 shadow-sm flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์ใบแจ้งหนี้ / ใบสำคัญนี้ (F8)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
