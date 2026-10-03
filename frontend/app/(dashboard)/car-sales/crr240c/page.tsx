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
  Car,
  Building2,
  Calendar,
  CreditCard,
  User,
  CheckCircle2,
  XCircle,
  Clock,
  Gift,
  FileText,
  BadgeDollarSign,
  TrendingUp,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  getCarSalesSummary,
  getCarSalesSummaryDetail,
  type CarSalesSummaryItem,
  type CarSalesSummaryAccessory,
  type CarSalesSummaryFilterParams,
} from "@/lib/api"

const PAGE_SIZE = 10

export default function CRR240CPage() {
  const router = useRouter()

  // ─── AS/400 Header Parameters (CRR24001 DSPF) ──────────────────────────
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [departmentCode, setDepartmentCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [modelFrom, setModelFrom] = useState("")
  const [modelTo, setModelTo] = useState("")
  const [chassisFrom, setChassisFrom] = useState("")
  const [chassisTo, setChassisTo] = useState("")
  const [orderNoFrom, setOrderNoFrom] = useState("")
  const [orderNoTo, setOrderNoTo] = useState("")
  // SELECT: 1 = Invoice No, 2 = Order No, 3 = Finance Code, 4 = Customer, 5 = Net Sales
  const [sortBy, setSortBy] = useState<"1" | "2" | "3" | "4" | "5">("1")
  // Status: ALL, A = ปกติ, C = ยกเลิก
  const [status, setStatus] = useState<"ALL" | "A" | "C">("ALL")
  // Approval: ALL, Y = อนุมัติแล้ว, N = รออนุมัติ
  const [isApproved, setIsApproved] = useState<"ALL" | "Y" | "N">("ALL")
  // REPORT: 1 = ภาษาไทย, 2 = English, 3 = Both
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")
  const [searchQuery, setSearchQuery] = useState("")

  // ─── Data State ────────────────────────────────────────────────────────
  const [items, setItems] = useState<CarSalesSummaryItem[]>([])
  const [totalUnits, setTotalUnits] = useState(0)
  const [totalSalesAmount, setTotalSalesAmount] = useState(0)
  const [totalDownPayment, setTotalDownPayment] = useState(0)
  const [totalNetAmount, setTotalNetAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // ─── Single Order Detail Modal ──────────────────────────────────────────
  const [selectedOrder, setSelectedOrder] = useState<CarSalesSummaryItem | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // ─── Fetch Data ────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params: CarSalesSummaryFilterParams = {
        company_code: companyCode,
        branch_code: branchCode,
        department_code: departmentCode !== "ALL" ? departmentCode : undefined,
        date_from: dateFrom.trim() || undefined,
        date_to: dateTo.trim() || undefined,
        model_from: modelFrom.trim() || undefined,
        model_to: modelTo.trim() || undefined,
        chassis_from: chassisFrom.trim() || undefined,
        chassis_to: chassisTo.trim() || undefined,
        order_no_from: orderNoFrom ? parseInt(orderNoFrom, 10) : undefined,
        order_no_to: orderNoTo ? parseInt(orderNoTo, 10) : undefined,
        sort_by: sortBy,
        status: status !== "ALL" ? status : undefined,
        is_approved: isApproved !== "ALL" ? isApproved : undefined,
        search: searchQuery.trim() || undefined,
        limit: 500,
        page: 1,
      }

      const res = await getCarSalesSummary(params)
      setItems(res.items || [])
      setTotalUnits(res.total_units || 0)
      setTotalSalesAmount(res.total_sales_amount || 0)
      setTotalDownPayment(res.total_down_payment || 0)
      setTotalNetAmount(res.total_net_amount || 0)
    } catch (err) {
      console.error("Error fetching CRR240 sales summary:", err)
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
    modelFrom,
    modelTo,
    chassisFrom,
    chassisTo,
    orderNoFrom,
    orderNoTo,
    sortBy,
    status,
    isApproved,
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
    departmentCode,
    dateFrom,
    dateTo,
    modelFrom,
    modelTo,
    chassisFrom,
    chassisTo,
    orderNoFrom,
    orderNoTo,
    sortBy,
    status,
    isApproved,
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
  })

  // ─── Pagination Calculations (Strictly 10 Rows Standard) ────────────────
  const totalRecords = items.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  // ─── Open Detail Modal ─────────────────────────────────────────────────
  const handleOpenDetail = async (order: CarSalesSummaryItem) => {
    setSelectedOrder(order)
    setDetailModalOpen(true)
    setLoadingDetail(true)
    try {
      const full = await getCarSalesSummaryDetail(order.order_no)
      setSelectedOrder(full)
    } catch (err) {
      console.error("Error loading detail:", err)
    } finally {
      setLoadingDetail(false)
    }
  }

  // ─── Single Delivery / Sales Voucher Print (CRM240P / CRM230P) ─────────
  const handlePrintVoucher = (order: CarSalesSummaryItem) => {
    const title = `ใบส่งมอบและสรุปการขาย_${order.order_no}`
    const thaiWords = thaiBahtText(order.net_amount)
    const companyTitle =
      order.company_code === "88"
        ? "บริษัท อีซูซุระยอง จำกัด"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"
    const branchTitle =
      order.branch_code === "01" ? "สาขาปลวกแดง (00001)" : "สำนักงานใหญ่ (00000)"

    const html = `
      <div style="font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.4; padding: 24px; max-width: 800px; margin: 0 auto;">
        
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
          <div>
            <h1 style="font-size: 20px; font-weight: 700; margin: 0 0 4px 0; color: #0f172a;">${companyTitle}</h1>
            <p style="font-size: 13px; margin: 0; color: #334155;">
              ${branchTitle} | เลขประจำตัวผู้เสียภาษี: 0-2155-39000-88-8
            </p>
            <p style="font-size: 11px; margin: 2px 0 0 0; color: #64748b;">
              99 หมู่ 3 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000 โทร. 038-611234
            </p>
          </div>
          <div style="text-align: right;">
            <div style="display: inline-block; border: 1.5px solid #0f172a; padding: 6px 14px; text-align: center; border-radius: 4px;">
              <span style="font-size: 14px; font-weight: 700; display: block;">ใบส่งมอบและสรุปการขายรถยนต์</span>
              <span style="font-size: 10.5px; color: #475569; font-family: monospace;">DELIVERY & SALES SUMMARY (CRR240)</span>
            </div>
            <div style="margin-top: 6px; font-size: 12px; font-family: monospace;">
              <b>เลขที่ใบกำกับ:</b> <span style="font-size: 14px; font-weight: bold; color: #1d4ed8;">RY-${order.invoice_no}</span>
            </div>
            <div style="font-size: 11px; color: #475569;">
              <b>วันที่ขาย/ส่งมอบ:</b> ${order.invoice_date_formatted || "-"}
            </div>
          </div>
        </div>

        <!-- Order & Customer Info Box -->
        <div style="display: grid; grid-template-columns: 3fr 2fr; gap: 16px; margin-bottom: 16px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background-color: #f8fafc;">
          <div>
            <div style="margin-bottom: 4px;"><b>ชื่อลูกค้า / ผู้สั่งซื้อ:</b> <span style="font-size: 13px; font-weight: 600;">${order.customer_name}</span> (รหัส: ${order.customer_code})</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>ที่อยู่:</b> ${order.customer_address1 || order.customer_address2 || "-"}</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>โทรศัพท์:</b> ${order.customer_phone || "-"}</div>
            <div style="color: #334155;"><b>เลขประจำตัวผู้เสียภาษี:</b> ${order.customer_tax_id || "-"}</div>
          </div>
          <div style="border-left: 1px dashed #cbd5e1; padding-left: 14px;">
            <div style="margin-bottom: 4px;"><b>เลขที่ใบขอซื้อ (C.O. No.):</b> <span style="font-family: monospace; font-weight: bold; color: #6d28d9;">${order.order_no}</span></div>
            <div style="margin-bottom: 4px;"><b>วันที่ขอซื้อ:</b> ${order.order_date_formatted || "-"}</div>
            <div style="margin-bottom: 4px;"><b>พนักงานขาย:</b> ${order.salesman_name || order.salesman_code || "-"}</div>
            <div style="color: #334155;"><b>ไฟแนนซ์:</b> ${order.finance_name || order.finance_code || "ซื้อสด"}</div>
          </div>
        </div>

        <!-- Vehicle Details Box -->
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 16px; font-size: 12px; background-color: #fafaf9;">
          <h3 style="font-size: 13px; font-weight: 700; margin: 0 0 8px 0; color: #3b0764; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            ข้อมูลรถยนต์ที่ส่งมอบ
          </h3>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
            <div><b>รุ่นรถยนต์:</b> ${order.model_name || order.model_code || "-"}</div>
            <div><b>สีรถยนต์:</b> ${order.color_name || order.color_code || "-"}</div>
            <div><b>ประเภทการขาย:</b> ${order.finance_code ? "เช่าซื้อ / ไฟแนนซ์" : "ขายสด"}</div>
            <div><b>เลขเครื่องยนต์:</b> <span style="font-family: monospace; font-weight: 600;">${order.engine_no || "-"}</span></div>
            <div style="grid-column: span 2;"><b>เลขตัวถัง (คัสซี):</b> <span style="font-family: monospace; font-weight: bold; color: #1e3a8a;">${order.chassis_no || "-"}</span></div>
          </div>
        </div>

        <!-- Financial Summary Breakdown -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8;">
              <th style="padding: 6px 10px; text-align: left;">รายการทางการเงิน</th>
              <th style="padding: 6px 10px; text-align: right; width: 140px;">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px;">ราคาขายตัวรถ (Sales Price)</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace; font-weight: 600;">${formatCurrency(order.unit_price)}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px;">หัก เงินดาวน์ (Down Payment)</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace; color: #dc2626;">-${formatCurrency(order.down_payment)}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px;">ยอดจัดเช่าซื้อไฟแนนซ์ (Finance Amount)</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(order.finance_amount)}</td>
            </tr>
            ${order.discount_amount > 0 ? `
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">ส่วนลดพิเศษ / ซัพดาวน์ (Discount / Support Down)</td>
                <td style="padding: 6px 10px; text-align: right; font-family: monospace; color: #dc2626;">-${formatCurrency(order.discount_amount)}</td>
              </tr>
            ` : ""}
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px;">ภาษีมูลค่าเพิ่ม (VAT 7%)</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(order.tax_amount)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="background-color: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a;">
              <td style="padding: 8px 10px; font-weight: 700;">
                ยอดรวมสุทธิทั้งสิ้น (Net Total Amount): <span style="font-weight: normal; color: #1e3a8a;">(${thaiWords})</span>
              </td>
              <td style="padding: 8px 10px; text-align: right; font-weight: 700; font-size: 15px; color: #047857; font-family: monospace;">
                ${formatCurrency(order.net_amount)}
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- Accessories Table if any -->
        ${order.accessories && order.accessories.length > 0 ? `
          <div style="margin-bottom: 16px;">
            <h4 style="font-size: 12px; font-weight: 700; margin: 0 0 6px 0; color: #1e293b;">รายการของแถมและอุปกรณ์ตกแต่ง (${order.accessories.length} รายการ)</h4>
            <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
              <thead>
                <tr style="background-color: #f1f5f9; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1;">
                  <th style="padding: 4px 6px; text-align: center; width: 40px;">ลำดับ</th>
                  <th style="padding: 4px 6px; text-align: left;">รหัส / รายการอุปกรณ์</th>
                  <th style="padding: 4px 6px; text-align: center; width: 60px;">จำนวน</th>
                  <th style="padding: 4px 6px; text-align: right; width: 90px;">ราคา (บาท)</th>
                  <th style="padding: 4px 6px; text-align: center; width: 70px;">ประเภท</th>
                </tr>
              </thead>
              <tbody>
                ${order.accessories.map((acc, idx) => `
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 4px 6px; text-align: center;">${idx + 1}</td>
                    <td style="padding: 4px 6px;"><b>${acc.accessory_code}</b> ${acc.accessory_name}</td>
                    <td style="padding: 4px 6px; text-align: center;">${acc.quantity}</td>
                    <td style="padding: 4px 6px; text-align: right; font-family: monospace;">${formatCurrency(acc.net_amount)}</td>
                    <td style="padding: 4px 6px; text-align: center; color: ${acc.is_free_bool ? "#16a34a" : "#475569"}; font-weight: 600;">
                      ${acc.is_free_bool ? "แถมฟรี" : "คิดเงิน"}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : ""}

        <!-- 3 Signature Blocks -->
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; text-align: center; font-size: 11px; margin-top: 32px;">
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${order.customer_name} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้รับมอบรถยนต์</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${order.salesman_name || order.user_code || "พนักงานขาย"} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้ส่งมอบรถยนต์ / พนักงานขาย</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( .................................................... )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้จัดการฝ่ายขาย / ผู้อนุมัติ</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 24px; border-top: 1px dotted #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          <span>ISZLIB / CARSRC / CRR240 — AS/400 BIKOM5</span>
          <span>เอกสารพิมพ์เมื่อ: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH")}</span>
        </div>
      </div>
    `

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "210mm"
    iframe.style.height = "297mm"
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
            @page { size: A4 portrait; margin: 10mm 10mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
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

  // ─── Full Sales Summary Report Print (CRR240PT) ─────────────────────────
  const handlePrintReport = () => {
    const title = `รายงานสรุปผลการขายรถยนต์_CRR240_${new Date().toISOString().slice(0, 10)}`
    const companyTitle =
      companyCode === "88"
        ? "บ.อีซูซุระยอง จก."
        : companyCode === "99"
        ? "บ.ระยองอีซูซุเซลส์ จก."
        : "ทุกบริษัท"
    const branchTitle =
      branchCode === "00"
        ? "00 — สำนักงานใหญ่"
        : branchCode === "01"
        ? "01 — สาขาปลวกแดง"
        : "ทุกสาขา"

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.25; font-size: 10px;">
        
        <!-- Header Block (HDR1 in CRR240PT) -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
          <div style="font-family: monospace; font-size: 10px;">
            <div><b>Car Sales - CRR240</b></div>
            <div>User I.d. - SYSTEM</div>
            <div>Work Station - WS01</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 15px; font-weight: bold; letter-spacing: 0.5px;">Rayong Isuzu Sales Co., Ltd.</div>
            <div style="font-size: 13px; font-weight: bold; margin-top: 2px;">
              Listing Daily Car Sales As Request By C/O No. (รายงานสรุปผลการขายรถยนต์ประจำวัน)
            </div>
            <div style="font-size: 11px; color: #334155; margin-top: 1px;">
              As Date: <b>${dateFrom || "01/01/26"}</b> - <b>${dateTo || "31/12/26"}</b>
            </div>
          </div>
          <div style="text-align: right; font-family: monospace; font-size: 10px;">
            <div>Proc.Date: ${new Date().toLocaleDateString("th-TH")}</div>
            <div>Time: ${new Date().toLocaleTimeString("th-TH")}</div>
            <div>Page: 1 / 1</div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8; padding: 4px 0; margin-bottom: 8px; font-size: 10.5px;">
          <div><b>Company:</b> ${companyCode} ${companyTitle}</div>
          <div><b>Branch:</b> ${branchCode} ${branchTitle}</div>
          <div><b>Department:</b> ${departmentCode}</div>
          <div><b>Sort By:</b> ${sortBy === "1" ? "Invoice No" : sortBy === "2" ? "Order No" : sortBy === "3" ? "Finance Code" : sortBy === "4" ? "Customer" : "Net Sales"}</div>
        </div>

        <!-- Table Columns matching CRR240PT (DTL11 + DTL12) -->
        <table style="width: 100%; border-collapse: collapse; font-size: 9.5px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-bottom: 1.5px solid #475569;">
              <th style="padding: 4px 4px; text-align: left; width: 60px;">Inv No.</th>
              <th style="padding: 4px 4px; text-align: center; width: 50px;">Inv Date</th>
              <th style="padding: 4px 4px; text-align: center; width: 55px;">C/O No.</th>
              <th style="padding: 4px 4px; text-align: left; width: 60px;">Cust Code</th>
              <th style="padding: 4px 4px; text-align: left; width: 140px;">Customer Name</th>
              <th style="padding: 4px 4px; text-align: left; width: 80px;">Model Name</th>
              <th style="padding: 4px 4px; text-align: left; width: 50px;">Color</th>
              <th style="padding: 4px 4px; text-align: left; width: 105px;">Chassis No.</th>
              <th style="padding: 4px 4px; text-align: left; width: 85px;">Finance Name</th>
              <th style="padding: 4px 4px; text-align: right; width: 75px;">Unit Price</th>
              <th style="padding: 4px 4px; text-align: right; width: 70px;">Down Pay</th>
              <th style="padding: 4px 4px; text-align: right; width: 70px;">Fin.Amt</th>
              <th style="padding: 4px 4px; text-align: right; width: 80px;">Net Sales (Bht)</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item, idx) => `
                <tr style="border-bottom: 1px solid #e2e8f0; ${idx % 2 === 1 ? "background-color: #f8fafc;" : ""}">
                  <td style="padding: 3px 4px; font-family: monospace; font-weight: bold; color: #1e3a8a;">${item.invoice_no}</td>
                  <td style="padding: 3px 4px; text-align: center; font-family: monospace;">${item.invoice_date_formatted || "-"}</td>
                  <td style="padding: 3px 4px; text-align: center; font-family: monospace; color: #6d28d9; font-weight: 600;">${item.order_no}</td>
                  <td style="padding: 3px 4px; font-family: monospace;">${item.customer_code}</td>
                  <td style="padding: 3px 4px; font-weight: 500;">${item.customer_name}</td>
                  <td style="padding: 3px 4px; font-family: monospace;">${item.model_name || item.model_code}</td>
                  <td style="padding: 3px 4px;">${item.color_name || item.color_code || "-"}</td>
                  <td style="padding: 3px 4px; font-family: monospace; font-size: 9px;">${item.chassis_no}</td>
                  <td style="padding: 3px 4px; font-size: 9px;">${item.finance_name || "ขายสด"}</td>
                  <td style="padding: 3px 4px; text-align: right; font-family: monospace;">${formatCurrency(item.unit_price)}</td>
                  <td style="padding: 3px 4px; text-align: right; font-family: monospace;">${formatCurrency(item.down_payment)}</td>
                  <td style="padding: 3px 4px; text-align: right; font-family: monospace;">${formatCurrency(item.finance_amount)}</td>
                  <td style="padding: 3px 4px; text-align: right; font-family: monospace; font-weight: bold; color: #047857;">${formatCurrency(item.net_amount)}</td>
                </tr>
              `
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr style="background-color: #f1f5f9; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-weight: bold;">
              <td colspan="5" style="padding: 6px 4px; text-align: left;">
                จำนวนรถยนต์รวมทั้งสิ้น: <b>${totalUnits} คัน</b>
              </td>
              <td colspan="4" style="padding: 6px 4px; text-align: right;">
                ยอดรวมสุทธิ (Grand Totals):
              </td>
              <td style="padding: 6px 4px; text-align: right; font-family: monospace;">
                ${formatCurrency(totalSalesAmount)}
              </td>
              <td style="padding: 6px 4px; text-align: right; font-family: monospace;">
                ${formatCurrency(totalDownPayment)}
              </td>
              <td style="padding: 6px 4px; text-align: right; font-family: monospace;">
                ${formatCurrency(totalNetAmount - totalDownPayment)}
              </td>
              <td style="padding: 6px 4px; text-align: right; font-family: monospace; font-size: 11px; color: #047857;">
                ${formatCurrency(totalNetAmount)}
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- 4-Block Signatures (Standard AS/400 Audit Report) -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center; margin-top: 36px; font-size: 10px;">
          <div>
            <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 500;">ผู้จัดทำ</p>
            <p style="margin: 2px 0 0 0; color: #64748b; font-size: 9.5px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 500;">ผู้ตรวจสอบ</p>
            <p style="margin: 2px 0 0 0; color: #64748b; font-size: 9.5px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 500;">สมุห์บัญชี</p>
            <p style="margin: 2px 0 0 0; color: #64748b; font-size: 9.5px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 500;">ผู้จัดการทั่วไป</p>
            <p style="margin: 2px 0 0 0; color: #64748b; font-size: 9.5px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 18px; text-align: left; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          *** End Of Report (CRR240PT) — Listing Daily Car Sales As Request By C/O No.
        </div>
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
            th, td { border: 1px solid #cbd5e1; padding: 4px 5px; }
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

  // ─── Export to Excel ───────────────────────────────────────────────────
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRR240C",
      reportTitle: "รายงานสรุปผลการขายรถยนต์ประจำวัน (Daily Car Sales Summary)",
      params: {
        "บริษัท": companyCode === "99" ? "99 — บ.ระยองอีซูซุเซลส์ จก." : companyCode === "88" ? "88 — บ.อีซูซุระยอง จก." : "ทั้งหมด",
        "สาขา": branchCode === "00" ? "00 — สำนักงานใหญ่" : branchCode === "01" ? "01 — สาขาปลวกแดง" : "ทั้งหมด",
        "แผนก": departmentCode !== "ALL" ? departmentCode : "ทั้งหมด",
        "ช่วงวันที่ขาย": dateFrom && dateTo ? `${dateFrom} ถึง ${dateTo}` : dateFrom ? `ตั้งแต่ ${dateFrom}` : "ทั้งหมด",
        "รุ่นรถ": modelFrom || modelTo ? `${modelFrom || "-"} ถึง ${modelTo || "-"}` : "ทั้งหมด",
        "เลขคัสซี": chassisFrom || chassisTo ? `${chassisFrom || "-"} ถึง ${chassisTo || "-"}` : "ทั้งหมด",
        "การจัดเรียง": sortBy === "1" ? "เลขที่ใบกำกับ" : sortBy === "2" ? "เลขที่ใบขอซื้อ" : sortBy === "3" ? "รหัสไฟแนนซ์" : sortBy === "4" ? "ลูกค้า" : "ยอดขายสุทธิ",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ใบกำกับ",
        "วันที่ใบกำกับ",
        "เลขที่ขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถยนต์",
        "ชื่อรุ่นรถ",
        "สีรถ",
        "เลขเครื่องยนต์",
        "เลขคัสซี",
        "พนักงานขาย",
        "ไฟแนนซ์",
        "ราคาขาย (บาท)",
        "เงินดาวน์ (บาท)",
        "ยอดจัดไฟแนนซ์ (บาท)",
        "ส่วนลด (บาท)",
        "ภาษี VAT (บาท)",
        "ยอดขายสุทธิ (บาท)",
        "สถานะ",
      ],
      rows: items.map((item, index) => [
        index + 1,
        item.invoice_no,
        item.invoice_date_formatted || "-",
        item.order_no,
        item.order_date_formatted || "-",
        item.customer_code,
        item.customer_name,
        item.model_code,
        item.model_name,
        item.color_name || item.color_code || "-",
        item.engine_no || "-",
        item.chassis_no || "-",
        item.salesman_name || item.salesman_code || "-",
        item.finance_name || "ขายสด",
        item.unit_price,
        item.down_payment,
        item.finance_amount,
        item.discount_amount,
        item.tax_amount,
        item.net_amount,
        item.status === "C" ? "ยกเลิก" : "ปกติ",
      ]),
      summary: {
        "จำนวนรถยนต์รวมทั้งสิ้น": `${totalUnits} คัน`,
        "ยอดเงินขายรวมทั้งสิ้น": `${formatCurrency(totalSalesAmount)} บาท`,
        "ยอดเงินดาวน์รวมทั้งสิ้น": `${formatCurrency(totalDownPayment)} บาท`,
        "ยอดเงินสุทธิรวมทั้งสิ้น": `${formatCurrency(totalNetAmount)} บาท`,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* ─── Header Banner ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <Badge className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
            CRR240C
          </Badge>
          <div>
            <h1 className="font-bold text-base text-slate-900 dark:text-slate-100 leading-tight">
              รายงานสรุปผลการขายและการส่งมอบรถยนต์ประจำวัน (Daily Vehicle Sales Summary & Delivery)
            </h1>
            <p className="text-[11px] text-slate-500 font-mono">
              ISZLIB / CARSRC / CRR240 — BIKOM5
            </p>
          </div>
          <Badge
            variant="secondary"
            className="text-[11px] font-mono bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 ml-2"
          >
            {totalUnits} คัน
          </Badge>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs px-2.5 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          onClick={fetchData}
          title="รีเฟรชข้อมูล (F10)"
        >
          <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", loading && "animate-spin")} />
          รีเฟรช (F10)
        </Button>
      </div>

      {/* ─── Filter Bar matching AS/400 CRR24001 DSPF ────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 shrink-0 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 items-end">
          {/* Company */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" />
              รหัสบริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
              <option value="88">88 — บ.อีซูซุระยอง จก.</option>
              <option value="ALL">ทั้งหมด (All Companies)</option>
            </select>
          </div>

          {/* Branch */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              รหัสสาขา
            </label>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="00">00 — สำนักงานใหญ่</option>
              <option value="01">01 — สาขาปลวกแดง</option>
              <option value="ALL">ทั้งหมด (All Branches)</option>
            </select>
          </div>

          {/* Department */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              รหัสแผนก
            </label>
            <select
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="ALL">ทั้งหมด (All Departments)</option>
              <option value="11">11 — ฝ่ายขายรถยนต์ 1</option>
              <option value="19">19 — ฝ่ายขายรถบรรทุกใหญ่</option>
              <option value="20">20 — ฝ่ายขายรถยนต์ 2</option>
              <option value="21">21 — ฝ่ายขายสาขา</option>
            </select>
          </div>

          {/* Sales Date From */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              วันที่ขาย จาก
            </label>
            <AS400DatePicker
              value={dateFrom}
              onChange={setDateFrom}
              className="h-8 text-xs"
            />
          </div>

          {/* Sales Date To */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ถึงวันที่
            </label>
            <AS400DatePicker
              value={dateTo}
              onChange={setDateTo}
              className="h-8 text-xs"
            />
          </div>

          {/* Sort By (SELECT) */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              การจัดเรียงข้อมูล
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="1">1 — เลขที่ใบกำกับ (Invoice No.)</option>
              <option value="2">2 — เลขที่ใบขอซื้อ (Order No.)</option>
              <option value="3">3 — รหัสไฟแนนซ์ (Finance Code)</option>
              <option value="4">4 — ชื่อลูกค้า (Customer Name)</option>
              <option value="5">5 — ยอดขายสุทธิ (Net Sales)</option>
            </select>
          </div>
        </div>

        {/* Second Row Filters: Model, Chassis, Order, Status, Search */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 mt-2.5 items-end">
          {/* Model From */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              รุ่นรถยนต์ จาก
            </label>
            <Input
              value={modelFrom}
              onChange={(e) => setModelFrom(e.target.value)}
              className="h-8 text-xs font-mono uppercase"
            />
          </div>

          {/* Model To */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ถึงรุ่นรถยนต์
            </label>
            <Input
              value={modelTo}
              onChange={(e) => setModelTo(e.target.value)}
              className="h-8 text-xs font-mono uppercase"
            />
          </div>

          {/* Chassis From */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              เลขคัสซี จาก
            </label>
            <Input
              value={chassisFrom}
              onChange={(e) => setChassisFrom(e.target.value)}
              className="h-8 text-xs font-mono uppercase"
            />
          </div>

          {/* Chassis To */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ถึงเลขคัสซี
            </label>
            <Input
              value={chassisTo}
              onChange={(e) => setChassisTo(e.target.value)}
              className="h-8 text-xs font-mono uppercase"
            />
          </div>

          {/* Report Language */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ภาษาในรายงาน
            </label>
            <select
              value={reportLang}
              onChange={(e) => setReportLang(e.target.value as any)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="1">1 — ภาษาไทย (Thai)</option>
              <option value="2">2 — English (อังกฤษ)</option>
              <option value="3">3 — Both (ทั้งสองภาษา)</option>
            </select>
          </div>

          {/* Search Box */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ค้นหาด่วน (ใบกำกับ/ใบสั่งซื้อ/ลูกค้า/คัสซี)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 text-xs pl-8"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ─── Main Content Table (Strictly 10 Rows Standard) ─────────────── */}
      <div className="flex-1 overflow-auto p-6">
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-100/80 text-[11.5px]">
                <TableHead className="w-20 font-bold text-slate-700 dark:text-slate-200">
                  เลขที่ใบกำกับ
                </TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700 dark:text-slate-200">
                  วันที่ขาย
                </TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700 dark:text-slate-200">
                  เลขที่ขอซื้อ
                </TableHead>
                <TableHead className="w-20 font-bold text-slate-700 dark:text-slate-200">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="min-w-[180px] font-bold text-slate-700 dark:text-slate-200">
                  ชื่อลูกค้า / ผู้สั่งซื้อ
                </TableHead>
                <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-200">
                  รุ่นรถยนต์
                </TableHead>
                <TableHead className="w-24 font-bold text-slate-700 dark:text-slate-200">
                  สีรถ
                </TableHead>
                <TableHead className="w-40 font-bold text-slate-700 dark:text-slate-200">
                  เลขตัวถัง (คัสซี)
                </TableHead>
                <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-200">
                  พนักงานขาย
                </TableHead>
                <TableHead className="w-36 font-bold text-slate-700 dark:text-slate-200">
                  ไฟแนนซ์
                </TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700 dark:text-slate-200">
                  ราคาขาย
                </TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700 dark:text-slate-200">
                  เงินดาวน์
                </TableHead>
                <TableHead className="w-28 text-right font-bold text-slate-700 dark:text-slate-200">
                  ยอดขายสุทธิ (บาท)
                </TableHead>
                <TableHead className="w-16 text-center font-bold text-slate-700 dark:text-slate-200">
                  สถานะ
                </TableHead>
                <TableHead className="w-14 text-center font-bold text-slate-700 dark:text-slate-200">
                  จัดการ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-48 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                      <span className="text-xs">กำลังโหลดข้อมูลสรุปการขายรถยนต์ (BIKOM5)...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={15} className="h-48 text-center text-slate-500 text-xs">
                    ไม่พบข้อมูลการขายตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, index) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + index
                  const isSelected = selectedRowIndex === globalIdx

                  return (
                    <TableRow
                      key={`${item.order_no}-${item.invoice_no}-${index}`}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenDetail(item)}
                      className={cn(
                        "cursor-pointer text-xs transition-colors hover:bg-blue-50/60 dark:hover:bg-blue-950/30",
                        isSelected && "bg-blue-100/70 dark:bg-blue-900/40"
                      )}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสารสรุปการขาย"
                    >
                      {/* Invoice No */}
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {item.invoice_no}
                      </TableCell>

                      {/* Invoice Date */}
                      <TableCell className="text-center font-mono text-[11.5px]">
                        {item.invoice_date_formatted || "-"}
                      </TableCell>

                      {/* Order No */}
                      <TableCell className="text-center font-mono font-bold text-purple-700 dark:text-purple-400">
                        {item.order_no}
                      </TableCell>

                      {/* Customer Code */}
                      <TableCell className="font-mono text-slate-600 dark:text-slate-300">
                        {item.customer_code}
                      </TableCell>

                      {/* Customer Name */}
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]" title={item.customer_name}>
                        {item.customer_name}
                      </TableCell>

                      {/* Model */}
                      <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                        <div className="truncate max-w-[120px]" title={item.model_name || item.model_code}>
                          {item.model_name || item.model_code}
                        </div>
                      </TableCell>

                      {/* Color */}
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="font-normal text-[11px] bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 truncate max-w-[100px]"
                          title={item.color_name || item.color_code || "-"}
                        >
                          {item.color_name || item.color_code || "-"}
                        </Badge>
                      </TableCell>

                      {/* Chassis No */}
                      <TableCell className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[160px]" title={item.chassis_no}>
                        {item.chassis_no}
                      </TableCell>

                      {/* Salesman */}
                      <TableCell className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[120px]" title={item.salesman_name || item.salesman_code.toString()}>
                        {item.salesman_name || item.salesman_code || "-"}
                      </TableCell>

                      {/* Finance */}
                      <TableCell className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[140px]" title={item.finance_name || "ขายสด"}>
                        {item.finance_name || (item.finance_code ? item.finance_code : "ขายสด")}
                      </TableCell>

                      {/* Unit Price */}
                      <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatCurrency(item.unit_price)}
                      </TableCell>

                      {/* Down Payment */}
                      <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatCurrency(item.down_payment)}
                      </TableCell>

                      {/* Net Amount */}
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.net_amount)}
                      </TableCell>

                      {/* Status */}
                      <TableCell className="text-center">
                        {item.status === "C" ? (
                          <Badge
                            variant="destructive"
                            className="text-[10px] px-1 py-0 bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400 border-red-200"
                          >
                            ยกเลิก
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-1 py-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200"
                          >
                            ปกติ
                          </Badge>
                        )}
                      </TableCell>

                      {/* Action */}
                      <TableCell className="text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-slate-500 hover:text-blue-600"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDetail(item)
                          }}
                          title="ดูรายละเอียดการขายและพิมพ์ใบส่งมอบ"
                        >
                          <Eye className="w-3.5 h-3.5" />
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

      {/* ─── Detail Modal (View & Print Delivery / Sales Summary) ───────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Car className="w-5 h-5 text-blue-600" />
                รายละเอียดการขายและส่งมอบรถยนต์ — ใบกำกับเลขที่ {selectedOrder?.invoice_no} (ใบสั่งซื้อ {selectedOrder?.order_no})
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                ISZLIB / CARSRC / CRR240 — BIKOM5
              </p>
            </div>
            {selectedOrder && (
              <Button
                size="sm"
                onClick={() => handlePrintVoucher(selectedOrder)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 mr-4 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบส่งมอบ (CRM240P)
              </Button>
            )}
          </DialogHeader>

          {selectedOrder && (
            <div className="py-2 space-y-4 max-h-[72vh] overflow-y-auto pr-1 text-xs">
              {/* Header Box */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบกำกับภาษี:</span>
                  <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-400">
                    {selectedOrder.invoice_no}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ออกใบกำกับ:</span>
                  <span className="font-mono font-medium">
                    {selectedOrder.invoice_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบขอซื้อ (C/O No.):</span>
                  <span className="font-mono font-bold text-purple-700 dark:text-purple-400">
                    {selectedOrder.order_no}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ใบขอซื้อ:</span>
                  <span className="font-mono font-medium">
                    {selectedOrder.order_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">บริษัท:</span>
                  <span className="font-medium">
                    {selectedOrder.company_code === "88" ? "88 — บ.อีซูซุระยอง จก." : "99 — บ.ระยองอีซูซุเซลส์ จก."}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">สาขา:</span>
                  <span className="font-medium">
                    {selectedOrder.branch_code === "01" ? "01 — สาขาปลวกแดง" : "00 — สำนักงานใหญ่"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">แผนก:</span>
                  <span className="font-mono">
                    {selectedOrder.department_code || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">ผู้บันทึก:</span>
                  <span className="font-mono">
                    {selectedOrder.user_code || "SYSTEM"}
                  </span>
                </div>
              </div>

              {/* Customer Information */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  ข้อมูลลูกค้า / ผู้สั่งซื้อ
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">รหัสลูกค้า:</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                      {selectedOrder.customer_code}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ชื่อลูกค้า:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedOrder.customer_name}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ที่อยู่:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedOrder.customer_address1 || selectedOrder.customer_address2 || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เบอร์โทรศัพท์:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {selectedOrder.customer_phone || "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Vehicle Specifications */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-purple-600" />
                  ข้อมูลตัวรถยนต์
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">รุ่นรถยนต์:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {selectedOrder.model_name || selectedOrder.model_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">สีรถยนต์:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedOrder.color_name || selectedOrder.color_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">พนักงานขาย:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedOrder.salesman_name || selectedOrder.salesman_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เลขเครื่องยนต์:</span>
                    <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                      {selectedOrder.engine_no || "-"}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">เลขตัวถัง (คัสซี):</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedOrder.chassis_no || "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Financial & Finance Details */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                  เงื่อนไขการเงินและสัญญาเช่าซื้อ
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">ไฟแนนซ์:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedOrder.finance_name || "ขายสด"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ราคาขายตัวรถ:</span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(selectedOrder.unit_price)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เงินดาวน์:</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {formatCurrency(selectedOrder.down_payment)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ยอดจัดไฟแนนซ์:</span>
                    <span className="font-mono font-semibold text-purple-700 dark:text-purple-400">
                      {formatCurrency(selectedOrder.finance_amount)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">จำนวนงวด:</span>
                    <span className="font-mono">
                      {selectedOrder.terms_months > 0 ? `${selectedOrder.terms_months} งวด` : "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ดอกเบี้ย:</span>
                    <span className="font-mono">
                      {selectedOrder.interest_rate > 0 ? `${selectedOrder.interest_rate.toFixed(2)} %` : "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ค่างวดต่อเดือน:</span>
                    <span className="font-mono">
                      {selectedOrder.monthly_payment > 0 ? `${formatCurrency(selectedOrder.monthly_payment)} บาท` : "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ส่วนลด/ซัพดาวน์:</span>
                    <span className="font-mono text-red-600">
                      {selectedOrder.discount_amount > 0 ? `-${formatCurrency(selectedOrder.discount_amount)} บาท` : "-"}
                    </span>
                  </div>
                </div>

                {/* Amount Highlight */}
                <div className="mt-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-emerald-800 dark:text-emerald-300 font-medium text-xs block">
                      ยอดขายสุทธิทั้งสิ้น (Net Sales Amount):
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                      ({thaiBahtText(selectedOrder.net_amount)})
                    </span>
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedOrder.net_amount)} บาท
                  </div>
                </div>
              </div>

              {/* Accessories / Line Items */}
              {selectedOrder.accessories && selectedOrder.accessories.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-pink-600" />
                    รายการอุปกรณ์ตกแต่ง & ของแถม ({selectedOrder.accessories.length} รายการ)
                  </h4>
                  <div className="rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                          <TableHead className="w-12 text-center">ลำดับ</TableHead>
                          <TableHead>รหัสอุปกรณ์</TableHead>
                          <TableHead>ชื่ออุปกรณ์</TableHead>
                          <TableHead className="w-16 text-center">จำนวน</TableHead>
                          <TableHead className="w-24 text-right">ราคาต่อหน่วย</TableHead>
                          <TableHead className="w-24 text-right">ยอดรวม (บาท)</TableHead>
                          <TableHead className="w-20 text-center">สถานะ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedOrder.accessories.map((acc, idx) => (
                          <TableRow key={acc.line_seq} className="text-xs">
                            <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-medium">{acc.accessory_code}</TableCell>
                            <TableCell>{acc.accessory_name}</TableCell>
                            <TableCell className="text-center font-mono">{acc.quantity}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(acc.unit_price)}</TableCell>
                            <TableCell className="text-right font-mono font-semibold">{formatCurrency(acc.net_amount)}</TableCell>
                            <TableCell className="text-center">
                              {acc.is_free_bool ? (
                                <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-700 border-emerald-200">
                                  แถมฟรี
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px] text-slate-600">
                                  คิดเงิน
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between">
            {selectedOrder && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePrintVoucher(selectedOrder)}
                className="text-xs text-blue-700 border-blue-300 hover:bg-blue-50"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบส่งมอบ (CRM240P)
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDetailModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Sticky Bottom Summary Footer (Image 1 Gold Standard) ────────── */}
      <div className="sticky bottom-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-6 py-2.5 flex items-center justify-between shadow-lg shrink-0">
        {/* Left: Summary totals */}
        <div className="flex items-center gap-4 text-xs">
          <div className="text-slate-600 dark:text-slate-400">
            จำนวนขายรวม:{" "}
            <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
              {totalUnits.toLocaleString()}
            </span>{" "}
            คัน
          </div>
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <div className="text-slate-600 dark:text-slate-400">
            ยอดขายรวม:{" "}
            <span className="font-bold font-mono text-slate-800 dark:text-slate-200 text-sm">
              {formatCurrency(totalSalesAmount)}
            </span>{" "}
            บาท
          </div>
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <div className="text-slate-600 dark:text-slate-400">
            ยอดขายสุทธิรวม:{" "}
            <span className="font-bold font-mono text-emerald-700 dark:text-emerald-400 text-sm">
              {formatCurrency(totalNetAmount)}
            </span>{" "}
            บาท
          </div>
        </div>

        {/* Center: Pagination Controls (Strictly 10 Rows Standard) */}
        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-500 font-mono">
            แสดงแถว{" "}
            <b className="text-slate-700 dark:text-slate-200">
              {totalRecords === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}
            </b>{" "}
            -{" "}
            <b className="text-slate-700 dark:text-slate-200">
              {Math.min(page * PAGE_SIZE, totalRecords)}
            </b>{" "}
            จาก <b className="text-slate-700 dark:text-slate-200">{totalRecords}</b>
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
              ก่อนหน้า
            </Button>
            <span className="px-2 text-xs font-mono font-medium">
              หน้า {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              ถัดไป
              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
            </Button>
          </div>
        </div>

        {/* Right: Action Buttons (NO redundant text below buttons) */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handlePrintReport}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-3 shadow-xs"
            title="พิมพ์รายงานสรุปผลการขายรถยนต์ (F8)"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            พิมพ์รายงาน (F8)
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportExcel}
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs h-8 px-3"
            title="ส่งออกรายงานเป็นไฟล์ Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
            ส่งออก Excel
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.push("/car-sales")}
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs h-8 px-3"
            title="กลับไปเมนูระบบขายรถยนต์ (F3)"
          >
            <LogOut className="w-3.5 h-3.5 mr-1.5 text-red-500" />
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
