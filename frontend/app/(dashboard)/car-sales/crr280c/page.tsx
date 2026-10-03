"use client"

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  CarAdvanceReceiptItem,
  CarAdvanceReceiptDetailResponse,
  CarAdvanceReceiptSummary,
  getCarAdvanceReceipts,
  getCarAdvanceReceiptDetail,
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
  DollarSign,
  Car,
  FileCheck2,
  SlidersHorizontal,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertCircle,
  Receipt,
  User,
  ShieldCheck,
  Tag,
  Phone,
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

export default function CRR280CPage() {
  const router = useRouter()

  // Criteria Filters (AS/400 CRR28001)
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [branchCode, setBranchCode] = useState<string>("")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [approvalCutoffDate, setApprovalCutoffDate] = useState<string>("")
  const [receiptType, setReceiptType] = useState<string>("")
  const [approvalStatus, setApprovalStatus] = useState<"unapproved" | "approved" | "all">("unapproved")
  const [sortBy, setSortBy] = useState<"receipt_no" | "date" | "customer" | "amount">("receipt_no")
  const [searchTerm, setSearchTerm] = useState<string>("")

  // Data & State
  const [items, setItems] = useState<CarAdvanceReceiptItem[]>([])
  const [total, setTotal] = useState<number>(0)
  const [page, setPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [summary, setSummary] = useState<CarAdvanceReceiptSummary>({
    total_records: 0,
    total_orders: 0,
    total_amount: 0,
    booking_amount: 0,
    down_payment_amount: 0,
    accessories_amount: 0,
    insurance_amount: 0,
    red_plate_amount: 0,
    other_amount: 0,
  })
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  // Detail Modal (CRM280P / CRM220P Voucher)
  const [selectedReceiptNo, setSelectedReceiptNo] = useState<number | null>(null)
  const [voucherDetail, setVoucherDetail] = useState<CarAdvanceReceiptDetailResponse | null>(null)
  const [voucherLoading, setVoucherLoading] = useState<boolean>(false)

  // Print iframe ref
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // Fetch Listing
  const loadReceipts = useCallback(async (targetPage = 1) => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCarAdvanceReceipts({
        company_code: companyCode,
        branch_code: branchCode || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        approval_cutoff_date: approvalCutoffDate || undefined,
        receipt_type: receiptType || undefined,
        approval_status: approvalStatus,
        sort_by: sortBy,
        search: searchTerm || undefined,
        page: targetPage,
        limit: PAGE_SIZE,
      })
      setItems(res.items || [])
      setTotal(res.total || 0)
      setTotalPages(res.total_pages || 1)
      setPage(res.page || 1)
      if (res.summary) setSummary(res.summary)
    } catch (err: any) {
      console.error("Failed to load advance receipts:", err)
      setError(err?.message || "ไม่สามารถดึงข้อมูลรายงานเงินรับล่วงหน้าได้")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, dateFrom, dateTo, approvalCutoffDate, receiptType, approvalStatus, sortBy, searchTerm])

  useEffect(() => {
    loadReceipts(1)
  }, [loadReceipts])

  // Open Voucher Detail Modal
  const handleOpenVoucher = async (receiptNo: number) => {
    setSelectedReceiptNo(receiptNo)
    setVoucherLoading(true)
    try {
      const data = await getCarAdvanceReceiptDetail(receiptNo, companyCode)
      setVoucherDetail(data)
    } catch (err: any) {
      console.error("Error loading voucher detail:", err)
      alert("ไม่สามารถดึงข้อมูลใบเสร็จรับเงินได้: " + (err?.message || "ไม่พบข้อมูล"))
      setSelectedReceiptNo(null)
    } finally {
      setVoucherLoading(false)
    }
  }

  const handleCloseVoucher = () => {
    setSelectedReceiptNo(null)
    setVoucherDetail(null)
  }

  // Current page sum
  const currentPageTotal = useMemo(() => {
    return items.reduce((acc, curr) => acc + (curr.amount || 0), 0)
  }, [items])

  // Reset Filters
  const handleResetFilters = () => {
    setBranchCode("")
    setDateFrom("")
    setDateTo("")
    setApprovalCutoffDate("")
    setReceiptType("")
    setApprovalStatus("unapproved")
    setSortBy("receipt_no")
    setSearchTerm("")
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrintAuditReport()
      } else if (e.key === "Enter" && !selectedReceiptNo && (e.target as HTMLElement).tagName !== "BUTTON") {
        loadReceipts(1)
      } else if (e.key === "Escape" && selectedReceiptNo) {
        handleCloseVoucher()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, selectedReceiptNo, loadReceipts])

  // ─── Dual Print Engine ──────────────────────────────────────────────────────

  // 1. Audit Report (AS/400 CRR280PT - A4 Landscape)
  const handlePrintAuditReport = async () => {
    try {
      // Fetch all matching records for the report
      const allRes = await getCarAdvanceReceipts({
        company_code: companyCode,
        branch_code: branchCode || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        approval_cutoff_date: approvalCutoffDate || undefined,
        receipt_type: receiptType || undefined,
        approval_status: approvalStatus,
        sort_by: sortBy,
        search: searchTerm || undefined,
        page: 1,
        limit: 1000,
      })

      const reportItems = allRes.items || []
      const printSum = allRes.summary || summary
      const printDate = new Date().toLocaleDateString("th-TH", { year: "2-digit", month: "2-digit", day: "2-digit" })
      const printTime = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" })

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>CRR280 - Listing Outstanding Advance Received Before Approved Sales</title>
          <meta charset="utf-8" />
          <style>
            @page {
              size: A4 landscape;
              margin: 8mm 10mm;
            }
            body {
              font-family: 'Courier New', Courier, monospace, Tahoma, sans-serif;
              font-size: 11px;
              color: #000;
              margin: 0;
              padding: 0;
              line-height: 1.25;
            }
            .header-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 6px;
            }
            .header-table td {
              padding: 1px 0;
            }
            .title-center {
              text-align: center;
              font-weight: bold;
              font-size: 13px;
            }
            .meta-right {
              text-align: right;
              font-size: 10px;
            }
            .dashed-line {
              border-top: 1px dashed #000;
              margin: 3px 0;
            }
            .double-line {
              border-top: 1px dashed #000;
              border-bottom: 1px dashed #000;
              padding: 2px 0;
              margin: 3px 0;
            }
            table.data-table {
              width: 100%;
              border-collapse: collapse;
            }
            table.data-table th {
              font-weight: bold;
              text-align: left;
              padding: 3px 4px;
              border-top: 1px solid #000;
              border-bottom: 1px solid #000;
              font-size: 10px;
            }
            table.data-table td {
              padding: 2.5px 4px;
              vertical-align: top;
              font-size: 10px;
            }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .font-mono { font-family: 'Courier New', Courier, monospace; }
            .font-bold { font-weight: bold; }
            .nowrap { white-space: nowrap; }
            .footer-total {
              border-top: 1px dashed #000;
              border-bottom: 3px double #000;
              font-weight: bold;
            }
          </style>
        </head>
        <body>
          <table class="header-table">
            <tr>
              <td style="width: 25%;">Car.Sale - CRR280</td>
              <td class="title-center" style="width: 50%;">บจก. ระยองอีซูซุเซลส์ (Rayong Isuzu Sales Co., Ltd.)</td>
              <td class="meta-right" style="width: 25%;">หน้า: 1 / 1</td>
            </tr>
            <tr>
              <td>ผู้พิมพ์: SYSTEM</td>
              <td class="title-center">รายงานเงินรับล่วงหน้าค้างก่อนอนุมัติขาย (CRR280PT)</td>
              <td class="meta-right">วันที่: ${printDate}</td>
            </tr>
            <tr>
              <td>สถานะ: ${approvalStatus === "unapproved" ? "ยังไม่อนุมัติการขาย (Outstanding)" : approvalStatus === "approved" ? "อนุมัติการขายแล้ว" : "ทั้งหมด"}</td>
              <td class="text-center">
                ช่วงวันที่รับเงิน: ${dateFrom || "ทั้งหมด"} - ${dateTo || "ปัจจุบัน"} 
                | ตัดยอดถึงวันที่: ${approvalCutoffDate || "ไม่ระบุ"}
              </td>
              <td class="meta-right">เวลา: ${printTime}</td>
            </tr>
            <tr>
              <td colspan="3">
                บริษัท: 99 บ.ระยองอีซูซุเซลส์ จก. 
                &nbsp;&nbsp;|&nbsp;&nbsp; สาขา: ${branchCode ? (branchCode === "00" ? "00 สำนักงานใหญ่" : branchCode) : "ทุกสาขา"}
                &nbsp;&nbsp;|&nbsp;&nbsp; ประเภทเงินรับ: ${receiptType ? receiptType : "ทั้งหมด"}
              </td>
            </tr>
          </table>

          <table class="data-table">
            <thead>
              <tr>
                <th style="width: 30px;" class="text-center">#</th>
                <th style="width: 70px;">เลขที่ใบรับ</th>
                <th style="width: 65px;" class="text-center">วันที่รับ</th>
                <th style="width: 65px;">ใบสั่งจอง</th>
                <th style="width: 65px;" class="text-center">วันที่จอง</th>
                <th style="width: 70px;">รหัสลูกค้า</th>
                <th style="width: 140px;">ชื่อลูกค้า</th>
                <th style="width: 110px;">พนักงานขาย</th>
                <th style="width: 90px;">ประเภทเงินรับ</th>
                <th style="width: 130px;">รุ่นรถยนต์ / คัสซี</th>
                <th style="width: 80px;" class="text-center">สถานะอนุมัติ</th>
                <th style="width: 85px;" class="text-right">จำนวนเงิน (บาท)</th>
              </tr>
            </thead>
            <tbody>
              ${reportItems.map((r, idx) => `
                <tr>
                  <td class="text-center">${idx + 1}</td>
                  <td class="font-mono font-bold">${r.receipt_no}</td>
                  <td class="text-center font-mono">${r.receipt_date || "-"}</td>
                  <td class="font-mono">${r.order_no}</td>
                  <td class="text-center font-mono">${r.order_date || "-"}</td>
                  <td class="font-mono">${r.customer_code}</td>
                  <td>${r.customer_name}</td>
                  <td>${r.salesman_name}</td>
                  <td>${r.receipt_type_name}</td>
                  <td>${r.product_name || "-"}<br/><span style="font-size: 8px; color: #555;">${r.chassis_no || ""}</span></td>
                  <td class="text-center font-mono">${r.is_approved ? `อนุมัติแล้ว (${r.approval_no || ""})` : "ยังไม่อนุมัติ"}</td>
                  <td class="text-right font-mono font-bold">${r.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              `).join("")}
              <tr class="footer-total">
                <td colspan="10" style="padding-top: 6px; padding-bottom: 6px;">
                  <strong>** ยอดรวมทั้งสิ้น (Grand Total) : ${reportItems.length} รายการ จาก ${printSum.total_orders} ใบสั่งจอง</strong><br/>
                  <span style="font-size: 9px; font-weight: normal;">
                    [ เงินจอง: ${printSum.booking_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} | 
                      เงินดาวน์: ${printSum.down_payment_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} | 
                      อุปกรณ์: ${printSum.accessories_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} | 
                      ประกัน: ${printSum.insurance_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} | 
                      มัดจำป้าย: ${printSum.red_plate_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} | 
                      อื่นๆ: ${printSum.other_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} ]
                  </span>
                </td>
                <td class="text-right font-mono font-bold" colspan="2" style="font-size: 12px; vertical-align: middle;">
                  ${printSum.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>

          <div style="margin-top: 15px; font-size: 10px; text-align: center;">
            *** จบรายงาน (End of Report — CRR280PT) ***
          </div>
        </body>
        </html>
      `

      if (printIframeRef.current) {
        const frame = printIframeRef.current
        frame.srcdoc = html
        frame.onload = () => {
          setTimeout(() => {
            frame.contentWindow?.focus()
            frame.contentWindow?.print()
          }, 300)
        }
      }
    } catch (err: any) {
      console.error("Print error:", err)
      alert("เกิดข้อผิดพลาดในการพิมพ์รายงาน: " + (err?.message || "ไม่สามารถโหลดข้อมูล"))
    }
  }

  // 2. Advance Receipt Voucher (AS/400 CRM280P / CRM220P - A4 Portrait)
  const handlePrintVoucher = (v: CarAdvanceReceiptDetailResponse | CarAdvanceReceiptItem) => {
    const printDate = new Date().toLocaleDateString("th-TH", { year: "2-digit", month: "2-digit", day: "2-digit" })
    const printTime = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>CRM280P - ใบรับเงินล่วงหน้า เลขที่ ${v.receipt_no}</title>
        <meta charset="utf-8" />
        <style>
          @page {
            size: A4 portrait;
            margin: 15mm 15mm;
          }
          body {
            font-family: 'Sarabun', 'Helvetica Neue', Arial, sans-serif;
            font-size: 13px;
            color: #1a1a1a;
            margin: 0;
            padding: 0;
            line-height: 1.4;
          }
          .voucher-box {
            border: 2px solid #2563eb;
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 12px;
          }
          .company-header {
            text-align: center;
            border-bottom: 2px solid #2563eb;
            padding-bottom: 10px;
            margin-bottom: 14px;
          }
          .company-title {
            font-size: 18px;
            font-weight: bold;
            color: #1e3a8a;
          }
          .doc-title {
            font-size: 16px;
            font-weight: bold;
            color: #dc2626;
            margin-top: 4px;
          }
          .doc-subtitle {
            font-size: 12px;
            color: #475569;
          }
          .grid-2 {
            display: flex;
            justify-content: space-between;
            margin-bottom: 12px;
          }
          .info-card {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 10px 12px;
            background: #f8fafc;
            width: 48%;
            box-sizing: border-box;
          }
          .card-title {
            font-weight: bold;
            font-size: 12px;
            color: #1e40af;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 4px;
            margin-bottom: 6px;
          }
          .row {
            display: flex;
            margin-bottom: 3px;
            font-size: 12px;
          }
          .label {
            width: 110px;
            color: #64748b;
          }
          .val {
            flex: 1;
            font-weight: 600;
            color: #0f172a;
          }
          table.item-table {
            width: 100%;
            border-collapse: collapse;
            margin: 14px 0;
          }
          table.item-table th {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            padding: 8px 10px;
            font-size: 12px;
            font-weight: bold;
            text-align: left;
          }
          table.item-table td {
            border: 1px solid #cbd5e1;
            padding: 8px 10px;
            font-size: 13px;
          }
          .total-box {
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            border-radius: 6px;
            padding: 10px 14px;
            margin-bottom: 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 35px;
            padding-top: 10px;
          }
          .sig-box {
            width: 30%;
            text-align: center;
            font-size: 11px;
          }
          .sig-line {
            border-bottom: 1px dashed #475569;
            height: 40px;
            margin-bottom: 6px;
          }
          .font-mono { font-family: monospace; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
        </style>
      </head>
      <body>
        <div class="voucher-box">
          <div class="company-header">
            <div class="company-title">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
            <div>${v.company_name} — สาขา: ${v.branch_name}</div>
            <div class="doc-title">ใบรับเงินล่วงหน้า / ADVANCE RECEIPT</div>
            <div class="doc-subtitle">(แบบฟอร์มเอกสาร AS/400 CRM280P / CRM220P)</div>
          </div>

          <div class="grid-2">
            <div class="info-card">
              <div class="card-title">ข้อมูลใบรับเงินล่วงหน้า</div>
              <div class="row">
                <span class="label">เลขที่ใบรับเงิน:</span>
                <span class="val font-mono" style="color: #2563eb; font-size: 14px;">${v.receipt_no}</span>
              </div>
              <div class="row">
                <span class="label">วันที่รับเงิน:</span>
                <span class="val font-mono">${v.receipt_date || "-"}</span>
              </div>
              <div class="row">
                <span class="label">เลขที่ใบสั่งจอง:</span>
                <span class="val font-mono">${v.order_no}</span>
              </div>
              <div class="row">
                <span class="label">วันที่สั่งจอง:</span>
                <span class="val font-mono">${v.order_date || "-"}</span>
              </div>
              <div class="row">
                <span class="label">สถานะการขาย:</span>
                <span class="val" style="color: ${v.is_approved ? "#16a34a" : "#ea580c"};">
                  ${v.is_approved ? `อนุมัติแล้ว (เลขที่ ${v.approval_no || "-"} วันที่ ${v.approval_date || "-"})` : "ยังไม่อนุมัติ (ค้างส่งมอบ)"}
                </span>
              </div>
            </div>

            <div class="info-card">
              <div class="card-title">ข้อมูลลูกค้าและพนักงานขาย</div>
              <div class="row">
                <span class="label">รหัสลูกค้า:</span>
                <span class="val font-mono">${v.customer_code}</span>
              </div>
              <div class="row">
                <span class="label">ชื่อลูกค้า:</span>
                <span class="val">${v.customer_name}</span>
              </div>
              <div class="row">
                <span class="label">เลข ปชช./ผู้เสียภาษี:</span>
                <span class="val font-mono">${v.id_card_no || "-"}</span>
              </div>
              <div class="row">
                <span class="label">เบอร์โทรศัพท์:</span>
                <span class="val font-mono">${v.telephone || "-"}</span>
              </div>
              <div class="row">
                <span class="label">พนักงานขาย:</span>
                <span class="val">${v.salesman_name} (${v.salesman_code || "-"})</span>
              </div>
            </div>
          </div>

          <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #fff; margin-bottom: 12px;">
            <div class="card-title">ข้อมูลรถยนต์ที่สั่งจอง</div>
            <div style="display: flex; justify-content: space-between; font-size: 12px;">
              <div>รุ่นสินค้า: <strong>${v.product_name || v.product_code || "-"}</strong></div>
              <div>เลขตัวถัง (Chassis): <strong class="font-mono">${v.chassis_no || "-"}</strong></div>
              <div>เลขเครื่องยนต์ (Engine): <strong class="font-mono">${v.engine_no || "-"}</strong></div>
            </div>
          </div>

          <table class="item-table">
            <thead>
              <tr>
                <th style="width: 40px;" class="text-center">ลำดับ</th>
                <th>ประเภทเงินรับ / รายการ</th>
                <th>รายละเอียด / หมายเหตุ</th>
                <th style="width: 140px;" class="text-right">จำนวนเงิน (บาท)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="text-center font-mono">1</td>
                <td>
                  <strong>${v.receipt_type_name}</strong> (รหัส ${v.receipt_type_code})<br/>
                  <span style="font-size: 11px; color: #64748b;">
                    ${v.bank_code ? `ชำระโดย: ธนาคาร ${v.bank_code} ${(v as any).bank_name || ""} เลขที่เช็ค/อ้างอิง: ${v.cheque_no || "-"}` : "ชำระโดย: เงินสด / เงินโอน"}
                  </span>
                </td>
                <td>${v.remarks || "-"}</td>
                <td class="text-right font-mono" style="font-size: 15px; font-weight: bold; color: #047857;">
                  ${v.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>

          <div class="total-box">
            <div>
              <div style="font-size: 11px; color: #64748b;">จำนวนเงินเป็นตัวอักษร:</div>
              <div style="font-size: 14px; font-weight: bold; color: #1e3a8a;">( ${bahtText(v.amount)} )</div>
            </div>
            <div class="text-right">
              <div style="font-size: 11px; color: #64748b;">ยอดเงินสุทธิ:</div>
              <div style="font-size: 18px; font-weight: bold; color: #047857;">
                ${v.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท
              </div>
            </div>
          </div>

          <div class="signatures">
            <div class="sig-box">
              <div class="sig-line"></div>
              <div>( ............................................................ )</div>
              <div style="margin-top: 4px; font-weight: bold;">ผู้รับเงิน / การเงิน</div>
              <div style="color: #64748b;">วันที่ ......./......./.......</div>
            </div>
            <div class="sig-box">
              <div class="sig-line"></div>
              <div>( ${v.salesman_name} )</div>
              <div style="margin-top: 4px; font-weight: bold;">พนักงานขายผู้รับผิดชอบ</div>
              <div style="color: #64748b;">วันที่ ......./......./.......</div>
            </div>
            <div class="sig-box">
              <div class="sig-line"></div>
              <div>( ............................................................ )</div>
              <div style="margin-top: 4px; font-weight: bold;">ผู้จัดการ / ผู้มีอำนาจลงนาม</div>
              <div style="color: #64748b;">วันที่ ......./......./.......</div>
            </div>
          </div>
        </div>

        <div style="text-align: right; font-size: 10px; color: #64748b; margin-top: 6px;">
          วันที่พิมพ์: ${printDate} เวลา ${printTime} น. | ระบบสารสนเทศการขายรถยนต์ (Modern Opensoft AS/400)
        </div>
      </body>
      </html>
    `

    if (printIframeRef.current) {
      const frame = printIframeRef.current
      frame.srcdoc = html
      frame.onload = () => {
        setTimeout(() => {
          frame.contentWindow?.focus()
          frame.contentWindow?.print()
        }, 300)
      }
    }
  }

  // 3. Export to Excel
  const handleExportExcel = async () => {
    try {
      const allRes = await getCarAdvanceReceipts({
        company_code: companyCode,
        branch_code: branchCode || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        approval_cutoff_date: approvalCutoffDate || undefined,
        receipt_type: receiptType || undefined,
        approval_status: approvalStatus,
        sort_by: sortBy,
        search: searchTerm || undefined,
        page: 1,
        limit: 2000,
      })

      const rows = allRes.items || []
      const printSum = allRes.summary || summary

      exportReportToExcel({
        reportCode: "CRR280C",
        reportTitle: "รายงานเงินรับล่วงหน้าค้างก่อนอนุมัติขาย (Listing Outstanding Advance Received Before Approved)",
        params: {
          companyCode: `${companyCode} บ.ระยองอีซูซุเซลส์ จก.`,
          branchCode: branchCode ? `${branchCode} สำนักงานใหญ่` : "ทั้งหมด",
          dateRange: `${dateFrom || "ทั้งหมด"} ถึง ${dateTo || "ปัจจุบัน"}`,
          approvalCutoff: approvalCutoffDate || "ไม่ระบุ",
          receiptType: receiptType || "ทั้งหมด",
          approvalStatus: approvalStatus === "unapproved" ? "ยังไม่อนุมัติ (ค้าง)" : approvalStatus === "approved" ? "อนุมัติแล้ว" : "ทั้งหมด",
        },
        headers: [
          "ลำดับ",
          "เลขที่ใบรับเงิน",
          "วันที่รับเงิน",
          "เลขที่ใบสั่งจอง",
          "วันที่สั่งจอง",
          "รหัสลูกค้า",
          "ชื่อลูกค้า",
          "เลขบัตร ปชช.",
          "เบอร์โทรศัพท์",
          "พนักงานขาย",
          "ประเภทเงินรับ",
          "รุ่นรถยนต์",
          "เลขตัวถัง (Chassis)",
          "สถานะอนุมัติ",
          "เลขที่อนุมัติ",
          "วันที่อนุมัติ",
          "จำนวนเงิน (บาท)",
          "ธนาคาร",
          "เลขที่เช็ค",
          "หมายเหตุ",
        ],
        rows: rows.map((r, i) => [
          i + 1,
          r.receipt_no,
          r.receipt_date || "-",
          r.order_no,
          r.order_date || "-",
          r.customer_code,
          r.customer_name,
          r.id_card_no || "-",
          r.telephone || "-",
          r.salesman_name,
          r.receipt_type_name,
          r.product_name || "-",
          r.chassis_no || "-",
          r.is_approved ? "อนุมัติแล้ว" : "ยังไม่อนุมัติ (ค้าง)",
          r.approval_no || "-",
          r.approval_date || "-",
          r.amount,
          r.bank_code || "-",
          r.cheque_no || "-",
          r.remarks || "-",
        ]),
        summary: {
          "จำนวนรายการทั้งหมด": `${rows.length} รายการ`,
          "จำนวนใบสั่งจอง": `${printSum.total_orders} ใบ`,
          "ยอดเงินรับรวมทั้งสิ้น": `${printSum.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
          "ยอดเงินจอง": `${printSum.booking_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
          "ยอดเงินดาวน์": `${printSum.down_payment_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
          "ยอดอุปกรณ์": `${printSum.accessories_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
          "ยอดเบี้ยประกัน": `${printSum.insurance_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
          "ยอดมัดจำป้าย": `${printSum.red_plate_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
          "ยอดอื่นๆ": `${printSum.other_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`,
        },
      })
    } catch (err: any) {
      console.error("Export error:", err)
      alert("เกิดข้อผิดพลาดในการส่งออก Excel: " + (err?.message || "ไม่สามารถโหลดข้อมูล"))
    }
  }

  return (
    <div className="-m-3 sm:-m-4 flex-1 min-h-0 flex flex-col h-[calc(100vh-52px)] max-h-[calc(100vh-52px)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-hidden">
      {/* Hidden Print Iframe */}
      <iframe ref={printIframeRef} className="hidden" title="Print Frame" />

      {/* Top Ultra-Compact Breadcrumb & Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 shadow-sm shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-md">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 leading-none mb-0.5">
                <span>ระบบขายรถยนต์ (Car Sales)</span>
                <span>/</span>
                <span className="text-blue-600 dark:text-blue-400 font-bold">CRR280C</span>
                <span>/</span>
                <span className="inline-flex items-center px-1 py-0 rounded text-[9px] font-medium bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  AS/400: CRR280S / CRR280PT
                </span>
              </div>
              <h1 className="text-sm md:text-base font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 leading-tight">
                รายงานเงินรับล่วงหน้าค้างก่อนอนุมัติขาย
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 hidden lg:inline">
                  (Listing Outstanding Advance Received Before Approved Sales)
                </span>
              </h1>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 pt-2 flex-1 min-h-0 flex flex-col gap-2 overflow-auto">
        {/* Ultra-Compact Micro KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {/* Total Outstanding Records */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">รายการรับเงินค้าง</div>
              <div className="text-xs md:text-sm font-bold font-mono text-slate-900 dark:text-white leading-tight">
                {summary.total_records.toLocaleString()}{" "}
                <span className="text-[9px] font-normal text-slate-500">รายการ ({summary.total_orders} ใบสั่งจอง)</span>
              </div>
            </div>
            <Receipt className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          </div>

          {/* Grand Total Amount */}
          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 rounded-md px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] font-medium text-emerald-800 dark:text-emerald-400 leading-none mb-0.5">ยอดเงินรับรวม</div>
              <div className="text-xs md:text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400 leading-tight">
                {summary.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <DollarSign className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>

          {/* Booking Amount */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">เงินจอง (01)</div>
              <div className="text-xs md:text-sm font-bold font-mono text-blue-700 dark:text-blue-400 leading-tight">
                {summary.booking_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <Tag className="w-3.5 h-3.5 text-blue-500 shrink-0" />
          </div>

          {/* Down Payment Amount */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">เงินดาวน์ (02)</div>
              <div className="text-xs md:text-sm font-bold font-mono text-indigo-700 dark:text-indigo-400 leading-tight">
                {summary.down_payment_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <CreditCard className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          </div>

          {/* Other Categories */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-md px-2.5 py-1 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-0.5">อุปกรณ์/ประกัน/อื่นๆ</div>
              <div className="text-xs md:text-sm font-bold font-mono text-amber-700 dark:text-amber-400 leading-tight">
                {(summary.accessories_amount + summary.insurance_amount + summary.red_plate_amount + summary.other_amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          </div>
        </div>

        {/* Ultra-Compact Filter Controls Bar (AS/400 CRR28001 Specifications) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              <span>เงื่อนไขการค้นหาและตัวกรอง (AS/400 Screen Format CRR28001)</span>
            </div>
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างเงื่อนไข</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            {/* Company & Branch */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                บริษัท (Company)
              </label>
              <input
                type="text"
                disabled
                value="99 — บ.ระยองอีซูซุเซลส์ จก."
                className="w-full px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-red-700 dark:text-red-400 font-bold text-xs h-7 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                สาขา (Branch Code)
              </label>
              <select
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">ทุกสาขา (All Branches)</option>
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขาบ้านฉาง</option>
                <option value="02">02 — สาขาแกลง</option>
                <option value="03">03 — สาขาปลวกแดง</option>
              </select>
            </div>

            {/* Received Date From - To */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                วันที่รับเงินล่วงหน้า เริ่มต้น (From)
              </label>
              <AS400DatePicker
                value={dateFrom}
                onChange={setDateFrom}
                placeholder="DD/MM/YY"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                ถึงวันที่ (To)
              </label>
              <AS400DatePicker
                value={dateTo}
                onChange={setDateTo}
                placeholder="DD/MM/YY"
              />
            </div>

            {/* Approved Date Cut-off (DOD#) */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                ตัดยอดการอนุมัติถึงวันที่ (Cut-off Date)
              </label>
              <AS400DatePicker
                value={approvalCutoffDate}
                onChange={setApprovalCutoffDate}
                placeholder="DD/MM/YY"
              />
            </div>

            {/* Receipt Type (TYPRT4) */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                ประเภทเงินรับ (Receipt Type)
              </label>
              <select
                value={receiptType}
                onChange={(e) => setReceiptType(e.target.value)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">ทุกประเภท (Blank for All)</option>
                <option value="01">01 — เงินจอง (Booking)</option>
                <option value="02">02 — เงินดาวน์ (Down payment)</option>
                <option value="03">03 — ค่าอุปกรณ์ตกแต่ง (Accessories)</option>
                <option value="04">04 — ค่าเบี้ยประกันภัย (Insurance)</option>
                <option value="05">05 — ค่ามัดจำป้าย (Red plate deposit)</option>
              </select>
            </div>

            {/* Select Status (SEL#) */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                สถานะการอนุมัติขาย (Select Type)
              </label>
              <select
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value as any)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
              >
                <option value="unapproved">1 — ยังไม่อนุมัติการขาย (Outstanding)</option>
                <option value="approved">2 — อนุมัติการขายแล้ว (Approved Sales)</option>
                <option value="all">ทั้งหมด (All Statuses)</option>
              </select>
            </div>

            {/* Sort Order */}
            <div>
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-medium mb-0.5">
                เรียงลำดับตาม (Sort By)
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 text-xs h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="receipt_no">เลขที่ใบรับเงิน (Receipt No)</option>
                <option value="date">วันที่รับเงิน (Date)</option>
                <option value="customer">ชื่อลูกค้า (Customer Name)</option>
                <option value="amount">จำนวนเงิน (Amount)</option>
              </select>
            </div>
          </div>

          {/* Quick Search & Filter Action */}
          <div className="flex flex-col sm:flex-row items-center gap-2 pt-0.5">
            <div className="relative flex-1 w-full">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadReceipts(1)}
                placeholder="ค้นหาด่วน: เลขที่ใบรับ, เลขที่ใบจอง, รหัส/ชื่อลูกค้า, เลขคัสซี, หมายเหตุ..."
                className="w-full pl-8 pr-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs text-slate-800 dark:text-slate-200 h-7 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={() => loadReceipts(1)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded shadow-sm h-7 transition-colors shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>ค้นหา (Enter)</span>
            </button>
          </div>
        </div>

        {/* Data Table Container - Strict 10 Rows Standard */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col flex-1">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                รายการเงินรับล่วงหน้า
              </span>
              <span className="text-xs text-slate-500">
                (แสดง {items.length} รายการ จากทั้งหมด {total.toLocaleString()} รายการ)
              </span>
            </div>
            <div className="text-xs text-slate-500">
              💡 ดับเบิลคลิกที่แถวเพื่อเปิดดู <strong className="text-blue-600">ใบเสร็จรับเงิน (CRM280P)</strong>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-3 w-12 text-center">#</th>
                  <th className="py-3 px-3 w-28">เลขที่ใบรับ</th>
                  <th className="py-3 px-3 w-24 text-center">วันที่รับ</th>
                  <th className="py-3 px-3 w-28">ใบสั่งจอง</th>
                  <th className="py-3 px-3 w-24 text-center">วันที่จอง</th>
                  <th className="py-3 px-3">ลูกค้า / รหัส</th>
                  <th className="py-3 px-3 w-36">พนักงานขาย</th>
                  <th className="py-3 px-3 w-32">ประเภทเงินรับ</th>
                  <th className="py-3 px-3">รุ่นรถยนต์ / คัสซี</th>
                  <th className="py-3 px-3 w-28 text-center">สถานะการขาย</th>
                  <th className="py-3 px-3 w-36 text-right">จำนวนเงิน (บาท)</th>
                  <th className="py-3 px-3 w-20 text-center">เครื่องมือ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                        <span>กำลังดึงข้อมูลรายงานเงินรับล่วงหน้า...</span>
                      </div>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-red-600 dark:text-red-400">
                      <AlertCircle className="w-6 h-6 mx-auto mb-2 text-red-500" />
                      <div>{error}</div>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-16 text-center text-slate-500">
                      <Receipt className="w-8 h-8 mx-auto mb-2 text-slate-400 opacity-60" />
                      <div className="font-medium text-slate-700 dark:text-slate-300">ไม่พบรายการเงินรับล่วงหน้าตามเงื่อนไขที่ระบุ</div>
                      <div className="text-xs text-slate-400 mt-1">กรุณาปรับเปลี่ยนวันที่ หรือตัวกรองประเภทเงินรับ</div>
                    </td>
                  </tr>
                ) : (
                  items.map((r, idx) => {
                    const rowNumber = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <tr
                        key={r.receipt_no}
                        onDoubleClick={() => handleOpenVoucher(r.receipt_no)}
                        className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group"
                        title="ดับเบิลคลิกเพื่อดูใบรับเงิน (CRM280P)"
                      >
                        <td className="py-2.5 px-3 text-center text-slate-500 font-mono">
                          {rowNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {r.receipt_no}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">
                          {r.receipt_date || "-"}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {r.order_no}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-600 dark:text-slate-400">
                          {r.order_date || "-"}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900 dark:text-white line-clamp-1">
                            {r.customer_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {r.customer_code} {r.telephone ? `• 📞 ${r.telephone}` : ""}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          <div className="line-clamp-1">{r.salesman_name}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                              r.receipt_type_code === "01"
                                ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                                : r.receipt_type_code === "02"
                                ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {r.receipt_type_name}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200 line-clamp-1">
                            {r.product_name || "-"}
                          </div>
                          {r.chassis_no && (
                            <div className="text-[10px] font-mono text-slate-500 line-clamp-1">
                              คัสซี: {r.chassis_no}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {r.is_approved ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>อนุมัติแล้ว</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              <Clock className="w-3 h-3" />
                              <span>ค้างส่งมอบ</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {r.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={() => handleOpenVoucher(r.receipt_no)}
                            className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded transition-colors"
                            title="ดูใบเสร็จรับเงิน (CRM280P)"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })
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
          <div className="flex items-center gap-4 text-slate-600 dark:text-slate-400">
            <div>
              <span>รวมหน้านี้ ({items.length} รายการ): </span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {currentPageTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>{" "}
              บาท
            </div>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <div>
              <span>รวมทั้งหมด: </span>
              <strong className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                {summary.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>{" "}
              บาท ({total.toLocaleString()} รายการ)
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
              onClick={() => loadReceipts(page - 1)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={page >= totalPages || loading}
              onClick={() => loadReceipts(page + 1)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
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

      {/* Advance Receipt Voucher Modal (CRM280P / CRM220P) */}
      {selectedReceiptNo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-xl">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    ใบรับเงินล่วงหน้า / ADVANCE RECEIPT (CRM280P)
                  </h3>
                  <div className="text-xs text-slate-500 font-mono">
                    เลขที่ใบรับเงิน: <strong className="text-blue-600">{selectedReceiptNo}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {voucherDetail && (
                  <button
                    onClick={() => handlePrintVoucher(voucherDetail)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ใบเสร็จ (CRM280P)</span>
                  </button>
                )}
                <button
                  onClick={handleCloseVoucher}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {voucherLoading || !voucherDetail ? (
                <div className="py-16 text-center text-slate-500">
                  <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <span>กำลังดึงข้อมูลใบเสร็จรับเงิน...</span>
                </div>
              ) : (
                <>
                  {/* Company & Branch Card */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-800/40 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {voucherDetail.company_name}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        สาขา: {voucherDetail.branch_name} ({voucherDetail.branch_code})
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">วันที่รับเงิน</div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                        {voucherDetail.receipt_date || "-"}
                      </div>
                    </div>
                  </div>

                  {/* Customer & Order 2-Column Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Customer Info */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center gap-1.5">
                        <User className="w-4 h-4 text-blue-600" />
                        <span>ข้อมูลลูกค้า</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">รหัสลูกค้า:</span>
                        <span className="col-span-2 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {voucherDetail.customer_code}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">ชื่อลูกค้า:</span>
                        <span className="col-span-2 font-medium text-slate-900 dark:text-white">
                          {voucherDetail.customer_name}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">เลขประจำตัว:</span>
                        <span className="col-span-2 font-mono text-slate-700 dark:text-slate-300">
                          {voucherDetail.id_card_no || "-"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">เบอร์โทรศัพท์:</span>
                        <span className="col-span-2 font-mono text-slate-700 dark:text-slate-300">
                          {voucherDetail.telephone || "-"}
                        </span>
                      </div>
                      {voucherDetail.customer_address1 && (
                        <div className="grid grid-cols-3 gap-1">
                          <span className="text-slate-500">ที่อยู่:</span>
                          <span className="col-span-2 text-slate-700 dark:text-slate-300">
                            {voucherDetail.customer_address1} {voucherDetail.customer_address2}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Order & Vehicle Info */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center gap-1.5">
                        <Car className="w-4 h-4 text-blue-600" />
                        <span>ข้อมูลการสั่งจองและรถยนต์</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">เลขที่ใบสั่งจอง:</span>
                        <span className="col-span-2 font-mono font-bold text-blue-600">
                          {voucherDetail.order_no}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">วันที่สั่งจอง:</span>
                        <span className="col-span-2 font-mono text-slate-700 dark:text-slate-300">
                          {voucherDetail.order_date || "-"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">รุ่นรถยนต์:</span>
                        <span className="col-span-2 font-medium text-slate-800 dark:text-slate-200">
                          {voucherDetail.product_name || voucherDetail.product_code || "-"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">เลขตัวถัง:</span>
                        <span className="col-span-2 font-mono text-slate-700 dark:text-slate-300">
                          {voucherDetail.chassis_no || "-"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">พนักงานขาย:</span>
                        <span className="col-span-2 text-slate-800 dark:text-slate-200">
                          {voucherDetail.salesman_name} ({voucherDetail.salesman_code || "-"})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Payment Breakdown Card */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="bg-slate-50/80 dark:bg-slate-800/80 px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800">
                      รายละเอียดการรับชำระเงิน
                    </div>
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 px-4">ประเภทเงินรับ</th>
                          <th className="py-2 px-4">วิธีการชำระ / เช็ค</th>
                          <th className="py-2 px-4">หมายเหตุ</th>
                          <th className="py-2 px-4 text-right">จำนวนเงิน (บาท)</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {voucherDetail.receipt_type_name}
                            </span>{" "}
                            <span className="text-slate-400">({voucherDetail.receipt_type_code})</span>
                          </td>
                          <td className="py-3 px-4">
                            {voucherDetail.bank_code ? (
                              <div>
                                <span className="font-medium">ธนาคาร: {voucherDetail.bank_code}</span>{" "}
                                <span>{voucherDetail.bank_name || ""}</span>
                                {voucherDetail.cheque_no && (
                                  <div className="font-mono text-slate-500">
                                    เลขที่เช็ค: {voucherDetail.cheque_no}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-600 dark:text-slate-400">เงินสด / เงินโอน</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                            {voucherDetail.remarks || "-"}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                            {voucherDetail.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Thai Baht text Total Box */}
                  <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                        จำนวนเงินเป็นตัวอักษร
                      </div>
                      <div className="font-bold text-emerald-900 dark:text-emerald-200 text-sm mt-0.5">
                        ( {bahtText(voucherDetail.amount)} )
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                        ยอดเงินสุทธิ
                      </div>
                      <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xl">
                        {voucherDetail.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{" "}
                        <span className="text-xs font-normal">บาท</span>
                      </div>
                    </div>
                  </div>

                  {/* 3 Signature Blocks */}
                  <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-center">
                    <div className="p-3 border border-slate-100 dark:border-slate-800 rounded-lg">
                      <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">ผู้รับเงิน / การเงิน</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">วันที่ ......./......./.......</div>
                    </div>

                    <div className="p-3 border border-slate-100 dark:border-slate-800 rounded-lg">
                      <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {voucherDetail.salesman_name}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">พนักงานขายผู้รับผิดชอบ</div>
                    </div>

                    <div className="p-3 border border-slate-100 dark:border-slate-800 rounded-lg">
                      <div className="h-10 border-b border-dashed border-slate-300 dark:border-slate-700 mb-2"></div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">ผู้จัดการ / ผู้มีอำนาจลงนาม</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">วันที่ ......./......./.......</div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/80 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                กด ESC เพื่อปิดหน้าต่าง
              </span>
              <div className="flex items-center gap-2">
                {voucherDetail && (
                  <button
                    onClick={() => handlePrintVoucher(voucherDetail)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm transition-colors"
                  >
                    <Printer className="w-4 h-4" />
                    <span>พิมพ์ใบเสร็จรับเงิน (CRM280P)</span>
                  </button>
                )}
                <button
                  onClick={handleCloseVoucher}
                  className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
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
