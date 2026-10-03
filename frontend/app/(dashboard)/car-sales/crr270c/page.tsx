"use client"

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  CarDailyCommissionItem,
  CarDailyCommissionDetailResponse,
  getCarDailyCommissions,
  getCarDailyCommissionDetail,
} from "@/lib/api"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  FileText,
  Search,
  RotateCcw,
  Printer,
  Download,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  Building2,
  Calendar,
  Layers,
  Award,
  DollarSign,
  UserCheck,
  Car,
  FileCheck2,
  SlidersHorizontal,
  ChevronDown,
  Percent,
} from "lucide-react"

const PAGE_SIZE = 10

// Helper to convert number to Thai Baht text
function bahtText(num: number): string {
  if (isNaN(num) || num === 0) return "ศูนย์บาทถ้วน"
  const numbers = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const units = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const [intStr, decStr] = Math.abs(num).toFixed(2).split(".")
  let text = ""

  const convertGroup = (digits: string) => {
    let res = ""
    const len = digits.length
    for (let i = 0; i < len; i++) {
      const d = parseInt(digits[i])
      const pos = len - i - 1
      if (d !== 0) {
        if (pos === 1 && d === 1) res += "สิบ"
        else if (pos === 1 && d === 2) res += "ยี่สิบ"
        else if (pos === 0 && d === 1 && len > 1 && digits[len - 2] !== "0") res += "เอ็ด"
        else res += numbers[d] + units[pos]
      }
    }
    return res
  }

  const intPart = parseInt(intStr)
  if (intPart >= 1000000) {
    const milPart = Math.floor(intPart / 1000000)
    const remPart = intPart % 1000000
    text += convertGroup(milPart.toString()) + "ล้าน"
    if (remPart > 0) text += convertGroup(remPart.toString().padStart(6, "0"))
  } else {
    text += convertGroup(intStr)
  }
  text += "บาท"

  const decPart = parseInt(decStr)
  if (decPart === 0) {
    text += "ถ้วน"
  } else {
    text += convertGroup(decStr) + "สตางค์"
  }
  return text
}

