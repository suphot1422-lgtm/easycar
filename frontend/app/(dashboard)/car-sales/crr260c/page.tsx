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
  CreditCard,
  Layers,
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
  getCarCustomerStatements,
  getCarCustomerStatementDetail,
  CarCustomerStatementItem,
  CarStatementLedgerEntry,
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
  { code: "22", name: "22 — สาขาบ้านค่ายระยอง" },
]

const REPORT_TYPE_OPTIONS = [
  { code: "1", name: "1 — ภาษาไทย (Thai)" },
  { code: "2", name: "2 — ภาษาอังกฤษ (English)" },
  { code: "3", name: "3 — ทั้งสองภาษา (Both)" },
]

export default function CRR260CPage() {
  const router = useRouter()
  const printFrameRef = useRef<HTMLIFrameElement>(null)

  // Filters State per AS/400 CRR26001
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("ALL")
  const [departmentCode, setDepartmentCode] = useState<string>("ALL")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [customerFrom, setCustomerFrom] = useState<string>("")
  const [customerTo, setCustomerTo] = useState<string>("")
  const [balanceOnly, setBalanceOnly] = useState<boolean>(true)
  const [reportType, setReportType] = useState<string>("1")
  const [search, setSearch] = useState<string>("")

  // Data & Pagination
  const [items, setItems] = useState<CarCustomerStatementItem[]>([])
  const [totalRecords, setTotalRecords] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [loading, setLoading] = useState<boolean>(true)
  const [summary, setSummary] = useState({
    total_customers: 0,
    total_debit: 0,
    total_credit: 0,
    net_balance: 0,
  })

  // Detail Modal State
  const [selectedCustomer, setSelectedCustomer] = useState<CarCustomerStatementItem | null>(null)
  const [modalLoading, setModalLoading] = useState<boolean>(false)
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false)

  // Fetch Data Function
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const res = await getCarCustomerStatements({
        company_code: companyCode,
        branch_code: branchCode === "ALL" ? undefined : branchCode,
        department_code: departmentCode === "ALL" ? undefined : departmentCode,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        customer_from: customerFrom || undefined,
        customer_to: customerTo || undefined,
        balance_only: balanceOnly,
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
      console.error("Error fetching CRR260C statements:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [
    companyCode,
    branchCode,
    departmentCode,
    dateFrom,
    dateTo,
    customerFrom,
    customerTo,
    balanceOnly,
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
    setDateFrom("")
    setDateTo("")
    setCustomerFrom("")
    setCustomerTo("")
    setBalanceOnly(true)
    setReportType("1")
    setSearch("")
    setCurrentPage(1)
  }

  // Open Detail Modal
  const handleOpenStatement = async (row: CarCustomerStatementItem) => {
    try {
      setModalLoading(true)
      setShowDetailModal(true)
      setSelectedCustomer(row)
      const detail = await getCarCustomerStatementDetail(
        row.customer_code,
        row.company_code,
        row.branch_code
      )
      setSelectedCustomer(detail)
    } catch (err) {
      console.error("Error loading customer statement:", err)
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
        if (showDetailModal && selectedCustomer) {
          handlePrintStatement(selectedCustomer)
        } else {
          handlePrintReport()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [showDetailModal, selectedCustomer, router, fetchData])

  // Single Customer Statement Print Engine (CRR260P - A4 Portrait)
  const handlePrintStatement = (cust: CarCustomerStatementItem) => {
    const thaiWords = thaiBahtText(cust.net_balance)
    const companyTitle =
      cust.company_code === "88"
        ? "บริษัท ระยองอีซูซุเซลส์ จำกัด (สาขา)"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>ใบแจ้งยอดบัญชีลูกค้า (Statement of Account) — ${cust.customer_code}</title>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          body {
            font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 12px;
            color: #0f172a;
            margin: 0;
            line-height: 1.45;
          }
          .header-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          .header-table td { vertical-align: top; }
          .company-title { font-size: 18px; font-weight: bold; color: #0284c7; }
          .report-title { font-size: 15px; font-weight: bold; margin-top: 4px; }
          .meta-text { font-size: 11px; color: #475569; }
          .badge {
            display: inline-block;
            padding: 2px 7px;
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
          }
          .grid-2 { display: flex; gap: 12px; }
          .grid-2 > div { flex: 1; }
          .data-row { display: flex; margin-bottom: 3px; font-size: 11.5px; }
          .data-label { width: 120px; color: #64748b; font-weight: 500; }
          .data-value { flex: 1; color: #0f172a; font-weight: 600; }
          table.data-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
            font-size: 11px;
          }
          table.data-table th, table.data-table td {
            border: 1px solid #cbd5e1;
            padding: 5px 6px;
          }
          table.data-table th { background: #f1f5f9; font-weight: bold; text-align: center; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .font-mono { font-family: monospace; }
          .financial-summary {
            margin-top: 12px;
            border: 1.5px solid #0284c7;
            border-radius: 6px;
            padding: 10px 14px;
            background: #f0f9ff;
          }
          .financial-row {
            display: flex;
            justify-content: space-between;
            padding: 3px 0;
            font-size: 12px;
          }
          .financial-total {
            border-top: 1.5px solid #0284c7;
            margin-top: 6px;
            padding-top: 6px;
            font-size: 14px;
            font-weight: bold;
            color: #0369a1;
          }
          .baht-text {
            background: #e0f2fe;
            padding: 5px 8px;
            border-radius: 4px;
            font-weight: bold;
            color: #0369a1;
            font-size: 11.5px;
            margin-top: 6px;
            text-align: center;
          }
          .signatures {
            margin-top: 26px;
            display: flex;
            justify-content: space-between;
          }
          .sig-box {
            width: 30%;
            text-align: center;
            font-size: 10.5px;
            color: #334155;
          }
          .sig-line {
            border-bottom: 1px solid #475569;
            height: 40px;
            margin-bottom: 4px;
          }
        </style>
      </head>
      <body>
        <table class="header-table">
          <tr>
            <td>
              <div class="company-title">${companyTitle}</div>
              <div class="report-title">ใบแจ้งยอดสเตทเม้นท์สิ้นเดือน (Month End Statement of Account — CRR260P)</div>
              <div class="meta-text">สาขา: ${cust.branch_name} | แผนก: ${cust.department_name}</div>
            </td>
            <td class="text-right">
              <div class="meta-text">รหัสลูกค้า: <strong style="font-size: 14px; color:#0f172a;" class="font-mono">${cust.customer_code}</strong></div>
              <div class="meta-text">วันที่พิมพ์: <strong>${new Date().toLocaleDateString("th-TH")}</strong></div>
              <div style="margin-top:4px;">
                <span class="badge ${
                  cust.net_balance <= 0
                    ? "badge-paid"
                    : cust.total_credit > 0
                    ? "badge-partial"
                    : "badge-unpaid"
                }">
                  ${cust.status_text}
                </span>
              </div>
            </td>
          </tr>
        </table>

        <!-- Customer Profile Box -->
        <div class="box-container">
          <div class="box-title">ข้อมูลลูกค้า (Customer Details)</div>
          <div class="grid-2">
            <div>
              <div class="data-row">
                <span class="data-label">ชื่อลูกค้า:</span>
                <span class="data-value" style="color:#0284c7;">${cust.customer_name}</span>
              </div>
              <div class="data-row">
                <span class="data-label">เลขผู้เสียภาษี:</span>
                <span class="data-value font-mono">${cust.customer_tax_id || "-"}</span>
              </div>
            </div>
            <div>
              <div class="data-row">
                <span class="data-label">ที่อยู่:</span>
                <span class="data-value">${cust.customer_address1 || cust.customer_address2 || "-"}</span>
              </div>
              <div class="data-row">
                <span class="data-label">เบอร์โทรศัพท์:</span>
                <span class="data-value font-mono">${cust.customer_phone || "-"}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Ledger Entries Table -->
        <div class="box-container" style="background:#fff;">
          <div class="box-title">รายการเดินบัญชีและชำระเงิน (Statement Ledger Entries — BIKAM4 / BIKAM5)</div>
          ${
            cust.entries && cust.entries.length > 0
              ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 25px;">ลำดับ</th>
                  <th style="width: 65px;">วันที่</th>
                  <th style="width: 100px;">ประเภทเอกสาร</th>
                  <th style="width: 65px;">เลขที่เอกสาร</th>
                  <th>รายละเอียด / เลขคัสซี / ธนาคาร-เช็ค</th>
                  <th class="text-right" style="width: 80px;">เดบิต (บาท)</th>
                  <th class="text-right" style="width: 80px;">เครดิต (บาท)</th>
                  <th class="text-right" style="width: 85px;">ยอดคงเหลือ (บาท)</th>
                </tr>
              </thead>
              <tbody>
                ${cust.entries
                  .map(
                    (entry, idx) => `
                  <tr>
                    <td class="text-center">${idx + 1}</td>
                    <td class="text-center font-mono">${entry.doc_date || "-"}</td>
                    <td>${entry.doc_name} (${entry.doc_code})</td>
                    <td class="text-center font-mono font-bold">${entry.doc_no}</td>
                    <td>
                      ${
                        entry.entry_type === "DEBIT"
                          ? `คำขอซื้อ: ${entry.order_no || entry.doc_no} ${
                              entry.chassis_no ? `| คัสซี: ${entry.chassis_no}` : ""
                            }`
                          : `${entry.receipt_type_name || "รับชำระ"} ${
                              entry.cheque_no ? `| เช็ค: ${entry.cheque_no}` : ""
                            } ${entry.bank_code ? `| ธ.: ${entry.bank_code}` : ""}`
                      }
                    </td>
                    <td class="text-right font-mono">${
                      entry.debit_amount > 0 ? formatCurrency(entry.debit_amount) : "-"
                    }</td>
                    <td class="text-right font-mono text-emerald-700">${
                      entry.credit_amount > 0 ? formatCurrency(entry.credit_amount) : "-"
                    }</td>
                    <td class="text-right font-mono font-bold" style="color: ${
                      entry.running_balance > 0 ? "#b91c1c" : "#15803d"
                    }">${formatCurrency(entry.running_balance)}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          `
              : `<div style="padding: 10px; text-align: center; color: #94a3b8; font-style: italic;">ไม่มีรายการเคลื่อนไหวทางบัญชีสำหรับลูกค้ารายนี้</div>`
          }
        </div>

        <!-- Financial Summary -->
        <div class="financial-summary">
          <div class="financial-row">
            <span>รวมยอดตั้งหนี้/คำขอซื้อทั้งหมด (Total Debit):</span>
            <strong style="font-size: 13px;">${formatCurrency(cust.total_debit)} บาท</strong>
          </div>
          <div class="financial-row" style="color: #059669;">
            <span>หัก: รวมยอดรับชำระทั้งหมด (Total Credit / Cleared):</span>
            <strong>- ${formatCurrency(cust.total_credit)} บาท</strong>
          </div>
          <div class="financial-row financial-total">
            <span>ยอดคงค้างสุทธิตามสเตทเม้นท์ (Net Due Balance):</span>
            <span style="font-size: 15px;">${formatCurrency(cust.net_balance)} บาท</span>
          </div>
          <div class="baht-text">
            (ตัวหนังสือ: ${thaiWords})
          </div>
        </div>

        <!-- Signatures -->
        <div class="signatures">
          <div class="sig-box">
            <div class="sig-line"></div>
            <div>ลูกค้า / ผู้รับวางบิล</div>
            <div style="font-size: 9.5px; color:#64748b; margin-top:2px;">วันที่: ......./......./.......</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div>เจ้าหน้าที่สินเชื่อ / การเงิน</div>
            <div style="font-size: 9.5px; color:#64748b; margin-top:2px;">วันที่: ......./......./.......</div>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <div>สมุห์บัญชี / ผู้มีอำนาจลงนาม</div>
            <div style="font-size: 9.5px; color:#64748b; margin-top:2px;">วันที่: ......./......./.......</div>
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

  // Full Audit Report Print Engine (CRR260PT - A4 Landscape)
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
        <title>รายงานใบแจ้งยอดสเตทเม้นท์สิ้นเดือนใบสั่งซื้อรถยนต์ — CRR260PT</title>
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
          <div class="subtitle">รายงานใบแจ้งยอด/สเตทเม้นท์สิ้นเดือนใบสั่งซื้อรถยนต์ (Listing Month End C/O Statement By Customer — CRR260)</div>
          <div class="meta-bar">
            <span>สาขา: ${branchLabel} | ช่วงวันที่: ${periodLabel}</span>
            <span>วันที่พิมพ์: ${printDate} ${printTime} | หน้า 1/1</span>
          </div>
        </div>

        <table class="report-table">
          <thead>
            <tr>
              <th style="width: 35px;">ลำดับ</th>
              <th style="width: 80px;">รหัสลูกค้า</th>
              <th>ชื่อลูกค้า</th>
              <th style="width: 110px;">สาขา</th>
              <th style="width: 90px;">แผนก</th>
              <th style="width: 60px;">จำนวนเอกสาร</th>
              <th class="text-right" style="width: 95px;">เดบิต/หนี้รวม (บาท)</th>
              <th class="text-right" style="width: 95px;">เครดิต/ชำระรวม (บาท)</th>
              <th class="text-right" style="width: 105px;">ยอดคงค้างสุทธิ (บาท)</th>
              <th style="width: 85px;">สถานะ</th>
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
                <td>${item.branch_name}</td>
                <td class="text-center">${item.department_name}</td>
                <td class="text-center font-mono">${item.doc_count}</td>
                <td class="text-right font-mono">${formatCurrency(item.total_debit)}</td>
                <td class="text-right font-mono">${formatCurrency(item.total_credit)}</td>
                <td class="text-right font-mono font-bold" style="color: #b91c1c;">${formatCurrency(item.net_balance)}</td>
                <td class="text-center">${item.status_text}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>

        <div class="summary-box">
          <span>รวมทั้งสิ้น: ${summary.total_customers.toLocaleString()} รายการ</span>
          <span>ยอดเดบิตรวม: ${formatCurrency(summary.total_debit)} บาท</span>
          <span>ยอดเครดิตรวม: ${formatCurrency(summary.total_credit)} บาท</span>
          <span style="color: #b91c1c;">ยอดคงค้างสุทธิรวม: ${formatCurrency(summary.net_balance)} บาท</span>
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
      reportCode: "CRR260C",
      reportTitle: "รายงานใบแจ้งยอด/สเตทเม้นท์สิ้นเดือนใบสั่งซื้อรถยนต์ (Listing Month End C/O Statement By Customer)",
      params: {
        สาขา: BRANCH_OPTIONS.find((b) => b.code === branchCode)?.name || "ทุกสาขา",
        ช่วงวันที่: dateFrom || dateTo ? `${dateFrom || "..."} - ${dateTo || "..."}` : "ทั้งหมด",
        กรองเฉพาะยอดคงค้าง: balanceOnly ? "ใช่ (> 0 บาท)" : "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "สาขา",
        "แผนก",
        "จำนวนเอกสาร",
        "ยอดเดบิตรวม",
        "ยอดเครดิตรวม",
        "ยอดคงค้างสุทธิ",
        "สถานะ",
      ],
      rows: items.map((item, idx) => [
        idx + 1,
        item.customer_code,
        item.customer_name,
        item.branch_name,
        item.department_name,
        item.doc_count,
        item.total_debit,
        item.total_credit,
        item.net_balance,
        item.status_text,
      ]),
      summary: {
        "จำนวนลูกค้าทั้งหมด (ราย)": summary.total_customers,
        "ยอดเดบิตรวม (บาท)": summary.total_debit,
        "ยอดเครดิตรวม (บาท)": summary.total_credit,
        "ยอดคงค้างสุทธิรวมทั้งสิ้น (บาท)": summary.net_balance,
      },
    }
    exportReportToExcel(exportOpts)
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 space-y-4">
      {/* Hidden print iframe */}
      <iframe ref={printFrameRef} className="hidden" title="print_frame" />

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            <span>หน้าหลัก</span>
            <span>/</span>
            <span>ระบบขายรถยนต์</span>
            <span>/</span>
            <span className="text-blue-600 dark:text-blue-400 font-bold">CRR260C</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mt-1">
            <Layers className="w-6 h-6 text-blue-600" />
            CRR260C: รายงานใบแจ้งยอด/สเตทเม้นท์สิ้นเดือนใบสั่งซื้อรถยนต์
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5">
            Listing Month End C/O Statement By Customer — AS/400 Blueprint ISZLIB/CARSRC (CRR260 / BIKAM4 + BIKAM5)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="text-xs h-9"
          >
            <RotateCcw className={cn("w-3.5 h-3.5 mr-1.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="text-xs h-9 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
            ส่งออก Excel
          </Button>

          <Button
            size="sm"
            onClick={handlePrintReport}
            className="text-xs h-9 bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            พิมพ์รายงานสรุป (F8)
          </Button>
        </div>
      </div>

      {/* Filter Card (AS/400 CRR26001 Standard) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <Filter className="w-4 h-4 text-blue-600" />
            เงื่อนไขการออกสเตทเม้นท์ (AS/400 CRR26001 Formats)
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="text-xs text-slate-500 hover:text-slate-800 h-7"
          >
            ล้างตัวกรอง
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
          {/* Company */}
          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              บริษัท
            </label>
            <Select value={companyCode} onValueChange={setCompanyCode}>
              <SelectTrigger className="h-8 text-xs font-medium">
                <SelectValue placeholder="เลือกบริษัท" />
              </SelectTrigger>
              <SelectContent>
                {COMPANY_OPTIONS.map((c) => (
                  <SelectItem key={c.code} value={c.code} className="text-xs">
                    {c.code} — {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Branch */}
          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              สาขา
            </label>
            <Select value={branchCode} onValueChange={setBranchCode}>
              <SelectTrigger className="h-8 text-xs font-medium">
                <SelectValue placeholder="ทุกสาขา" />
              </SelectTrigger>
              <SelectContent>
                {BRANCH_OPTIONS.map((b) => (
                  <SelectItem key={b.code} value={b.code} className="text-xs">
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Department */}
          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              แผนก
            </label>
            <Select value={departmentCode} onValueChange={setDepartmentCode}>
              <SelectTrigger className="h-8 text-xs font-medium">
                <SelectValue placeholder="ทุกแผนก" />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENT_OPTIONS.map((d) => (
                  <SelectItem key={d.code} value={d.code} className="text-xs">
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Report Language */}
          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              ภาษาของรายงาน
            </label>
            <Select value={reportType} onValueChange={setReportType}>
              <SelectTrigger className="h-8 text-xs font-medium">
                <SelectValue placeholder="เลือกภาษา" />
              </SelectTrigger>
              <SelectContent>
                {REPORT_TYPE_OPTIONS.map((r) => (
                  <SelectItem key={r.code} value={r.code} className="text-xs">
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Date From - To */}
          <div className="space-y-1">
            <label className="block text-slate-600 dark:text-slate-400 font-medium">
              วันที่เอกสาร จาก
            </label>
            <AS400DatePicker
              value={dateFrom}
              onChange={setDateFrom}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-slate-600 dark:text-slate-400 font-medium">
              วันที่เอกสาร ถึง
            </label>
            <AS400DatePicker
              value={dateTo}
              onChange={setDateTo}
              className="h-8 text-xs"
            />
          </div>

          {/* Customer Code Range */}
          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              รหัสลูกค้า จาก (7 หลัก)
            </label>
            <Input
              value={customerFrom}
              onChange={(e) => setCustomerFrom(e.target.value)}
              maxLength={7}
              className="h-8 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
              รหัสลูกค้า ถึง (7 หลัก)
            </label>
            <Input
              value={customerTo}
              onChange={(e) => setCustomerTo(e.target.value)}
              maxLength={7}
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        {/* Search & Outstanding Checkbox Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                placeholder="ค้นหารหัสลูกค้า, ชื่อลูกค้า..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={balanceOnly}
                onChange={(e) => {
                  setBalanceOnly(e.target.checked)
                  setCurrentPage(1)
                }}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
              />
              เฉพาะลูกค้าที่มียอดคงค้าง &gt; 0 บาท (Outstanding Only)
            </label>
          </div>

          <Button
            size="sm"
            onClick={() => {
              setCurrentPage(1)
              fetchData()
            }}
            className="h-8 text-xs bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 dark:text-slate-900 w-full sm:w-auto"
          >
            ค้นหาข้อมูล
          </Button>
        </div>
      </div>

      {/* Interactive Data Table — Strict 10-Row Standard */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 text-center w-12">ลำดับ</th>
                <th className="py-2.5 px-3 w-28">รหัสลูกค้า</th>
                <th className="py-2.5 px-3">ชื่อลูกค้า</th>
                <th className="py-2.5 px-3 w-32">สาขา</th>
                <th className="py-2.5 px-3 w-32">แผนก</th>
                <th className="py-2.5 px-3 text-center w-24">จำนวนเอกสาร</th>
                <th className="py-2.5 px-3 text-right w-36">ยอดเดบิตรวม</th>
                <th className="py-2.5 px-3 text-right w-36">ยอดเครดิตรวม</th>
                <th className="py-2.5 px-3 text-right w-40 font-bold text-red-700 dark:text-red-400">
                  ยอดคงค้างสุทธิ
                </th>
                <th className="py-2.5 px-3 text-center w-28">สถานะ</th>
                <th className="py-2.5 px-3 text-center w-24">สเตทเม้นท์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <RotateCcw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูลใบแจ้งยอดสเตทเม้นท์ลูกค้า (CRR260)...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400 italic">
                    ไม่พบข้อมูลใบแจ้งยอดบัญชีลูกค้าตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                items.map((row, index) => {
                  const itemIndex = (currentPage - 1) * PAGE_SIZE + index + 1
                  return (
                    <tr
                      key={`${row.customer_code}-${index}`}
                      onDoubleClick={() => handleOpenStatement(row)}
                      className={cn(
                        "hover:bg-blue-50/60 dark:hover:bg-blue-950/20 transition-colors cursor-pointer",
                        index % 2 === 1 && "bg-slate-50/50 dark:bg-slate-900/50"
                      )}
                      title="ดับเบิลคลิกเพื่อดูสเตทเม้นท์ฉบับเต็มและสั่งพิมพ์"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-500 font-mono">
                        {itemIndex}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {row.customer_code}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                        {row.customer_name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {row.branch_name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {row.department_name}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {row.doc_count} ใบ
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                        {formatCurrency(row.total_debit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                        {formatCurrency(row.total_credit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-red-600 dark:text-red-400">
                        {formatCurrency(row.net_balance)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge
                          className={cn(
                            "text-[10px] px-2 py-0.5 font-medium",
                            row.net_balance <= 0
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200"
                              : row.total_credit > 0
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200"
                              : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-200"
                          )}
                        >
                          {row.status_text}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenStatement(row)
                          }}
                          className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                          title="ดูสเตทเม้นท์และสั่งพิมพ์"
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

      {/* Sticky Summary Footer (Strict 10-Row Pagination + Totals) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
        {/* Aggregates Breakdown */}
        <div className="flex items-center gap-4 flex-wrap text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">จำนวนลูกค้า:</span>
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {summary.total_customers.toLocaleString()}
            </strong>
            <span className="text-slate-500">ราย</span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">เดบิตรวม:</span>
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {formatCurrency(summary.total_debit)}
            </strong>
            <span className="text-slate-500">บาท</span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">เครดิตรวม:</span>
            <strong className="font-mono text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.total_credit)}
            </strong>
            <span className="text-slate-500">บาท</span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">ยอดคงค้างสุทธิรวม:</span>
            <strong className="font-mono text-red-600 dark:text-red-400 text-sm">
              {formatCurrency(summary.net_balance)}
            </strong>
            <span className="text-slate-500">บาท</span>
          </div>
        </div>

        {/* 10-Row Standard Pagination */}
        <div className="flex items-center gap-2">
          <span className="text-slate-500">
            แสดงแถว {items.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(currentPage * PAGE_SIZE, totalRecords)} จากทั้งหมด {totalRecords.toLocaleString()} ราย
          </span>

          <div className="flex items-center gap-1 ml-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1 || loading}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono font-medium px-2 text-slate-700 dark:text-slate-300">
              {currentPage} / {totalPages || 1}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages || loading}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Detail Modal with Prominent Print Statement Button */}
      {showDetailModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded-lg">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    ใบแจ้งยอดสเตทเม้นท์บัญชีลูกค้า #{selectedCustomer.customer_code}
                    <Badge
                      className={cn(
                        "text-[10px] font-medium ml-1",
                        selectedCustomer.net_balance <= 0
                          ? "bg-emerald-100 text-emerald-800"
                          : selectedCustomer.total_credit > 0
                          ? "bg-amber-100 text-amber-800"
                          : "bg-red-100 text-red-800"
                      )}
                    >
                      {selectedCustomer.status_text}
                    </Badge>
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedCustomer.customer_name} — {selectedCustomer.branch_name} ({selectedCustomer.department_name})
                  </p>
                </div>
              </div>

              {/* Header Print Statement Button (High Priority User Request) */}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => handlePrintStatement(selectedCustomer)}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 shadow-sm flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบแจ้งยอดสเตทเม้นท์ (CRR260P)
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
              {/* Financial Breakdown Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <div className="text-slate-500 font-medium mb-1">ยอดตั้งหนี้/เดบิตรวม</div>
                  <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100">
                    {formatCurrency(selectedCustomer.total_debit)} บาท
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Total Invoices &amp; Orders</div>
                </div>

                <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <div className="text-emerald-700 dark:text-emerald-400 font-medium mb-1">ยอดรับชำระ/เครดิตรวม</div>
                  <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedCustomer.total_credit)} บาท
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-500 mt-0.5">
                    Total Payments &amp; Receipts
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-800/50 bg-red-50/50 dark:bg-red-950/20">
                  <div className="text-red-700 dark:text-red-400 font-medium mb-1">ยอดคงค้างสุทธิตามสเตทเม้นท์</div>
                  <div className="text-lg font-bold font-mono text-red-700 dark:text-red-400">
                    {formatCurrency(selectedCustomer.net_balance)} บาท
                  </div>
                  <div className="text-[10px] text-red-600 dark:text-red-500 mt-0.5">
                    Net Outstanding Statement Due
                  </div>
                </div>
              </div>

              {/* Thai Baht Text */}
              <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-blue-800 dark:text-blue-300 font-medium text-center">
                จำนวนเงินคงค้างเป็นตัวหนังสือ: {thaiBahtText(selectedCustomer.net_balance)}
              </div>

              {/* Customer Profile Box */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 pb-1 border-b border-slate-200 dark:border-slate-800">
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  ข้อมูลลูกค้าและที่อยู่สำหรับการวางบิล
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <span className="text-slate-500 w-24">รหัสลูกค้า:</span>
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {selectedCustomer.customer_code}
                      </strong>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-500 w-24">ชื่อลูกค้า:</span>
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        {selectedCustomer.customer_name}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-500 w-24">เลขผู้เสียภาษี:</span>
                      <span className="font-mono">{selectedCustomer.customer_tax_id || "-"}</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <span className="text-slate-500 w-24">ที่อยู่:</span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {selectedCustomer.customer_address1 || selectedCustomer.customer_address2 || "-"}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="text-slate-500 w-24">เบอร์โทรศัพท์:</span>
                      <span className="font-mono">{selectedCustomer.customer_phone || "-"}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Statement Ledger Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="p-2.5 bg-slate-100 dark:bg-slate-800 font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                  รายการเดินบัญชีเรียงตามลำดับเวลา (Chronological Statement Ledger Entries)
                </div>
                {selectedCustomer.entries && selectedCustomer.entries.length > 0 ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2 px-3 text-center w-10">ลำดับ</th>
                        <th className="py-2 px-3 text-center w-24">วันที่</th>
                        <th className="py-2 px-3 w-32">ประเภทเอกสาร</th>
                        <th className="py-2 px-3 text-center w-24">เลขที่เอกสาร</th>
                        <th className="py-2 px-3">รายละเอียด / เลขคัสซี / ธนาคาร-เช็ค</th>
                        <th className="py-2 px-3 text-right w-28">เดบิต (บาท)</th>
                        <th className="py-2 px-3 text-right w-28">เครดิต (บาท)</th>
                        <th className="py-2 px-3 text-right w-32 font-bold">ยอดคงเหลือ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedCustomer.entries.map((entry, idx) => (
                        <tr
                          key={idx}
                          className={cn(
                            "hover:bg-slate-50 dark:hover:bg-slate-800/30",
                            entry.entry_type === "DEBIT"
                              ? "bg-white dark:bg-slate-900"
                              : "bg-emerald-50/30 dark:bg-emerald-950/10"
                          )}
                        >
                          <td className="py-2 px-3 text-center text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-400">
                            {entry.doc_date || "-"}
                          </td>
                          <td className="py-2 px-3">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-normal",
                                entry.entry_type === "DEBIT"
                                  ? "border-blue-300 text-blue-800 bg-blue-50/50"
                                  : "border-emerald-300 text-emerald-800 bg-emerald-50/50"
                              )}
                            >
                              {entry.doc_name} ({entry.doc_code})
                            </Badge>
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                            {entry.doc_no}
                          </td>
                          <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                            {entry.entry_type === "DEBIT" ? (
                              <span>
                                คำขอซื้อ #{entry.order_no || entry.doc_no}{" "}
                                {entry.chassis_no && (
                                  <span className="font-mono text-slate-500">
                                    [คัสซี: {entry.chassis_no}]
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span>
                                {entry.receipt_type_name || "รับชำระ"}{" "}
                                {entry.cheque_no && (
                                  <span className="font-mono font-semibold">
                                    [เช็ค: {entry.cheque_no}]
                                  </span>
                                )}{" "}
                                {entry.bank_code && (
                                  <span className="text-slate-500">
                                    (ธ.: {entry.bank_code})
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                            {entry.debit_amount > 0 ? formatCurrency(entry.debit_amount) : "-"}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                            {entry.credit_amount > 0 ? formatCurrency(entry.credit_amount) : "-"}
                          </td>
                          <td
                            className={cn(
                              "py-2 px-3 text-right font-mono font-bold",
                              entry.running_balance > 0 ? "text-red-600" : "text-emerald-600"
                            )}
                          >
                            {formatCurrency(entry.running_balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-4 text-center text-slate-400 italic">
                    ไม่มีรายการเคลื่อนไหวทางบัญชีสำหรับลูกค้ารายนี้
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
                onClick={() => handlePrintStatement(selectedCustomer)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 shadow-sm flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์สเตทเม้นท์ลูกค้ารายนี้ (F8)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
