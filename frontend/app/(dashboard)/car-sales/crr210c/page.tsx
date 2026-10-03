"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Eye,
  CheckCircle2,
  Clock,
  Car,
  Tag,
  CreditCard,
  Gift,
  FileText,
  User,
  ChevronDown,
  ChevronUp,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  getCRR210ReportOrders,
  type CRR210OrderItem,
  type CRR210AccessoryItem,
} from "@/lib/api"

const PAGE_SIZE = 12

export default function CRR210CPage() {
  const router = useRouter()

  // ─── AS/400 Header Parameters (CRR21001 DSPF) ──────────────────────────
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [modelFrom, setModelFrom] = useState("")
  const [modelTo, setModelTo] = useState("")
  const [chassisFrom, setChassisFrom] = useState("")
  const [chassisTo, setChassisTo] = useState("")
  // OPTION: 1 = ALL, 2 = Pending Only, 3 = Approved Only
  const [approvalOption, setApprovalOption] = useState<"1" | "2" | "3">("1")
  // SELECT: 1 = Without Accessories, 2 = With Accessories
  const [selectAccessories, setSelectAccessories] = useState<"1" | "2">("2")
  // REPORT: 1 = Thai, 2 = English
  const [reportLang, setReportLang] = useState<"1" | "2">("1")
  const [searchQuery, setSearchQuery] = useState("")

  // ─── Data State ────────────────────────────────────────────────────────
  const [items, setItems] = useState<CRR210OrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set())

  // ─── Single Order Detail Modal ──────────────────────────────────────────
  const [selectedOrder, setSelectedOrder] = useState<CRR210OrderItem | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  // ─── Fetch Data ────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let appStatus = "ALL"
      if (approvalOption === "2") appStatus = "N"
      if (approvalOption === "3") appStatus = "Y"

      const res = await getCRR210ReportOrders({
        company_code: companyCode,
        branch_code: branchCode,
        date_from: dateFrom.trim() || undefined,
        date_to: dateTo.trim() || undefined,
        model_from: modelFrom.trim() || undefined,
        model_to: modelTo.trim() || undefined,
        chassis_from: chassisFrom.trim() || undefined,
        chassis_to: chassisTo.trim() || undefined,
        approval_status: appStatus,
        include_accessories: selectAccessories === "2",
        search: searchQuery.trim() || undefined,
        limit: 500,
        page: 1,
      })

      setItems(res.items || [])
    } catch (err) {
      console.error("Error fetching CRR210 report data:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [
    companyCode,
    branchCode,
    dateFrom,
    dateTo,
    modelFrom,
    modelTo,
    chassisFrom,
    chassisTo,
    approvalOption,
    selectAccessories,
    searchQuery,
  ])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Reset page when filters change
  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [
    companyCode,
    branchCode,
    dateFrom,
    dateTo,
    modelFrom,
    modelTo,
    chassisFrom,
    chassisTo,
    approvalOption,
    selectAccessories,
    searchQuery,
  ])

  // Keyboard shortcut listener (F3 Exit, F8 Print, F10 Refresh)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrintReport()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Natural Sorting per AS/400
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const valA = String(a.order_no || "")
      const valB = String(b.order_no || "")
      return as400SortCompare(valA, valB)
    })
  }, [items])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Calculations
  const totalNetAmount = useMemo(() => {
    return sortedItems.reduce((acc, it) => acc + (Number(it.net_amount) || 0), 0)
  }, [sortedItems])

  const totalDownPayment = useMemo(() => {
    return sortedItems.reduce((acc, it) => acc + (Number(it.down_payment) || 0), 0)
  }, [sortedItems])

  // Toggle Row Expansion for Accessories
  const toggleRowExpansion = (orderNo: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    setExpandedRows((prev) => {
      const next = new Set(prev)
      if (next.has(orderNo)) next.delete(orderNo)
      else next.add(orderNo)
      return next
    })
  }

  // Double click handler to view single order
  const handleRowDoubleClick = (order: CRR210OrderItem) => {
    setSelectedOrder(order)
    setDetailModalOpen(true)
  }

  // ─── Export to Excel ───────────────────────────────────────────────────
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRR210C",
      reportTitle: "รายงานใบขอซื้อรถยนต์ประจำวัน (Daily Booking Orders Report)",
      params: {
        "บริษัท": companyCode === "99" ? "99 — บ.ระยองอีซูซุเซลส์ จก." : companyCode,
        "สาขา": branchCode === "00" ? "00 — สำนักงานใหญ่" : branchCode === "ALL" ? "ทุกสาขา" : branchCode,
        "ช่วงวันที่ขอซื้อ": dateFrom && dateTo ? `${dateFrom} ถึง ${dateTo}` : dateFrom ? `ตั้งแต่ ${dateFrom}` : "ทั้งหมด",
        "รุ่นรถ": modelFrom || modelTo ? `${modelFrom || "-"} ถึง ${modelTo || "-"}` : "ทั้งหมด",
        "เลขตัวถัง": chassisFrom || chassisTo ? `${chassisFrom || "-"} ถึง ${chassisTo || "-"}` : "ทั้งหมด",
        "สถานะการอนุมัติ": approvalOption === "1" ? "ทั้งหมด" : approvalOption === "2" ? "ยังไม่อนุมัติ" : "อนุมัติแล้ว",
        "แสดงรายการของแถม": selectAccessories === "2" ? "แสดงของแถม" : "ไม่แสดงของแถม",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "พนักงานขาย",
        "รุ่นรถ",
        "ชื่อรุ่นรถ",
        "สีรถ",
        "เลขเครื่องยนต์",
        "เลขตัวถัง/คัสซี",
        "ราคาขาย (บาท)",
        "ส่วนลด (บาท)",
        "ยอดเงินสุทธิ (บาท)",
        "ไฟแนนซ์",
        "เงินดาวน์ (บาท)",
        "ยอดจัด (บาท)",
        "จำนวนงวด",
        "ดอกเบี้ย (%)",
        "ค่างวด (บาท/ด.)",
        "สถานะอนุมัติ",
        "หมายเหตุ",
      ],
      rows: sortedItems.map((r, idx) => [
        idx + 1,
        r.order_no,
        r.order_date_formatted || "-",
        r.customer_code,
        r.customer_name || "-",
        r.salesman_name || "-",
        r.model_code,
        r.model_name || "-",
        r.color_name || r.color_code || "-",
        r.engine_no || "-",
        r.chassis_no || "-",
        r.unit_price,
        r.discount_amount || 0,
        r.net_amount,
        r.finance_name || r.finance_code || "-",
        r.down_payment || 0,
        Math.max(0, r.net_amount - (r.down_payment || 0)),
        r.terms_months || 0,
        r.interest_rate || 0,
        r.monthly_payment || 0,
        r.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ",
        `${r.note1 || ""} ${r.note2 || ""}`.trim() || "-",
      ]),
      summary: {
        "จำนวนรถยนต์ทั้งสิ้น": `${sortedItems.length} คัน`,
        "ยอดเงินดาวน์รวม": totalDownPayment,
        "ยอดเงินสุทธิรวมทั้งสิ้น": totalNetAmount,
      },
    })
  }

  // ─── Print Engine (AS/400 CRR210PT / CRR210PE Layout) ──────────────────
  const handlePrintReport = () => {
    const isThai = reportLang === "1"
    const title = isThai
      ? "รายงานใบขอซื้อรถยนต์ประจำวัน (Listing Daily Pre-Customer Order)"
      : "Listing Daily Pre-Customer Order - As Request By C/O No."
    const compName = "Rayong Isuzu Sales Co.,Ltd. / บริษัท ระยองอีซูซุเซลส์ จำกัด"
    const branchName = branchCode === "00" ? "สำนักงานใหญ่ (Head Office)" : branchCode === "ALL" ? "ทุกสาขา (All Branches)" : `สาขา ${branchCode}`
    const periodText = dateFrom || dateTo ? `${dateFrom || "-"} ถึง ${dateTo || "-"}` : "ทั้งหมด (All Period)"

    let detailRowsHtml = ""
    sortedItems.forEach((it, idx) => {
      const netVal = it.net_amount || 0
      const downVal = it.down_payment || 0
      const finAmt = Math.max(0, netVal - downVal)

      // Line 1: Basic & Vehicle Details
      detailRowsHtml += `
        <tr style="background-color: ${idx % 2 === 0 ? "#ffffff" : "#fcfdfe"};">
          <td style="text-align: center; font-family: monospace; font-weight: bold; border-top: 1px solid #cbd5e1;">${it.order_no}</td>
          <td style="text-align: center; font-family: monospace; border-top: 1px solid #cbd5e1;">${it.order_date_formatted || "-"}</td>
          <td style="font-family: monospace; border-top: 1px solid #cbd5e1;">${it.customer_code}</td>
          <td style="font-weight: 600; border-top: 1px solid #cbd5e1;">${it.customer_name || "-"}</td>
          <td style="border-top: 1px solid #cbd5e1;">${it.salesman_name || "-"}</td>
          <td style="font-family: monospace; border-top: 1px solid #cbd5e1;">${it.engine_no || "-"}</td>
          <td style="font-family: monospace; font-weight: bold; border-top: 1px solid #cbd5e1;">${it.chassis_no || "-"}</td>
          <td style="font-family: monospace; border-top: 1px solid #cbd5e1;">${it.model_code}</td>
          <td style="border-top: 1px solid #cbd5e1;">${it.model_name || "-"}</td>
          <td style="border-top: 1px solid #cbd5e1;">${it.color_name || it.color_code || "-"}</td>
          <td style="text-align: right; font-family: monospace; border-top: 1px solid #cbd5e1;">${formatCurrency(it.unit_price)}</td>
          <td style="text-align: right; font-family: monospace; border-top: 1px solid #cbd5e1;">${formatCurrency(it.discount_amount || 0)}</td>
          <td style="text-align: right; font-family: monospace; font-weight: bold; color: #047857; border-top: 1px solid #cbd5e1;">${formatCurrency(it.net_amount)}</td>
        </tr>
      `

      // Line 2: Finance & Terms Details
      detailRowsHtml += `
        <tr style="background-color: ${idx % 2 === 0 ? "#f8fafc" : "#f1f5f9"}; font-size: 10px; color: #334155;">
          <td colspan="2" style="text-align: right; font-weight: bold; padding-right: 6px;">ไฟแนนซ์:</td>
          <td colspan="3" style="font-weight: 500;">${it.finance_name ? `${it.finance_code} — ${it.finance_name}` : it.finance_code || "เงินสด / ไม่ระบุ"}</td>
          <td colspan="2" style="text-align: right;">ดาวน์: <b>${formatCurrency(downVal)}</b> | ยอดจัด: <b>${formatCurrency(finAmt)}</b></td>
          <td colspan="2">งวด: <b>${it.terms_months || 0}</b> ด. | ดอกเบี้ย: <b>${(it.interest_rate || 0).toFixed(2)}%</b></td>
          <td colspan="2">ค่างวด: <b>${formatCurrency(it.monthly_payment || 0)}</b> บ./ด.</td>
          <td colspan="2" style="font-style: italic;">${it.note1 || it.note2 ? `หมายเหตุ: ${it.note1 || ""} ${it.note2 || ""}` : ""}</td>
        </tr>
      `

      // Line 3: Accessories Sub-records (if SELECT = 2 and accessories present)
      if (selectAccessories === "2" && it.accessories && it.accessories.length > 0) {
        detailRowsHtml += `
          <tr style="background-color: #fdfdfd;">
            <td colspan="13" style="padding: 2px 10px 6px 30px;">
              <table style="width: 100%; border-collapse: collapse; font-size: 9.5px; background-color: #fafaf9; border: 1px dashed #cbd5e1;">
                <thead>
                  <tr style="background-color: #f5f5f4; color: #57534e;">
                    <th style="padding: 2px 6px; text-align: center; width: 30px;">#</th>
                    <th style="padding: 2px 6px; text-align: left;">รายการของแถม / อุปกรณ์ตกแต่ง</th>
                    <th style="padding: 2px 6px; text-align: center; width: 60px;">ประเภท</th>
                    <th style="padding: 2px 6px; text-align: center; width: 60px;">จำนวน</th>
                    <th style="padding: 2px 6px; text-align: right; width: 90px;">ราคา/หน่วย</th>
                    <th style="padding: 2px 6px; text-align: right; width: 90px;">มูลค่ารวม</th>
                  </tr>
                </thead>
                <tbody>
                  ${it.accessories
                    .map(
                      (acc, aIdx) => `
                    <tr>
                      <td style="text-align: center; color: #78716c;">${aIdx + 1}</td>
                      <td>${acc.item_name}</td>
                      <td style="text-align: center; font-weight: bold; color: ${acc.is_free ? "#15803d" : "#b45309"};">${acc.is_free ? "แถมฟรี" : "คิดเงิน"}</td>
                      <td style="text-align: center; font-family: monospace;">${acc.quantity}</td>
                      <td style="text-align: right; font-family: monospace;">${formatCurrency(acc.unit_price)}</td>
                      <td style="text-align: right; font-family: monospace; font-weight: 500;">${formatCurrency(acc.total_amount)}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </td>
          </tr>
        `
      }
    })

    const html = `
      <div style="text-align: center; margin-bottom: 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <div style="display: flex; justify-content: space-between; align-items: baseline; font-size: 11px; color: #475569; margin-bottom: 4px;">
          <span>Car Sales — CRR210</span>
          <span style="font-size: 14px; font-weight: bold; color: #0f172a;">${compName}</span>
          <span>วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        <h2 style="font-size: 14px; font-weight: bold; margin: 2px 0; color: #1e293b;">${title}</h2>
        <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
          <span><b>สาขา:</b> ${branchName}</span>
          <span style="margin-left: 20px;"><b>ประจำช่วงวันที่:</b> ${periodText}</span>
          <span style="margin-left: 20px;"><b>จำนวนคัน:</b> ${sortedItems.length} คัน</span>
          <span style="margin-left: 20px; font-weight: bold; color: #047857;"><b>มูลค่ารวมสุทธิ:</b> ฿${formatCurrency(totalNetAmount)}</span>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 10.5px; border: 1px solid #94a3b8;">
        <thead>
          <tr style="background-color: #e2e8f0; color: #0f172a;">
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: center; width: 75px;">เลขที่ขอซื้อ</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: center; width: 68px;">วันที่ขอซื้อ</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 75px;">รหัสลูกค้า</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 140px;">ชื่อลูกค้า</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 110px;">พนักงานขาย</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 85px;">เครื่องยนต์</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 125px;">เลขตัวถัง/คัสซี</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 75px;">รหัสรุ่น</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left;">ชื่อรุ่นรถยนต์</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; width: 70px;">สี</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: right; width: 85px;">ราคาขาย</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: right; width: 70px;">ส่วนลด</th>
            <th style="border: 1px solid #94a3b8; padding: 4px 6px; text-align: right; width: 95px;">ยอดเงินสุทธิ</th>
          </tr>
        </thead>
        <tbody>
          ${detailRowsHtml}
        </tbody>
        <tfoot>
          <tr style="background-color: #f1f5f9; font-weight: bold; border-top: 2px solid #64748b;">
            <td colspan="10" style="border: 1px solid #94a3b8; padding: 6px 8px; text-align: right; font-size: 11px;">
              ** รวมทั้งหมด (${sortedItems.length} คัน) | เงินดาวน์รวม: ฿${formatCurrency(totalDownPayment)} | ยอดรวมสุทธิทั้งสิ้น:
            </td>
            <td colspan="3" style="border: 1px solid #94a3b8; padding: 6px 8px; text-align: right; font-family: monospace; font-size: 12px; color: #b91c1c;">
              ฿${formatCurrency(totalNetAmount)}
            </td>
          </tr>
        </tfoot>
      </table>

      <div style="margin-top: 36px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; text-align: center; font-size: 11px; page-break-inside: avoid;">
        <div>
          <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
          <p style="margin: 0; font-weight: 500;">ผู้จัดทำรายงาน</p>
          <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">วันที่: ......./......./.......</p>
        </div>
        <div>
          <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
          <p style="margin: 0; font-weight: 500;">ผู้ตรวจสอบ</p>
          <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">วันที่: ......./......./.......</p>
        </div>
        <div>
          <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
          <p style="margin: 0; font-weight: 500;">สมุห์บัญชี</p>
          <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">วันที่: ......./......./.......</p>
        </div>
        <div>
          <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
          <p style="margin: 0; font-weight: 500;">ผู้จัดการฝ่ายขาย</p>
          <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">วันที่: ......./......./.......</p>
        </div>
      </div>
      <div style="margin-top: 16px; text-align: left; font-size: 9.5px; color: #94a3b8;">
        *** End Of Report (CRR210PT)
      </div>
    `

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "1123px"
    iframe.style.height = "794px"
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
            @page { size: A4 landscape; margin: 8mm 8mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
            table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
            tr { page-break-inside: avoid; page-break-after: auto; }
            thead { display: table-header-group; }
            tfoot { display: table-footer-group; }
            th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }
          </style>
        </head>
        <body>
          ${html}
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
      }, 2000)
    }, 400)
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* ─── Header Banner ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <Badge className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
            CRR210C
          </Badge>
          <div>
            <h1 className="font-bold text-base text-slate-900 dark:text-slate-100 leading-tight">
              รายงานใบขอซื้อรถยนต์ประจำวัน (Daily Booking Orders Report)
            </h1>
            <p className="text-[11px] text-slate-500 font-mono">
              ISZLIB / CARSRC / CRR210 — BIKOT5 / BIKOM5
            </p>
          </div>
          <Badge
            variant="secondary"
            className="text-[11px] font-mono bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 ml-2"
          >
            {sortedItems.length} คัน
          </Badge>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs px-2.5 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          onClick={fetchData}
          title="รีเฟรชข้อมูล (F10)"
        >
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", loading && "animate-spin")} />
          รีเฟรช (F10)
        </Button>
      </div>

      {/* ─── AS/400 Filter Bar (CRR210S / CRR21001) ────────────────────── */}
      <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 text-xs space-y-2.5">
        {/* Row 1: Company, Branch, Date Range, Status Option, Accessories Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Company */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 px-2 border border-slate-300 rounded text-xs bg-slate-50 dark:bg-slate-800 outline-none font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
              <option value="01">01 — บ.อีซูซุอันดามันเซลส์ จก.</option>
              <option value="ALL">ALL — ทุกบริษัท</option>
            </select>
          </div>

          {/* Branch */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">สาขา:</span>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 px-2 border border-slate-300 rounded text-xs bg-slate-50 dark:bg-slate-800 outline-none font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="00">00 — สำนักงานใหญ่</option>
              <option value="01">01 — สาขา 1</option>
              <option value="02">02 — สาขา 2</option>
              <option value="ALL">ALL — ทุกสาขา</option>
            </select>
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

          {/* Date Range with AS400DatePicker */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">วันที่ขอซื้อ จาก:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={setDateFrom}
                className="h-7 text-xs"
              />
            </div>
            <span className="text-slate-400">ถึง:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={setDateTo}
                className="h-7 text-xs"
              />
            </div>
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

          {/* OPTION: Approval Status */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">สถานะ:</span>
            <div className="flex rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setApprovalOption("1")}
                className={cn(
                  "px-2.5 py-0.5 text-[11px] rounded font-medium transition-colors",
                  approvalOption === "1"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                ทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => setApprovalOption("3")}
                className={cn(
                  "px-2.5 py-0.5 text-[11px] rounded font-medium transition-colors",
                  approvalOption === "3"
                    ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                อนุมัติแล้ว
              </button>
              <button
                type="button"
                onClick={() => setApprovalOption("2")}
                className={cn(
                  "px-2.5 py-0.5 text-[11px] rounded font-medium transition-colors",
                  approvalOption === "2"
                    ? "bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                )}
              >
                ยังไม่อนุมัติ
              </button>
            </div>
          </div>

          {/* SELECT: Accessories toggle */}
          <label className="flex items-center gap-1.5 cursor-pointer ml-auto select-none bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700">
            <input
              type="checkbox"
              checked={selectAccessories === "2"}
              onChange={(e) => setSelectAccessories(e.target.checked ? "2" : "1")}
              className="rounded text-blue-600 focus:ring-0 cursor-pointer h-3.5 w-3.5"
            />
            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
              แสดงรายการของแถม (With Accessories)
            </span>
          </label>
        </div>

        {/* Row 2: Model Range, Chassis Range, Search Box, Quick Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          {/* Model Range */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">รุ่นรถ:</span>
            <Input
              value={modelFrom}
              onChange={(e) => setModelFrom(e.target.value.toUpperCase())}
              maxLength={20}
              className="h-7 w-24 text-xs font-mono bg-slate-50 dark:bg-slate-950 uppercase"
              title="รหัสรุ่นรถยนต์เริ่มต้น"
            />
            <span className="text-slate-400">-</span>
            <Input
              value={modelTo}
              onChange={(e) => setModelTo(e.target.value.toUpperCase())}
              maxLength={20}
              className="h-7 w-24 text-xs font-mono bg-slate-50 dark:bg-slate-950 uppercase"
              title="รหัสรุ่นรถยนต์สิ้นสุด"
            />
          </div>

          {/* Chassis Range */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">เลขตัวถัง:</span>
            <Input
              value={chassisFrom}
              onChange={(e) => setChassisFrom(e.target.value.toUpperCase())}
              maxLength={20}
              className="h-7 w-28 text-xs font-mono bg-slate-50 dark:bg-slate-950 uppercase"
              title="เลขตัวถังเริ่มต้น"
            />
            <span className="text-slate-400">-</span>
            <Input
              value={chassisTo}
              onChange={(e) => setChassisTo(e.target.value.toUpperCase())}
              maxLength={20}
              className="h-7 w-28 text-xs font-mono bg-slate-50 dark:bg-slate-950 uppercase"
              title="เลขตัวถังสิ้นสุด"
            />
          </div>

          {/* Report Language (REPORT) */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">ภาษา:</span>
            <select
              value={reportLang}
              onChange={(e) => setReportLang(e.target.value as "1" | "2")}
              className="h-7 px-2 border border-slate-300 rounded text-xs bg-slate-50 dark:bg-slate-800 outline-none font-medium"
            >
              <option value="1">ภาษาไทย (Thai)</option>
              <option value="2">English (อังกฤษ)</option>
            </select>
          </div>

          {/* Search Box */}
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") fetchData()
              }}
              className="h-7 pl-8 text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
            />
          </div>

          {/* Action Buttons */}
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white"
            onClick={fetchData}
          >
            ค้นหา (Enter)
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs px-2 text-slate-500"
            onClick={() => {
              setSearchQuery("")
              setDateFrom("")
              setDateTo("")
              setModelFrom("")
              setModelTo("")
              setChassisFrom("")
              setChassisTo("")
              setApprovalOption("1")
              setSelectAccessories("2")
            }}
          >
            ล้างตัวกรอง
          </Button>
        </div>
      </div>

      {/* ─── Main Table Area ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-3">
        <div className="border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="h-8 py-1 px-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-10 text-center">
                  #
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-24">
                  เลขที่ขอซื้อ
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-24 text-center">
                  วันที่ขอซื้อ
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-24">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 min-w-[140px]">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-28">
                  พนักงานขาย
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-24">
                  รุ่นรถ
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 min-w-[140px]">
                  ชื่อรุ่นรถยนต์
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-36">
                  เลขตัวถัง/คัสซี
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-24 text-right">
                  ราคาขาย
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-20 text-right">
                  ส่วนลด
                </TableHead>
                <TableHead className="h-8 py-1 px-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-28 text-right">
                  ยอดเงินสุทธิ
                </TableHead>
                <TableHead className="h-8 py-1 px-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-20 text-center">
                  สถานะ
                </TableHead>
                <TableHead className="h-8 py-1 px-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 w-12 text-center">
                  ของแถม
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={14} className="h-48 text-center text-xs text-muted-foreground">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                    กำลังโหลดข้อมูลรายงาน CRR210...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={14} className="h-48 text-center text-xs text-muted-foreground">
                    ไม่พบข้อมูลใบขอซื้อรถยนต์ตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((r, idx) => {
                  const absoluteIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === absoluteIdx
                  const isExpanded = expandedRows.has(r.order_no)
                  const accCount = r.accessories_count || (r.accessories ? r.accessories.length : 0)

                  return (
                    <React.Fragment key={r.order_no}>
                      {/* Line 1: Primary Order Information */}
                      <TableRow
                        onClick={() => setSelectedRowIndex(absoluteIdx)}
                        onDoubleClick={() => handleRowDoubleClick(r)}
                        title="ดับเบิลคลิกเพื่อดูรายละเอียดและพิมพ์เอกสาร"
                        className={cn(
                          "h-8 text-xs cursor-pointer border-b border-slate-200 dark:border-slate-800 transition-colors",
                          isSelected
                            ? "bg-blue-50/90 dark:bg-blue-950/40 font-medium"
                            : idx % 2 === 0
                            ? "bg-white dark:bg-slate-900 hover:bg-slate-50/80"
                            : "bg-slate-50/60 dark:bg-slate-900/60 hover:bg-slate-100/60"
                        )}
                      >
                        <TableCell className="h-8 py-1 px-2 text-center text-muted-foreground font-mono text-[11px]">
                          {absoluteIdx + 1}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {r.order_no}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-center font-mono">
                          {r.order_date_formatted || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono">
                          {r.customer_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-medium truncate max-w-[180px]">
                          {r.customer_name || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-slate-600 dark:text-slate-400 truncate max-w-[120px]">
                          {r.salesman_name || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono font-semibold">
                          {r.model_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 truncate max-w-[160px]">
                          {r.model_name || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {r.chassis_no || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-right font-mono">
                          {formatCurrency(r.unit_price)}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-right font-mono text-slate-600">
                          {r.discount_amount ? formatCurrency(r.discount_amount) : "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          ฿{formatCurrency(r.net_amount)}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] py-0 px-1.5",
                              r.is_approved
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                : "bg-amber-50 text-amber-700 border-amber-300"
                            )}
                          >
                            {r.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
                          </Badge>
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2 text-center">
                          {accCount > 0 ? (
                            <button
                              type="button"
                              onClick={(e) => toggleRowExpansion(r.order_no, e)}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100"
                            >
                              <Gift className="h-3 w-3" />
                              <span>{accCount}</span>
                              {isExpanded ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700">-</span>
                          )}
                        </TableCell>
                      </TableRow>

                      {/* Line 2: Secondary Finance & Expenses Sub-Row */}
                      <TableRow
                        className={cn(
                          "border-b border-slate-200/80 dark:border-slate-800 text-[11px]",
                          isSelected
                            ? "bg-blue-50/50 dark:bg-blue-950/20"
                            : "bg-slate-50/50 dark:bg-slate-900/30 text-slate-600 dark:text-slate-400"
                        )}
                      >
                        <TableCell className="py-1 px-2" />
                        <TableCell colSpan={13} className="py-1 px-2.5">
                          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                            <span className="flex items-center gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">ไฟแนนซ์:</span>
                              <span className="font-mono text-slate-800 dark:text-slate-200">
                                {r.finance_name ? `${r.finance_code} — ${r.finance_name}` : r.finance_code || "เงินสด / ไม่ระบุ"}
                              </span>
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">ดาวน์:</span>
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                ฿{formatCurrency(r.down_payment || 0)}
                              </span>
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">ยอดจัด:</span>
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                ฿{formatCurrency(Math.max(0, r.net_amount - (r.down_payment || 0)))}
                              </span>
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">งวด:</span>
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                {r.terms_months || 0} งวด
                              </span>
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">ดอกเบี้ย:</span>
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                {(r.interest_rate || 0).toFixed(2)}%
                              </span>
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">ค่างวด:</span>
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                ฿{formatCurrency(r.monthly_payment || 0)} บ./ด.
                              </span>
                            </span>
                            {r.engine_no && (
                              <span className="flex items-center gap-1 text-slate-500">
                                <span>เครื่องยนต์:</span>
                                <span className="font-mono">{r.engine_no}</span>
                              </span>
                            )}
                            {(r.note1 || r.note2) && (
                              <span className="flex items-center gap-1 text-slate-500 italic ml-auto">
                                <span>หมายเหตุ:</span>
                                <span>{`${r.note1 || ""} ${r.note2 || ""}`.trim()}</span>
                              </span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>

                      {/* Line 3: Expanded Accessories Sub-table */}
                      {isExpanded && r.accessories && r.accessories.length > 0 && (
                        <TableRow className="bg-purple-50/40 dark:bg-purple-950/20 border-b border-purple-200 dark:border-purple-900">
                          <TableCell className="py-2" />
                          <TableCell colSpan={13} className="py-2 px-3">
                            <div className="rounded border border-purple-200 dark:border-purple-800 overflow-hidden bg-white dark:bg-slate-900">
                              <div className="bg-purple-100/60 dark:bg-purple-900/40 px-3 py-1 text-[11px] font-semibold text-purple-900 dark:text-purple-200 flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  <Gift className="h-3.5 w-3.5 text-purple-600" />
                                  รายการของแถมและอุปกรณ์ตกแต่ง ({r.accessories.length} รายการ) — ใบขอซื้อเลขที่ {r.order_no}
                                </span>
                              </div>
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b border-purple-100 dark:border-purple-800 text-[10px] text-slate-500 bg-slate-50 dark:bg-slate-800">
                                    <th className="py-1 px-2 text-center w-8">#</th>
                                    <th className="py-1 px-3 text-left">รายการของแถม / อุปกรณ์ตกแต่ง</th>
                                    <th className="py-1 px-2 text-center w-24">ประเภท</th>
                                    <th className="py-1 px-2 text-center w-16">จำนวน</th>
                                    <th className="py-1 px-3 text-right w-24">ราคา/หน่วย</th>
                                    <th className="py-1 px-3 text-right w-28">มูลค่ารวม</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.accessories.map((acc, aIdx) => (
                                    <tr
                                      key={aIdx}
                                      className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-purple-50/20"
                                    >
                                      <td className="py-1 px-2 text-center font-mono text-[10px] text-slate-400">
                                        {aIdx + 1}
                                      </td>
                                      <td className="py-1 px-3 font-medium text-slate-800 dark:text-slate-200">
                                        {acc.item_name}
                                      </td>
                                      <td className="py-1 px-2 text-center">
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            "text-[9px] py-0 px-1 font-semibold",
                                            acc.is_free
                                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                              : "bg-amber-50 text-amber-700 border-amber-200"
                                          )}
                                        >
                                          {acc.is_free ? "แถมฟรี" : "คิดเงิน"}
                                        </Badge>
                                      </td>
                                      <td className="py-1 px-2 text-center font-mono font-medium">
                                        {acc.quantity}
                                      </td>
                                      <td className="py-1 px-3 text-right font-mono">
                                        {formatCurrency(acc.unit_price)}
                                      </td>
                                      <td className="py-1 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                                        {formatCurrency(acc.total_amount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ─── Sticky Bottom Summary Footer (Gold Standard Image 1 ICM210C) ── */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-6 py-2.5 flex items-center justify-between text-xs gap-4 z-20">
        {/* Left: Summary */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600 dark:text-slate-400">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{sortedItems.length}</strong> คัน
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            เงินดาวน์รวม: <strong className="text-blue-700 dark:text-blue-400 font-bold">฿{formatCurrency(totalDownPayment)}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            ยอดเงินสุทธิรวม: <strong className="text-red-700 dark:text-red-400 font-bold">฿{formatCurrency(totalNetAmount)}</strong>
          </span>
        </div>

        {/* Center: Pagination */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 border-slate-200 dark:border-slate-700"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-xs font-mono text-slate-600 dark:text-slate-400 px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 border-slate-200 dark:border-slate-700"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Actions with Exit (F3) on Far Right */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrintReport}
            className="h-8 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700 font-medium"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs px-2.5 border-slate-300 hover:bg-slate-50 text-slate-700 font-medium"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="h-8 text-xs px-3 border-slate-300 hover:bg-slate-100 text-slate-700 font-medium"
          >
            <LogOut className="h-3.5 w-3.5 mr-1 text-slate-600" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── Single Order Detail Modal (Double-Click Preview) ─────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2">
                <Car className="h-4 w-4 text-blue-600" />
                <span>รายละเอียดใบขอซื้อรถยนต์ — เลขที่ {selectedOrder?.order_no}</span>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "text-xs px-2 py-0.5",
                  selectedOrder?.is_approved
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-amber-50 text-amber-700 border-amber-300"
                )}
              >
                {selectedOrder?.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
              </Badge>
            </DialogTitle>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-4 text-xs">
              {/* Header Box: Customer & Salesman */}
              <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <div>
                  <h4 className="font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-blue-600" /> ข้อมูลลูกค้า
                  </h4>
                  <p><span className="text-slate-500">รหัสลูกค้า:</span> <strong className="font-mono">{selectedOrder.customer_code}</strong></p>
                  <p><span className="text-slate-500">ชื่อลูกค้า:</span> <strong>{selectedOrder.customer_name}</strong></p>
                  <p><span className="text-slate-500">วันที่ขอซื้อ:</span> <span className="font-mono">{selectedOrder.order_date_formatted || "-"}</span></p>
                </div>
                <div>
                  <h4 className="font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-emerald-600" /> ข้อมูลการขาย
                  </h4>
                  <p><span className="text-slate-500">พนักงานขาย:</span> <strong>{selectedOrder.salesman_name || "-"}</strong></p>
                  <p><span className="text-slate-500">บริษัท/สาขา:</span> {selectedOrder.company_code} / {selectedOrder.branch_code}</p>
                  <p><span className="text-slate-500">วันที่ส่งมอบ:</span> <span className="font-mono">{selectedOrder.delivery_date_formatted || "-"}</span></p>
                </div>
              </div>

              {/* Vehicle Specifications */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <h4 className="font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                  <Car className="h-3.5 w-3.5 text-indigo-600" /> ข้อมูลตัวรถยนต์
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block">รหัสรุ่นรถ:</span>
                    <strong className="font-mono">{selectedOrder.model_code}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ชื่อรุ่นรถ:</span>
                    <strong>{selectedOrder.model_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">สีรถ:</span>
                    <strong>{selectedOrder.color_name || selectedOrder.color_code || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">เลขตัวถัง/คัสซี:</span>
                    <strong className="font-mono text-blue-700 dark:text-blue-400">{selectedOrder.chassis_no || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">เลขเครื่องยนต์:</span>
                    <strong className="font-mono">{selectedOrder.engine_no || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ประเภทการขาย:</span>
                    <strong>{selectedOrder.sale_type || "-"}</strong>
                  </div>
                </div>
              </div>

              {/* Finance & Pricing Terms */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <h4 className="font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-amber-600" /> ยอดเงินและเงื่อนไขไฟแนนซ์
                </h4>
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <span className="text-slate-500 block">ราคาขาย:</span>
                    <strong className="font-mono text-sm">฿{formatCurrency(selectedOrder.unit_price)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ส่วนลด:</span>
                    <strong className="font-mono text-sm text-slate-600">฿{formatCurrency(selectedOrder.discount_amount || 0)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ยอดสุทธิ:</span>
                    <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">฿{formatCurrency(selectedOrder.net_amount)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">เงินดาวน์:</span>
                    <strong className="font-mono text-sm text-blue-700 dark:text-blue-400">฿{formatCurrency(selectedOrder.down_payment || 0)}</strong>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-3 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">ไฟแนนซ์:</span>
                    <strong>{selectedOrder.finance_name || selectedOrder.finance_code || "เงินสด"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ยอดจัดไฟแนนซ์:</span>
                    <strong className="font-mono">฿{formatCurrency(Math.max(0, selectedOrder.net_amount - (selectedOrder.down_payment || 0)))}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">จำนวนงวด / ดอกเบี้ย:</span>
                    <strong className="font-mono">{selectedOrder.terms_months || 0} งวด ({(selectedOrder.interest_rate || 0).toFixed(2)}%)</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ค่างวดต่อเดือน:</span>
                    <strong className="font-mono">฿{formatCurrency(selectedOrder.monthly_payment || 0)}</strong>
                  </div>
                </div>
              </div>

              {/* Accessories List */}
              {selectedOrder.accessories && selectedOrder.accessories.length > 0 && (
                <div className="p-3 bg-purple-50/50 dark:bg-purple-950/20 rounded border border-purple-200 dark:border-purple-800">
                  <h4 className="font-semibold text-purple-900 dark:text-purple-200 mb-2 flex items-center gap-1.5">
                    <Gift className="h-3.5 w-3.5 text-purple-600" /> รายการของแถม ({selectedOrder.accessories.length} รายการ)
                  </h4>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-purple-200 dark:border-purple-800 text-slate-500">
                        <th className="py-1 px-2 text-center w-8">#</th>
                        <th className="py-1 px-2 text-left">รายการของแถม</th>
                        <th className="py-1 px-2 text-center w-20">ประเภท</th>
                        <th className="py-1 px-2 text-center w-16">จำนวน</th>
                        <th className="py-1 px-2 text-right w-24">ราคา</th>
                        <th className="py-1 px-2 text-right w-24">รวมเงิน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedOrder.accessories.map((acc, aIdx) => (
                        <tr key={aIdx} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-1 px-2 text-center font-mono text-[10px]">{aIdx + 1}</td>
                          <td className="py-1 px-2 font-medium">{acc.item_name}</td>
                          <td className="py-1 px-2 text-center">
                            <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-bold", acc.is_free ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>
                              {acc.is_free ? "แถมฟรี" : "คิดเงิน"}
                            </span>
                          </td>
                          <td className="py-1 px-2 text-center font-mono">{acc.quantity}</td>
                          <td className="py-1 px-2 text-right font-mono">{formatCurrency(acc.unit_price)}</td>
                          <td className="py-1 px-2 text-right font-mono font-semibold">{formatCurrency(acc.total_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDetailModalOpen(false)}
            >
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