export default function CRR270CPage() {
  const router = useRouter()

  // Criteria Filters (AS/400 CRR27001)
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("")
  const [departmentCode, setDepartmentCode] = useState<string>("")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [salesmanFrom, setSalesmanFrom] = useState<string>("")
  const [salesmanTo, setSalesmanTo] = useState<string>("")
  const [sortBy, setSortBy] = useState<"salesman" | "approval_no">("salesman")
  const [viewMode, setViewMode] = useState<"detailed" | "compact">("detailed")
  const [reportLang, setReportLang] = useState<"1" | "2" | "3">("1")
  const [searchTerm, setSearchTerm] = useState<string>("")

  // Data & State
  const [items, setItems] = useState<CarDailyCommissionItem[]>([])
  const [total, setTotal] = useState<number>(0)
  const [page, setPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [summary, setSummary] = useState<any>({
    total_cars: 0,
    total_sales_amount: 0,
    total_down_payment: 0,
    grand_total_commission: 0,
    total_out_amount: 0,
    total_sale_amount: 0,
    total_line_amount: 0,
    total_campaign_amount: 0,
    total_dump_amount: 0,
    total_finance_amount: 0,
    total_tis_amount: 0,
    total_special_amount: 0,
    total_ssi_amount: 0,
    total_team_amount: 0,
  })
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  // Detail Modal (CRM270P Voucher)
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [voucherDetail, setVoucherDetail] = useState<CarDailyCommissionDetailResponse | null>(null)
  const [voucherLoading, setVoucherLoading] = useState<boolean>(false)

  // Print iframe ref
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // Fetch Listing
  const loadCommissions = useCallback(async (targetPage = 1) => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCarDailyCommissions({
        company_code: companyCode,
        branch_code: branchCode || undefined,
        department_code: departmentCode || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        salesman_from: salesmanFrom ? parseInt(salesmanFrom) : undefined,
        salesman_to: salesmanTo ? parseInt(salesmanTo) : undefined,
        sort_by: sortBy,
        search: searchTerm || undefined,
        page: targetPage,
        limit: PAGE_SIZE,
      })
      setItems(res.items || [])
      setTotal(res.total || 0)
      setPage(res.page || 1)
      setTotalPages(res.total_pages || 1)
      setSummary(res.summary || {})
    } catch (err: any) {
      console.error("Error fetching commissions:", err)
      setError(err?.message || "ไม่สามารถดึงข้อมูลรายงานค่าคอมมิชชั่นได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, departmentCode, dateFrom, dateTo, salesmanFrom, salesmanTo, sortBy, searchTerm])

  useEffect(() => {
    loadCommissions(1)
  }, [loadCommissions])

  // Open Detail Voucher Modal
  const handleOpenVoucher = async (orderNo: number) => {
    setSelectedOrderNo(orderNo)
    setVoucherLoading(true)
    try {
      const res = await getCarDailyCommissionDetail(orderNo, companyCode, branchCode || undefined)
      setVoucherDetail(res)
    } catch (err: any) {
      console.error("Error fetching commission voucher:", err)
      alert("ไม่สามารถดึงรายละเอียดใบขอเบิกค่าคอมมิชชั่นได้: " + (err?.message || "Unknown error"))
    } finally {
      setVoucherLoading(false)
    }
  }

  const handleCloseVoucher = () => {
    setSelectedOrderNo(null)
    setVoucherDetail(null)
  }

  // Handle Reset Filters
  const handleResetFilters = () => {
    setCompanyCode("99")
    setBranchCode("")
    setDepartmentCode("")
    setDateFrom("")
    setDateTo("")
    setSalesmanFrom("")
    setSalesmanTo("")
    setSortBy("salesman")
    setViewMode("detailed")
    setReportLang("1")
    setSearchTerm("")
  }

  // Print 1: Full Audit Report (CRR270PT - Landscape)
  const handlePrintAuditReport = () => {
    if (!printIframeRef.current) return
    const iframe = printIframeRef.current
    const doc = iframe.contentDocument || iframe.contentWindow?.document
    if (!doc) return

    const now = new Date()
    const procDateStr = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear() + 543).slice(-2)}`
    const procTimeStr = now.toLocaleTimeString("th-TH")

    const reportTitle = reportLang === "2"
      ? "Listing Daily Commission Sales As Request By Salesman"
      : "รายงานขอเบิกค่าคอมมิชชั่นประจำวันจำแนกตามพนักงานขาย"

    const rowsHtml = items.map((r, idx) => `
      <tr style="border-bottom: 1px dashed #cbd5e1; font-size: 9pt;">
        <td style="padding: 4px 6px; text-align: center;">${(page - 1) * PAGE_SIZE + idx + 1}</td>
        <td style="padding: 4px 6px; font-weight: bold; color: #1e40af;">${r.salesman_code} - ${r.salesman_name}</td>
        <td style="padding: 4px 6px; text-align: center; font-weight: bold;">${r.approval_no || r.order_no}</td>
        <td style="padding: 4px 6px; text-align: center;">${r.approval_date || r.order_date}</td>
        <td style="padding: 4px 6px;">${r.customer_name}</td>
        <td style="padding: 4px 6px;">${r.product_name}<br><span style="font-size: 8pt; color: #64748b;">${r.chassis_no}</span></td>
        <td style="padding: 4px 6px; text-align: right;">${r.out_amount ? r.out_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}</td>
        <td style="padding: 4px 6px; text-align: right; font-weight: bold; color: #047857;">${r.sale_amount ? r.sale_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}</td>
        <td style="padding: 4px 6px; text-align: right;">${r.campaign_amount ? r.campaign_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}</td>
        <td style="padding: 4px 6px; text-align: right;">${r.dump_amount ? r.dump_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}</td>
        <td style="padding: 4px 6px; text-align: right;">${r.finance_amount ? r.finance_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}</td>
        <td style="padding: 4px 6px; text-align: right;">${r.tis_amount ? r.tis_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}</td>
        <td style="padding: 4px 6px; text-align: right; font-weight: bold; color: #0f172a; background-color: #f8fafc;">${r.total_commission.toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
      </tr>
    `).join("")

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>CRR270PT: ${reportTitle}</title>
          <style>
            @page { size: A4 landscape; margin: 8mm 8mm; }
            body { font-family: 'Sarabun', 'TH Sarabun New', sans-serif; margin: 0; color: #0f172a; font-size: 9pt; }
            .header-tbl { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
            .data-tbl { width: 100%; border-collapse: collapse; margin-top: 4px; }
            .data-tbl th { background-color: #f1f5f9; border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; padding: 6px 4px; font-size: 8.5pt; text-align: center; }
            .data-tbl td { vertical-align: top; }
            .summary-tbl { width: 100%; border-collapse: collapse; margin-top: 8px; border-top: 1.5px solid #0f172a; border-bottom: 2px solid #0f172a; }
            .summary-tbl td { padding: 6px 8px; font-weight: bold; font-size: 9pt; }
          </style>
        </head>
        <body>
          <table class="header-tbl">
            <tr>
              <td style="width: 25%; font-weight: bold;">Car Sales - CRR270</td>
              <td style="width: 50%; text-align: center; font-size: 14pt; font-weight: bold;">บ.ระยองอีซูซุเซลส์ จก. (Rayong Isuzu Sales Co., Ltd.)</td>
              <td style="width: 25%; text-align: right;">หน้า 1 / 1</td>
            </tr>
            <tr>
              <td>พนักงานผู้พิมพ์: SYSTEM</td>
              <td style="text-align: center; font-size: 11pt; font-weight: bold;">${reportTitle}</td>
              <td style="text-align: right;">วันที่พิมพ์: ${procDateStr} ${procTimeStr}</td>
            </tr>
            <tr>
              <td>สาขา: ${branchCode || "00"} สำนักงานใหญ่</td>
              <td style="text-align: center;">ช่วงวันที่: ${dateFrom || "-"} ถึง ${dateTo || "-"} | เรียงตาม: ${sortBy === "salesman" ? "รหัสพนักงานขาย" : "เลขที่อนุมัติขาย"}</td>
              <td style="text-align: right;">ฝ่ายงาน: ${departmentCode || "ทั้งหมด"}</td>
            </tr>
          </table>

          <table class="data-tbl">
            <thead>
              <tr>
                <th style="width: 3%;">ลำดับ</th>
                <th style="width: 14%; text-align: left;">พนักงานขาย</th>
                <th style="width: 7%;">เลขที่อนุมัติ</th>
                <th style="width: 7%;">วันที่</th>
                <th style="width: 15%; text-align: left;">ลูกค้า</th>
                <th style="width: 14%; text-align: left;">รุ่นรถยนต์ / เลขคัสซี</th>
                <th style="width: 6%; text-align: right;">เบี้ยเลี้ยง</th>
                <th style="width: 7%; text-align: right;">คอมฯ ขาย</th>
                <th style="width: 6%; text-align: right;">แคมเปญ</th>
                <th style="width: 6%; text-align: right;">ดัมพ์</th>
                <th style="width: 6%; text-align: right;">ไฟแนนซ์</th>
                <th style="width: 5%; text-align: right;">TIS</th>
                <th style="width: 8%; text-align: right; background-color: #f1f5f9;">รวมคอมมิชชั่น</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <table class="summary-tbl">
            <tr>
              <td style="width: 40%; text-align: left;">
                รวมรถยนต์ที่ขอเบิกทั้งสิ้น: ${summary.total_cars || 0} คัน
                &nbsp;&nbsp;|&nbsp;&nbsp; ยอดขายรวม: ${(summary.total_sales_amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท
              </td>
              <td style="width: 60%; text-align: right;">
                เบี้ยเลี้ยง: ${(summary.total_out_amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} &nbsp;|&nbsp;
                คอมขาย: ${(summary.total_sale_amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} &nbsp;|&nbsp;
                แคมเปญ: ${(summary.total_campaign_amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} &nbsp;|&nbsp;
                ดัมพ์: ${(summary.total_dump_amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} &nbsp;|&nbsp;
                <span style="font-size: 11pt; color: #047857;">ยอดรวมคอมมิชชั่นสุทธิ: ${(summary.grand_total_commission || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</span>
              </td>
            </tr>
          </table>

          <div style="margin-top: 30px; display: flex; justify-content: space-between; text-align: center; font-size: 9pt;">
            <div style="width: 22%;">
              <div style="border-bottom: 1px dotted #64748b; height: 35px;"></div>
              <div style="margin-top: 4px;">ผู้จัดทำรายงาน</div>
            </div>
            <div style="width: 22%;">
              <div style="border-bottom: 1px dotted #64748b; height: 35px;"></div>
              <div style="margin-top: 4px;">ผู้ตรวจสอบ (ฝ่ายขาย)</div>
            </div>
            <div style="width: 22%;">
              <div style="border-bottom: 1px dotted #64748b; height: 35px;"></div>
              <div style="margin-top: 4px;">ผู้จัดการทั่วไป (อนุมัติ)</div>
            </div>
            <div style="width: 22%;">
              <div style="border-bottom: 1px dotted #64748b; height: 35px;"></div>
              <div style="margin-top: 4px;">แผนกการเงิน/บัญชี</div>
            </div>
          </div>
        </body>
      </html>
    `
    doc.open()
    doc.write(htmlContent)
    doc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 400)
  }

  // Print 2: Single Vehicle Commission Claim Voucher (CRM270P - Portrait)
  const handlePrintClaimVoucher = (detail: CarDailyCommissionDetailResponse) => {
    if (!printIframeRef.current) return
    const iframe = printIframeRef.current
    const doc = iframe.contentDocument || iframe.contentWindow?.document
    if (!doc) return

    const ord = detail.order
    const cats = detail.category_totals

    const itemsRowsHtml = detail.commission_items.map((it, i) => `
      <tr style="border-bottom: 1px solid #e2e8f0; font-size: 10pt;">
        <td style="padding: 6px 8px; text-align: center;">${i + 1}</td>
        <td style="padding: 6px 8px; font-weight: bold; color: #1e293b;">${it.description}</td>
        <td style="padding: 6px 8px; text-align: center; color: #64748b; font-family: monospace;">${it.code}</td>
        <td style="padding: 6px 8px; color: #475569;">${it.note1 || "-"}</td>
        <td style="padding: 6px 8px; text-align: right; font-weight: bold; color: #047857; font-family: monospace;">
          ${it.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
        </td>
      </tr>
    `).join("")

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>CRM270P: ใบขอเบิกค่าคอมมิชชั่น เลขที่ ${ord.approval_no || ord.order_no}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm 15mm; }
            body { font-family: 'Sarabun', 'TH Sarabun New', sans-serif; color: #0f172a; margin: 0; font-size: 10pt; line-height: 1.4; }
            .box { border: 1.5px solid #0f172a; border-radius: 6px; padding: 12px; margin-bottom: 12px; }
            .grid-2 { display: flex; justify-content: space-between; }
            .tbl { width: 100%; border-collapse: collapse; margin-top: 8px; }
            .tbl th { background-color: #f1f5f9; border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; padding: 8px; text-align: center; }
            .tbl td { padding: 6px 8px; }
            .sig-block { margin-top: 36px; display: flex; justify-content: space-between; text-align: center; }
            .sig-item { width: 22%; font-size: 9.5pt; }
            .sig-line { border-bottom: 1px dotted #475569; height: 45px; margin-bottom: 6px; }
          </style>
        </head>
        <body>
          <div style="text-align: center; margin-bottom: 12px;">
            <div style="font-size: 16pt; font-weight: bold; color: #0f172a;">${ord.company_name}</div>
            <div style="font-size: 10pt; color: #475569;">สาขา: ${ord.branch_name} (${ord.branch_code}) | ฝ่าย: ${ord.department_name} (${ord.department_code})</div>
            <div style="font-size: 13pt; font-weight: bold; margin-top: 6px; text-decoration: underline;">ใบขอเบิกเงินค่าคอมมิชชั่นการขายรถยนต์ (COMMISSION CLAIM VOUCHER)</div>
            <div style="font-size: 9pt; color: #64748b;">ต้นฉบับ AS/400 CRM270P — BIKOM5 & BIKOT5</div>
          </div>

          <div class="box">
            <div class="grid-2">
              <div style="width: 50%;">
                <div><strong>เลขที่อนุมัติขาย (Approved No.):</strong> <span style="font-size: 12pt; color: #1e40af; font-weight: bold;">${ord.approval_no || "-"}</span></div>
                <div><strong>เลขที่ใบสั่งซื้อ (Order No.):</strong> ${ord.order_no}</div>
                <div><strong>วันที่อนุมัติ (Approval Date):</strong> ${ord.approval_date || "-"}</div>
                <div><strong>วันที่สั่งซื้อ (Order Date):</strong> ${ord.order_date || "-"}</div>
              </div>
              <div style="width: 50%; text-align: right;">
                <div><strong>พนักงานขาย:</strong> <span style="font-size: 11pt; font-weight: bold; color: #047857;">${ord.salesman_code} - ${ord.salesman_name}</span></div>
                <div><strong>ลูกค้า:</strong> ${ord.customer_name} (${ord.customer_code})</div>
                <div><strong>ราคารถสุทธิ:</strong> ${ord.net_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</div>
                <div><strong>เงินดาวน์:</strong> ${ord.down_payment.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท</div>
              </div>
            </div>
            <div style="border-top: 1px dashed #cbd5e1; margin-top: 8px; padding-top: 8px;" class="grid-2">
              <div><strong>รุ่นรถยนต์:</strong> ${ord.product_name} (${ord.product_code})</div>
              <div><strong>เลขเครื่องยนต์:</strong> ${ord.engine_no || "-"}</div>
              <div><strong>เลขคัสซี (Chassis):</strong> <span style="font-family: monospace; font-weight: bold;">${ord.chassis_no}</span></div>
            </div>
          </div>

          <table class="tbl">
            <thead>
              <tr>
                <th style="width: 8%;">ลำดับ</th>
                <th style="width: 35%; text-align: left;">ประเภทค่าคอมมิชชั่น</th>
                <th style="width: 15%;">รหัสระบบ</th>
                <th style="width: 24%; text-align: left;">หมายเหตุ / บันทึก</th>
                <th style="width: 18%; text-align: right;">จำนวนเงิน (บาท)</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRowsHtml}
            </tbody>
            <tfoot>
              <tr style="border-top: 1.5px solid #0f172a; border-bottom: 2px solid #0f172a; font-weight: bold; background-color: #f8fafc;">
                <td colspan="4" style="text-align: right; padding: 10px 8px;">
                  รวมจำนวนเงินค่าคอมมิชชั่นทั้งสิ้น (${bahtText(detail.total_commission)}):
                </td>
                <td style="text-align: right; padding: 10px 8px; font-size: 13pt; color: #047857; font-family: monospace;">
                  ${detail.total_commission.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tfoot>
          </table>

          <div style="margin-top: 12px; font-size: 9pt; color: #475569; background: #f8fafc; padding: 8px 12px; border-radius: 4px; border-left: 3px solid #3b82f6;">
            <strong>สรุปยอดแยกตามประเภท:</strong> เบี้ยเลี้ยง: ${cats.out_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} | คอมฯ ขาย: ${cats.sale_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} | แคมเปญ: ${cats.campaign_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} | ดัมพ์: ${cats.dump_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} | ไฟแนนซ์: ${cats.finance_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} | TIS: ${cats.tis_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
          </div>

          <div class="sig-block">
            <div class="sig-item">
              <div class="sig-line"></div>
              <div><strong>ผู้ขอเบิก</strong></div>
              <div style="font-size: 8.5pt; color: #64748b;">(พนักงานขาย)</div>
              <div style="font-size: 8.5pt; margin-top: 2px;">วันที่ ...../...../.....</div>
            </div>
            <div class="sig-item">
              <div class="sig-line"></div>
              <div><strong>ผู้ตรวจสอบ</strong></div>
              <div style="font-size: 8.5pt; color: #64748b;">(ผู้จัดการฝ่ายขาย)</div>
              <div style="font-size: 8.5pt; margin-top: 2px;">วันที่ ...../...../.....</div>
            </div>
            <div class="sig-item">
              <div class="sig-line"></div>
              <div><strong>ผู้อนุมัติจ่าย</strong></div>
              <div style="font-size: 8.5pt; color: #64748b;">(ผู้จัดการทั่วไป)</div>
              <div style="font-size: 8.5pt; margin-top: 2px;">วันที่ ...../...../.....</div>
            </div>
            <div class="sig-item">
              <div class="sig-line"></div>
              <div><strong>ผู้จ่ายเงิน / บันทึกบัญชี</strong></div>
              <div style="font-size: 8.5pt; color: #64748b;">(แผนกการเงิน/บัญชี)</div>
              <div style="font-size: 8.5pt; margin-top: 2px;">วันที่ ...../...../.....</div>
            </div>
          </div>
        </body>
      </html>
    `
    doc.open()
    doc.write(htmlContent)
    doc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 400)
  }

  // Excel Export
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRR270C",
      reportTitle: "รายงานขอเบิกค่าคอมมิชชั่นประจำวันจำแนกตามพนักงานขาย (CRR270)",
      params: {
        companyCode: `${companyCode} บ.ระยองอีซูซุเซลส์ จก.`,
        branchCode: branchCode ? `${branchCode} สำนักงานใหญ่` : "ทั้งหมด",
        dateRange: `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
        salesmanRange: `${salesmanFrom || "000001"} ถึง ${salesmanTo || "999999"}`,
        sortBy: sortBy === "salesman" ? "รหัสพนักงานขาย" : "เลขที่อนุมัติขาย",
      },
      headers: [
        "ลำดับ",
        "รหัสพนักงาน",
        "ชื่อพนักงานขาย",
        "เลขที่อนุมัติ",
        "วันที่อนุมัติ",
        "เลขที่ใบสั่งซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถยนต์",
        "เลขเครื่องยนต์",
        "เลขคัสซี",
        "ราคารถสุทธิ",
        "เงินดาวน์",
        "เบี้ยเลี้ยง",
        "คอมฯ ขาย",
        "ค่าไลน์",
        "แคมเปญ",
        "ดัมพ์",
        "ไฟแนนซ์",
        "TIS",
        "พิเศษ",
        "SSI",
        "ทีม",
        "รวมคอมมิชชั่นทั้งสิ้น",
      ],
      rows: items.map((r, i) => [
        (page - 1) * PAGE_SIZE + i + 1,
        r.salesman_code,
        r.salesman_name,
        r.approval_no || "-",
        r.approval_date || "-",
        r.order_no,
        r.customer_code,
        r.customer_name,
        r.product_name,
        r.engine_no,
        r.chassis_no,
        r.net_amount,
        r.down_payment,
        r.out_amount,
        r.sale_amount,
        r.line_amount,
        r.campaign_amount,
        r.dump_amount,
        r.finance_amount,
        r.tis_amount,
        r.special_amount,
        r.ssi_amount,
        r.team_amount,
        r.total_commission,
      ]),
      summary: {
        "จำนวนรถยนต์ทั้งหมด (คัน)": summary.total_cars || 0,
        "ยอดขายรวม (บาท)": summary.total_sales_amount || 0,
        "รวมค่าคอมมิชชั่นทั้งสิ้น (บาท)": summary.grand_total_commission || 0,
      },
    })
  }

  return (
    <div className="-m-3 sm:-m-4 flex-1 min-h-0 flex flex-col h-[calc(100vh-52px)] max-h-[calc(100vh-52px)] bg-slate-50 dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 overflow-hidden">
      {/* Hidden Print Iframe */}
      <iframe ref={printIframeRef} className="hidden" title="Print Frame" />

      {/* Top Ultra-Compact Breadcrumb & Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-md">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 leading-none mb-0.5">
                <span>ระบบขายรถยนต์</span>
                <span>/</span>
                <span className="text-blue-600 dark:text-blue-400 font-bold">CRR270C</span>
                <span>/</span>
                <span className="inline-flex items-center px-1 py-0 rounded text-[9px] font-medium bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  AS/400: CRR270 / BIKOM5 + BIKOT5
                </span>
              </div>
              <h1 className="text-sm md:text-base font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 leading-tight">
                รายงานขอเบิกค่าคอมมิชชั่นประจำวันจำแนกตามพนักงานขาย
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 hidden lg:inline">
                  (Listing Daily Sales Commission Claim By Salesman)
                </span>
              </h1>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 pt-2 flex-1 min-h-0 flex flex-col gap-2 overflow-auto">
        {/* Ultra-Compact Micro KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          <div className="bg-white dark:bg-slate-900 rounded-md border border-slate-200/90 dark:border-slate-800 px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">รถยนต์ที่ขอเบิก</div>
              <div className="text-xs md:text-sm font-bold font-mono text-slate-900 dark:text-white leading-tight">
                {(summary.total_cars || 0).toLocaleString()}{" "}
                <span className="text-[9px] font-normal text-slate-500">คัน</span>
              </div>
            </div>
            <Car className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-md border border-slate-200/90 dark:border-slate-800 px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">ยอดขายรถยนต์รวม</div>
              <div className="text-xs md:text-sm font-bold font-mono text-slate-800 dark:text-slate-200 leading-tight">
                {(summary.total_sales_amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
            </div>
            <DollarSign className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-md border border-slate-200/90 dark:border-slate-800 px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">คอมฯ ขาย + แคมเปญ</div>
              <div className="text-xs md:text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 leading-tight">
                {((summary.total_sale_amount || 0) + (summary.total_campaign_amount || 0)).toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
            </div>
            <Award className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-md border border-slate-200/90 dark:border-slate-800 px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">เบี้ยเลี้ยง + ดัมพ์</div>
              <div className="text-xs md:text-sm font-bold font-mono text-amber-600 dark:text-amber-400 leading-tight">
                {((summary.total_out_amount || 0) + (summary.total_dump_amount || 0)).toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
            </div>
            <Percent className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>

          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 rounded-md border border-emerald-200/80 dark:border-emerald-900/50 px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] font-medium text-emerald-800 dark:text-emerald-400 leading-none mb-0.5">รวมคอมมิชชั่นทั้งสิ้น</div>
              <div className="text-xs md:text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 leading-tight">
                {(summary.grand_total_commission || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </div>
            </div>
            <DollarSign className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>
        </div>

        {/* Ultra-Compact Filter Card (AS/400 CRR27001 Form) */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm p-2.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 text-xs">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>เงื่อนไขการค้นหาและพิมพ์รายงาน (CRR27001)</span>
            </div>
            <button
              onClick={handleResetFilters}
              className="text-[10px] text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างเงื่อนไข</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
            {/* Row 1: Company, Branch, Department, Search */}
            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                บริษัท
              </label>
              <input
                type="text"
                disabled
                value="99 — บ.ระยองอีซูซุเซลส์ จก."
                className="w-full px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-red-700 dark:text-red-400 font-bold text-xs h-7 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                สาขา
              </label>
              <select
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">ทั้งหมด (Blank For All)</option>
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขาปลวกแดง</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                ฝ่ายงาน
              </label>
              <select
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">ทั้งหมด (Blank For All)</option>
                <option value="11">11 — ฝ่ายขายสำนักงานใหญ่</option>
                <option value="18">18 — สาขา CK</option>
                <option value="20">20 — สาขามาบตาพุด</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                ค้นหาด่วน
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && loadCommissions(1)}
                  placeholder="ค้นหาพนักงาน, ลูกค้า, เลขคัสซี..."
                  className="w-full pl-7 pr-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Row 2: Sales Date From - To, Salesman Code From - To */}
            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                วันที่อนุมัติขาย จาก
              </label>
              <AS400DatePicker
                value={dateFrom}
                onChange={setDateFrom}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                ถึงวันที่
              </label>
              <AS400DatePicker
                value={dateTo}
                onChange={setDateTo}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                รหัสพนักงานขาย จาก
              </label>
              <input
                type="number"
                value={salesmanFrom}
                onChange={(e) => setSalesmanFrom(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs font-mono h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                ถึงรหัสพนักงานขาย
              </label>
              <input
                type="number"
                value={salesmanTo}
                onChange={(e) => setSalesmanTo(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs font-mono h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* Row 3: Select By (OPTION), Display Format (SELECT), Report Type (REPORT), Search Button */}
            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                เรียงลำดับตาม
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              >
                <option value="salesman">1 — รหัสพนักงานขาย (Salesman Code)</option>
                <option value="approval_no">2 — เลขที่อนุมัติขาย (Approved No.)</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                รูปแบบการแสดงผล
              </label>
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as any)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              >
                <option value="detailed">1 — ละเอียด 2 บรรทัด (2 Line Form)</option>
                <option value="compact">2 — ย่อ 1 บรรทัด (1 Line Form)</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                ภาษาของรายงาน
              </label>
              <select
                value={reportLang}
                onChange={(e) => setReportLang(e.target.value as any)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-xs h-7 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              >
                <option value="1">1 — ภาษาไทย (Thai)</option>
                <option value="2">2 — English</option>
                <option value="3">3 — ทั้งสองภาษา (Both)</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                onClick={() => loadCommissions(1)}
                className="w-full py-1 px-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded text-xs flex items-center justify-center gap-1.5 shadow-sm h-7 transition"
              >
                <Search className="w-3.5 h-3.5" />
                <span>ค้นหาข้อมูล (Enter)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                รายการขอเบิกค่าคอมมิชชั่น
              </h2>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                {total} คัน
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              * ดับเบิลคลิกที่แถวเพื่อดูและพิมพ์ใบขอเบิกค่าคอมมิชชั่น (CRM270P)
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-3 w-12 text-center">#</th>
                  <th className="py-3 px-3 w-44">พนักงานขาย</th>
                  <th className="py-3 px-3 w-28 text-center">เลขที่อนุมัติ</th>
                  <th className="py-3 px-3 w-24 text-center">วันที่</th>
                  <th className="py-3 px-3 w-48">ลูกค้า</th>
                  <th className="py-3 px-3">รุ่นรถยนต์ / เลขคัสซี</th>
                  <th className="py-3 px-3 w-28 text-right">ยอดขายสุทธิ</th>
                  {viewMode === "compact" && (
                    <>
                      <th className="py-3 px-3 w-24 text-right">เบี้ยเลี้ยง</th>
                      <th className="py-3 px-3 w-24 text-right">คอมขาย</th>
                      <th className="py-3 px-3 w-24 text-right">แคมเปญ</th>
                      <th className="py-3 px-3 w-24 text-right">ดัมพ์</th>
                      <th className="py-3 px-3 w-24 text-right">ไฟแนนซ์</th>
                    </>
                  )}
                  <th className="py-3 px-3 w-32 text-right bg-blue-50/50 dark:bg-blue-950/20">รวมคอมมิชชั่น</th>
                  <th className="py-3 px-3 w-20 text-center">ใบเบิก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={viewMode === "compact" ? 14 : 9} className="py-12 text-center text-slate-400">
                      กำลังโหลดข้อมูลค่าคอมมิชชั่น...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={viewMode === "compact" ? 14 : 9} className="py-12 text-center text-slate-400">
                      ไม่พบข้อมูลค่าคอมมิชชั่นตามเงื่อนไขที่ระบุ
                    </td>
                  </tr>
                ) : (
                  items.map((row, idx) => (
                    <React.Fragment key={`${row.order_no}-${idx}`}>
                      {/* Main Line */}
                      <tr
                        onDoubleClick={() => handleOpenVoucher(row.order_no)}
                        className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 transition cursor-pointer group"
                      >
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-blue-700 dark:text-blue-400 font-mono">
                            {row.salesman_code}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 text-xs truncate max-w-[160px]">
                            {row.salesman_name}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {row.approval_no || row.order_no}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-400 font-mono">
                          {row.approval_date || row.order_date}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900 dark:text-white truncate max-w-[180px]">
                            {row.customer_name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {row.customer_code}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {row.product_name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-2">
                            <span>คัสซี: {row.chassis_no}</span>
                            {row.engine_no && <span>| เครื่อง: {row.engine_no}</span>}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                          {row.net_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>

                        {viewMode === "compact" && (
                          <>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                              {row.out_amount ? row.out_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-medium text-emerald-600">
                              {row.sale_amount ? row.sale_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                              {row.campaign_amount ? row.campaign_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                              {row.dump_amount ? row.dump_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                              {row.finance_amount ? row.finance_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) : "-"}
                            </td>
                          </>
                        )}

                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-blue-50/30 dark:bg-blue-950/10">
                          {row.total_commission.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenVoucher(row.order_no)
                            }}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition"
                            title="ดูและพิมพ์ใบขอเบิกค่าคอมมิชชั่น"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>

                      {/* 2-Line Sub-row (Breakdown badges) */}
                      {viewMode === "detailed" && (
                        <tr className="bg-slate-50/50 dark:bg-slate-900/40 text-[11px] border-b border-slate-200/80 dark:border-slate-800">
                          <td></td>
                          <td colSpan={8} className="py-2 px-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-slate-400 font-semibold mr-1">แจกแจงค่าคอมฯ:</span>
                              
                              {row.out_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 font-mono">
                                  เบี้ยเลี้ยง: <strong>{row.out_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.sale_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 font-mono">
                                  คอมขาย: <strong>{row.sale_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.campaign_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/60 font-mono">
                                  แคมเปญ: <strong>{row.campaign_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.dump_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/60 font-mono">
                                  ดัมพ์: <strong>{row.dump_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.finance_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200/60 font-mono">
                                  ไฟแนนซ์: <strong>{row.finance_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.tis_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/60 font-mono">
                                  TIS: <strong>{row.tis_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.line_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 font-mono">
                                  ค่าไลน์: <strong>{row.line_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.special_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-yellow-50 dark:bg-yellow-950/40 text-yellow-700 dark:text-yellow-300 border border-yellow-200/60 font-mono">
                                  พิเศษ: <strong>{row.special_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.ssi_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 font-mono">
                                  SSI: <strong>{row.ssi_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}

                              {row.team_amount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/60 font-mono">
                                  ทีม: <strong>{row.team_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong>
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Summary Bar & Pagination */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-4 py-2 flex items-center justify-between text-xs gap-3 z-20">
        <div className="w-full flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
          {/* Summary Totals */}
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
            <div>
              <span>รวมหน้านี้ ({items.length} คัน): </span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {items.reduce((s, r) => s + (r.total_commission || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>{" "}
              บาท
            </div>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <div>
              <span>รวมทั้งสิ้น: </span>
              <strong className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                {(summary.grand_total_commission || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>{" "}
              บาท ({total.toLocaleString()} คัน)
            </div>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-2">
            <span className="text-slate-500">
              หน้า <strong className="font-mono text-slate-700 dark:text-slate-300">{page}</strong> จาก{" "}
              <strong className="font-mono text-slate-700 dark:text-slate-300">{totalPages}</strong>
            </span>
            <button
              disabled={page <= 1 || loading}
              onClick={() => loadCommissions(page - 1)}
              className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              disabled={page >= totalPages || loading}
              onClick={() => loadCommissions(page + 1)}
              className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Action Function Key Buttons Group (AS/400 Bottom Standard) */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintAuditReport}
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
              <Download className="w-3.5 h-3.5" />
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

      {/* Detail Modal (CRM270P Commission Claim Slip / Voucher) */}
      {selectedOrderNo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded font-mono font-semibold bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                    CRM270P VOUCHER
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    ใบขอเบิกเงินค่าคอมมิชชั่นการขายรถยนต์
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                  ใบสั่งซื้อเลขที่ {selectedOrderNo} (อนุมัติเลขที่ {voucherDetail?.order.approval_no || selectedOrderNo})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {voucherDetail && (
                  <button
                    onClick={() => handlePrintClaimVoucher(voucherDetail)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                  >
                    <Printer className="w-4 h-4" />
                    พิมพ์ใบขอเบิก (CRM270P)
                  </button>
                )}
                <button
                  onClick={handleCloseVoucher}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
              {voucherLoading || !voucherDetail ? (
                <div className="py-16 text-center text-slate-400">
                  กำลังโหลดรายละเอียดใบขอเบิกค่าคอมมิชชั่น...
                </div>
              ) : (
                <>
                  {/* Order & Salesman Specs */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Car className="w-4 h-4 text-blue-500" />
                        ข้อมูลรถยนต์และการอนุมัติ
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-400">เลขที่อนุมัติ:</span>
                          <span className="ml-1 font-bold text-slate-900 dark:text-white font-mono">{voucherDetail.order.approval_no || "-"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">วันที่อนุมัติ:</span>
                          <span className="ml-1 font-mono">{voucherDetail.order.approval_date || "-"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">เลขคัสซี:</span>
                          <span className="ml-1 font-mono font-bold">{voucherDetail.order.chassis_no}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">เลขเครื่องยนต์:</span>
                          <span className="ml-1 font-mono">{voucherDetail.order.engine_no || "-"}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-slate-400">รุ่นรถยนต์:</span>
                          <span className="ml-1 font-medium">{voucherDetail.order.product_name} ({voucherDetail.order.product_code})</span>
                        </div>
                        <div>
                          <span className="text-slate-400">ราคารถสุทธิ:</span>
                          <span className="ml-1 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {voucherDetail.order.net_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">เงินดาวน์:</span>
                          <span className="ml-1 font-mono">
                            {voucherDetail.order.down_payment.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-500" />
                        ข้อมูลพนักงานขายและลูกค้า
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div>
                          <span className="text-slate-400">พนักงานขาย:</span>
                          <span className="ml-1.5 font-bold text-blue-700 dark:text-blue-400 font-mono">
                            {voucherDetail.order.salesman_code} - {voucherDetail.order.salesman_name}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">ลูกค้า:</span>
                          <span className="ml-1.5 font-bold text-slate-900 dark:text-white">
                            {voucherDetail.order.customer_name} ({voucherDetail.order.customer_code})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">สาขา/ฝ่าย:</span>
                          <span className="ml-1.5 text-slate-700 dark:text-slate-300">
                            {voucherDetail.order.branch_name} &bull; {voucherDetail.order.department_name}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">สังกัดบริษัท:</span>
                          <span className="ml-1.5 text-slate-700 dark:text-slate-300">
                            {voucherDetail.order.company_name} ({voucherDetail.order.company_code})
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Commission Breakdown Table */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-purple-500" />
                      รายการแจกแจงค่าคอมมิชชั่นตามแฟ้ม BIKOT5
                    </h4>
                    <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                            <th className="py-2.5 px-3 w-12 text-center">ลำดับ</th>
                            <th className="py-2.5 px-3">ประเภทค่าคอมมิชชั่น</th>
                            <th className="py-2.5 px-3 w-28 text-center font-mono">รหัสระบบ</th>
                            <th className="py-2.5 px-3">บันทึกเพิ่มเติม</th>
                            <th className="py-2.5 px-3 w-32 text-right">จำนวนเงิน (บาท)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {voucherDetail.commission_items.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-400">
                                ไม่พบบันทึกรายการย่อยใน BIKOT5
                              </td>
                            </tr>
                          ) : (
                            voucherDetail.commission_items.map((it, idx) => (
                              <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                <td className="py-2 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                                <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">{it.description}</td>
                                <td className="py-2 px-3 text-center text-slate-500 font-mono">{it.code}</td>
                                <td className="py-2 px-3 text-slate-500">{it.note1 || "-"}</td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {it.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-t-2 border-slate-300 dark:border-slate-700 font-bold">
                            <td colSpan={4} className="py-3 px-3 text-right text-slate-800 dark:text-slate-200">
                              รวมยอดเงินค่าคอมมิชชั่นทั้งสิ้น ({bahtText(voucherDetail.total_commission)}):
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-base text-emerald-700 dark:text-emerald-400">
                              {voucherDetail.total_commission.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Signature Blocks Preview */}
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <div className="grid grid-cols-4 gap-4 text-center text-xs text-slate-600 dark:text-slate-400">
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/80 dark:border-slate-800">
                        <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">ผู้ขอเบิก</div>
                        <div className="text-[11px] text-slate-400">พนักงานขาย</div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/80 dark:border-slate-800">
                        <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">ผู้ตรวจสอบ</div>
                        <div className="text-[11px] text-slate-400">ผู้จัดการฝ่ายขาย</div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/80 dark:border-slate-800">
                        <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">ผู้อนุมัติจ่าย</div>
                        <div className="text-[11px] text-slate-400">ผู้จัดการทั่วไป</div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/80 dark:border-slate-800">
                        <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">ผู้จ่ายเงิน</div>
                        <div className="text-[11px] text-slate-400">แผนกการเงิน/บัญชี</div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                CRM270P / CRR270 &bull; BIKOM5 &amp; BIKOT5
              </div>
              <div className="flex items-center gap-2">
                {voucherDetail && (
                  <button
                    onClick={() => handlePrintClaimVoucher(voucherDetail)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                  >
                    <Printer className="w-4 h-4" />
                    พิมพ์ใบขอเบิกค่าคอมมิชชั่น
                  </button>
                )}
                <button
                  onClick={handleCloseVoucher}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
