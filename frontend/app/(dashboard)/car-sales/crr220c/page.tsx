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
  Receipt,
  FileText,
  Building2,
  Calendar,
  CreditCard,
  Car,
  User,
  CheckCircle2,
  XCircle,
  Clock,
  Banknote,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  getCarDeposits,
  type CarDepositItem,
  type CarDepositFilterParams,
} from "@/lib/api"

const PAGE_SIZE = 10

// AS/400 TYP# Received Types (BIKCDE TR)
const RECEIPT_TYPES = [
  { code: "ALL", name: "ทั้งหมด (All Types)" },
  { code: "01", name: "01 — เงินจอง" },
  { code: "02", name: "02 — เงินดาวน์" },
  { code: "03", name: "03 — ค่าประกันภัย (เก็บจากลูกค้า)" },
  { code: "04", name: "04 — ค่าทะเบียน (เก็บจากลูกค้า)" },
  { code: "05", name: "05 — ค่างวดแรก" },
  { code: "14", name: "14 — ค่าประกันภัยชั้น 1" },
  { code: "15", name: "15 — ค่าแจ้งย้าย" },
  { code: "23", name: "23 — ค่าประกันภัยรถยนต์" },
  { code: "25", name: "25 — ค่าประดับยนต์" },
  { code: "27", name: "27 — ค่าล้างรถ" },
  { code: "97", name: "97 — ภาษีหัก ณ ที่จ่าย" },
  { code: "98", name: "98 — เงินมัดจำป้ายแดง" },
  { code: "AD", name: "AD — ส่วนลด CIG 26 MY" },
  { code: "A5", name: "A5 — หักส่วนลด(RIS)-ดาวน์(เก็บ)" },
  { code: "A6", name: "A6 — หักส่วนลด(RIS)-เกิน" },
  { code: "S1", name: "S1 — แคมเปญ-ลูกค้าเก่า" },
  { code: "S6", name: "S6 — แคมเปญ-EVENT SUPPORT" },
  { code: "S9", name: "S9 — แคมเปญ-บัตรกำนัล" },
  { code: "IJ", name: "IJ — 26MY P-UP SEGMENT SUPPORT" },
]

export default function CRR220CPage() {
  const router = useRouter()

  // ─── AS/400 Header Parameters (CRR22001 DSPF) ──────────────────────────
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [customerFrom, setCustomerFrom] = useState("")
  const [customerTo, setCustomerTo] = useState("")
  // SELECT: ALL = ทั้งหมด, 1 = รับเงิน (Deposit), 2 = ยกเลิก (Cancel)
  const [selectStatus, setSelectStatus] = useState<"ALL" | "1" | "2">("ALL")
  // TYP#: Receipt Type (BIKCDE TR)
  const [receiptType, setReceiptType] = useState("ALL")
  // PTPRT4: Payment Type (ALL, C = เงินสด, P = เช็ค/โอน)
  const [paymentType, setPaymentType] = useState("ALL")
  // REPORT: 1 = ภาษาไทย, 2 = English
  const [reportLang, setReportLang] = useState<"1" | "2">("1")
  const [searchQuery, setSearchQuery] = useState("")

  // ─── Data State ────────────────────────────────────────────────────────
  const [items, setItems] = useState<CarDepositItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // ─── Single Deposit Detail Modal ───────────────────────────────────────
  const [selectedDeposit, setSelectedDeposit] = useState<CarDepositItem | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  // ─── Fetch Data ────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params: CarDepositFilterParams = {
        company_code: companyCode,
        branch_code: branchCode,
        status: selectStatus !== "ALL" ? selectStatus : undefined,
        receipt_type: receiptType !== "ALL" ? receiptType : undefined,
        payment_type: paymentType !== "ALL" ? paymentType : undefined,
        customer_from: customerFrom.trim() || undefined,
        customer_to: customerTo.trim() || undefined,
        from_date: dateFrom.trim() || undefined,
        to_date: dateTo.trim() || undefined,
        search: searchQuery.trim() || undefined,
        limit: 500,
        page: 1,
      }

      const res = await getCarDeposits(params)
      setItems(res.items || [])
    } catch (err) {
      console.error("Error fetching CRR220 deposits data:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [
    companyCode,
    branchCode,
    selectStatus,
    receiptType,
    paymentType,
    customerFrom,
    customerTo,
    dateFrom,
    dateTo,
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
    selectStatus,
    receiptType,
    paymentType,
    customerFrom,
    customerTo,
    dateFrom,
    dateTo,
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

  // ─── Client-side Search & Sorting ──────────────────────────────────────
  const sortedItems = useMemo(() => {
    const arr = [...items]
    arr.sort((a, b) => {
      // Sort by deposit date desc, then receipt_no desc
      const dateA = a.deposit_date || 0
      const dateB = b.deposit_date || 0
      if (dateA !== dateB) return dateB - dateA
      return b.receipt_no - a.receipt_no
    })
    return arr
  }, [items])

  // ─── Pagination Calculations ───────────────────────────────────────────
  const totalRecords = sortedItems.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Totals
  const totalAmount = useMemo(() => {
    return sortedItems.reduce((acc, cur) => acc + (cur.deposit_amount || 0), 0)
  }, [sortedItems])

  // ─── Open Detail Modal ─────────────────────────────────────────────────
  const handleOpenDetail = (deposit: CarDepositItem) => {
    setSelectedDeposit(deposit)
    setDetailModalOpen(true)
  }

  // ─── Single Receipt Voucher Print (CRM221P) ─────────────────────────────
  const handlePrintReceipt = (deposit: CarDepositItem) => {
    const title = `ใบเสร็จรับเงินมัดจำ_CRM221P_${deposit.receipt_no}`
    const thaiWords = thaiBahtText(deposit.deposit_amount)
    const companyTitle =
      deposit.company_code === "88"
        ? "บริษัท อีซูซุระยอง จำกัด"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"
    const branchTitle =
      deposit.branch_code === "01" ? "สาขาปลวกแดง (00001)" : "สำนักงานใหญ่ (00000)"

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
              <span style="font-size: 14px; font-weight: 700; display: block;">ใบเสร็จรับเงินมัดจำ / รับแทน</span>
              <span style="font-size: 10.5px; color: #475569; font-family: monospace;">RECEIPT VOUCHER (CRM221P)</span>
            </div>
            <div style="margin-top: 6px; font-size: 12px; font-family: monospace;">
              <b>เลขที่:</b> <span style="font-size: 14px; font-weight: bold; color: #1d4ed8;">RY-${deposit.receipt_no}</span>
            </div>
            <div style="font-size: 11px; color: #475569;">
              <b>วันที่:</b> ${deposit.receipt_date_formatted || deposit.deposit_date_formatted || "-"}
            </div>
          </div>
        </div>

        <!-- Customer & Order Reference Info -->
        <div style="display: grid; grid-template-columns: 3fr 2fr; gap: 16px; margin-bottom: 16px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background-color: #f8fafc;">
          <div>
            <div style="margin-bottom: 4px;"><b>ได้รับเงินจาก:</b> <span style="font-size: 13px; font-weight: 600;">${deposit.customer_name}</span> (รหัส: ${deposit.customer_code})</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>ที่อยู่:</b> ${deposit.customer_address1 || deposit.customer_address2 || "-"}</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>โทรศัพท์:</b> ${deposit.customer_phone || "-"}</div>
            <div style="color: #334155;"><b>เลขประจำตัวผู้เสียภาษี:</b> ${deposit.customer_tax_id || "-"}</div>
          </div>
          <div style="border-left: 1px dashed #cbd5e1; padding-left: 14px;">
            <div style="margin-bottom: 4px;"><b>อ้างอิงใบสั่งจอง (C.O. No.):</b> <span style="font-family: monospace; font-weight: bold; color: #6d28d9;">${deposit.order_no || deposit.deposit_doc_no || "-"}</span></div>
            <div style="margin-bottom: 4px;"><b>วันที่สั่งจอง:</b> ${deposit.deposit_date_formatted || "-"}</div>
            <div style="margin-bottom: 4px;"><b>รุ่นรถ:</b> ${deposit.model_name || deposit.model_code || "-"} ${deposit.color_name ? `(สี: ${deposit.color_name})` : ""}</div>
            <div style="margin-bottom: 4px; font-family: monospace; font-size: 11px;"><b>เลขเครื่องยนต์:</b> ${deposit.engine_no || "-"}</div>
            <div style="font-family: monospace; font-size: 11px;"><b>เลขคัสซี:</b> ${deposit.chassis_no || "-"}</div>
          </div>
        </div>

        <!-- Line Items Table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8;">
              <th style="padding: 8px 10px; text-align: center; width: 45px; border-right: 1px solid #cbd5e1;">ลำดับ</th>
              <th style="padding: 8px 10px; text-align: left; border-right: 1px solid #cbd5e1;">รายการรับเงิน / คำอธิบาย</th>
              <th style="padding: 8px 10px; text-align: center; width: 120px; border-right: 1px solid #cbd5e1;">ประเภท</th>
              <th style="padding: 8px 10px; text-align: right; width: 140px;">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #e2e8f0; min-height: 80px;">
              <td style="padding: 12px 10px; text-align: center; vertical-align: top; border-right: 1px solid #cbd5e1;">1</td>
              <td style="padding: 12px 10px; vertical-align: top; border-right: 1px solid #cbd5e1;">
                <div style="font-weight: 600; font-size: 13px;">${deposit.receipt_type_name || "เงินมัดจำ/รับแทนล่วงหน้า"}</div>
                <div style="color: #475569; font-size: 11.5px; margin-top: 4px;">${deposit.narration || "-"}</div>
                ${deposit.salesman_name ? `<div style="color: #64748b; font-size: 11px; margin-top: 2px;">พนักงานขาย: ${deposit.salesman_name}</div>` : ""}
              </td>
              <td style="padding: 12px 10px; text-align: center; vertical-align: top; border-right: 1px solid #cbd5e1; font-family: monospace;">
                ${deposit.receipt_type || "TR"}
              </td>
              <td style="padding: 12px 10px; text-align: right; vertical-align: top; font-weight: bold; font-family: monospace; font-size: 13px;">
                ${formatCurrency(deposit.deposit_amount)}
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="background-color: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a;">
              <td colspan="2" style="padding: 8px 10px; font-weight: 600;">
                จำนวนเงินตัวอักษร: <span style="color: #1e3a8a; font-weight: bold;">(${thaiWords})</span>
              </td>
              <td style="padding: 8px 10px; text-align: right; font-weight: bold; border-right: 1px solid #cbd5e1;">
                รวมยอดเงินสุทธิ
              </td>
              <td style="padding: 8px 10px; text-align: right; font-weight: 700; font-size: 15px; color: #047857; font-family: monospace;">
                ${formatCurrency(deposit.deposit_amount)}
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- Payment Breakdown Box -->
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 14px; margin-bottom: 24px; font-size: 11.5px; background-color: #fafaf9;">
          <div style="display: flex; gap: 24px; align-items: center;">
            <div>
              <b>ชำระโดย:</b> 
              <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; background: #e2e8f0; font-weight: 600; margin-left: 4px;">
                ${deposit.payment_type_name || (deposit.payment_type === "C" ? "เงินสด (Cash)" : "เช็ค/โอนเงิน")}
              </span>
            </div>
            ${deposit.bank_name || deposit.bank_code ? `<div><b>ธนาคาร:</b> ${deposit.bank_name || deposit.bank_code}</div>` : ""}
            ${deposit.cheque_no ? `<div><b>เลขที่เช็ค:</b> <span style="font-family: monospace; font-weight: bold;">${deposit.cheque_no}</span></div>` : ""}
            ${deposit.due_date_formatted ? `<div><b>ลงวันที่เช็ค:</b> ${deposit.due_date_formatted}</div>` : ""}
          </div>
        </div>

        <!-- 3 Signature Blocks -->
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; text-align: center; font-size: 11px; margin-top: 36px;">
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 40px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${deposit.customer_name} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้ชำระเงิน</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 40px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${deposit.user_code || "ผู้รับเงิน"} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้รับเงิน / พนักงานการเงิน</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 40px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( .................................................... )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">สมุห์บัญชี / ผู้มีอำนาจลงนาม</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 24px; border-top: 1px dotted #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          <span>ISZLIB / CARSRC / CRM221PT — AS/400</span>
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

  // ─── Full Audit Report Print (CRR220PT) ──────────────────────────────────
  const handlePrintReport = () => {
    const title = `รายงานการรับเงินประจำวัน_CRR220_${new Date().toISOString().slice(0, 10)}`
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
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.25; font-size: 10.5px;">
        
        <!-- AS/400 Header Block (HDG1 - HDG4 in CRR220PT) -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
          <div style="font-family: monospace; font-size: 10.5px;">
            <div><b>Bicarsa - CRR220</b></div>
            <div>User I.D - SYSTEM</div>
            <div>Work Station - WS01</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 15px; font-weight: bold; letter-spacing: 0.5px;">Rayong Isuzu Sales Co., Ltd.</div>
            <div style="font-size: 13px; font-weight: bold; margin-top: 2px;">
              Listing Daily Received Transaction For Auditing (รายงานการรับเงินประจำวัน)
            </div>
            <div style="font-size: 11px; color: #334155; margin-top: 1px;">
              As Date: <b>${dateFrom || "01/01/26"}</b> - <b>${dateTo || "31/12/26"}</b>
            </div>
          </div>
          <div style="text-align: right; font-family: monospace; font-size: 10.5px;">
            <div>Proc.Date: ${new Date().toLocaleDateString("th-TH")}</div>
            <div>Time: ${new Date().toLocaleTimeString("th-TH")}</div>
            <div>Page: 1 / 1</div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8; padding: 4px 0; margin-bottom: 8px; font-size: 11px;">
          <div><b>Company:</b> ${companyCode} ${companyTitle}</div>
          <div><b>Branch:</b> ${branchCode} ${branchTitle}</div>
          <div><b>Received Type:</b> ${receiptType}</div>
          <div><b>Payment Type:</b> ${paymentType}</div>
        </div>

        <!-- Table Columns matching CRR220PT (DTL1) -->
        <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-bottom: 1.5px solid #475569;">
              <th style="padding: 4px 5px; text-align: left; width: 65px;">Recpt. No.</th>
              <th style="padding: 4px 5px; text-align: center; width: 55px;">Date</th>
              <th style="padding: 4px 5px; text-align: left; width: 55px;">Cust. No.</th>
              <th style="padding: 4px 5px; text-align: left; width: 160px;">Customer Name</th>
              <th style="padding: 4px 5px; text-align: left; width: 75px;">Model / Engine</th>
              <th style="padding: 4px 5px; text-align: center; width: 55px;">Pay Type</th>
              <th style="padding: 4px 5px; text-align: left; width: 120px;">Type / Description</th>
              <th style="padding: 4px 5px; text-align: left; width: 85px;">Cheque / Bank</th>
              <th style="padding: 4px 5px; text-align: center; width: 65px;">Refer C.O.</th>
              <th style="padding: 4px 5px; text-align: left; width: 120px;">Narration</th>
              <th style="padding: 4px 5px; text-align: right; width: 85px;">Amount (Bht)</th>
            </tr>
          </thead>
          <tbody>
            ${sortedItems
              .map(
                (item, idx) => `
                <tr style="border-bottom: 1px solid #e2e8f0; ${idx % 2 === 1 ? "background-color: #f8fafc;" : ""}">
                  <td style="padding: 3px 5px; font-family: monospace; font-weight: bold; color: #1e3a8a;">${item.receipt_no}</td>
                  <td style="padding: 3px 5px; text-align: center; font-family: monospace;">${item.receipt_date_formatted || item.deposit_date_formatted || "-"}</td>
                  <td style="padding: 3px 5px; font-family: monospace;">${item.customer_code}</td>
                  <td style="padding: 3px 5px; font-weight: 500;">${item.customer_name}</td>
                  <td style="padding: 3px 5px; font-family: monospace; font-size: 9.5px;">${item.model_name || item.model_code || "-"}${item.engine_no ? `<br/><span style="color:#64748b;">${item.engine_no}</span>` : ""}</td>
                  <td style="padding: 3px 5px; text-align: center;">${item.payment_type === "C" ? "เงินสด" : "เช็ค/โอน"}</td>
                  <td style="padding: 3px 5px;">${item.receipt_type_name || item.receipt_type || "-"}</td>
                  <td style="padding: 3px 5px; font-size: 9.5px;">${item.bank_name ? `${item.bank_name}<br/>` : ""}${item.cheque_no ? `<span style="font-family:monospace;font-weight:600;">${item.cheque_no}</span>` : "-"}</td>
                  <td style="padding: 3px 5px; text-align: center; font-family: monospace; color: #6d28d9; font-weight: bold;">${item.order_no || item.deposit_doc_no || "-"}</td>
                  <td style="padding: 3px 5px; font-size: 9.5px; color: #475569;">${item.narration || "-"}</td>
                  <td style="padding: 3px 5px; text-align: right; font-family: monospace; font-weight: bold; color: #047857;">${formatCurrency(item.deposit_amount)}</td>
                </tr>
              `
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr style="background-color: #f1f5f9; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-weight: bold;">
              <td colspan="4" style="padding: 6px 5px; text-align: left;">
                รวมทั้งสิ้น: <b>${sortedItems.length} รายการ</b>
              </td>
              <td colspan="6" style="padding: 6px 5px; text-align: right;">
                ยอดรวมเงินมัดจำทั้งสิ้น (Total Grand Amount):
              </td>
              <td style="padding: 6px 5px; text-align: right; font-family: monospace; font-size: 12px; color: #047857;">
                ${formatCurrency(totalAmount)}
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- 4-Block Signatures (Standard AS/400 Audit Report) -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center; margin-top: 36px; font-size: 10.5px;">
          <div>
            <div style="border-bottom: 1px solid #475569; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 500;">ผู้จัดทำ</p>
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
            <p style="margin: 0; font-weight: 500;">ผู้จัดการทั่วไป</p>
            <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 18px; text-align: left; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          *** End Of Report (CRR220PT) — Listing Daily Received Transaction For Auditing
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

  // ─── Export to Excel ───────────────────────────────────────────────────
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRR220C",
      reportTitle: "รายงานการรับเงินประจำวันเพื่อการตรวจสอบ (Daily Received Transaction)",
      params: {
        "บริษัท": companyCode === "99" ? "99 — บ.ระยองอีซูซุเซลส์ จก." : companyCode === "88" ? "88 — บ.อีซูซุระยอง จก." : "ทั้งหมด",
        "สาขา": branchCode === "00" ? "00 — สำนักงานใหญ่" : branchCode === "01" ? "01 — สาขาปลวกแดง" : "ทั้งหมด",
        "ช่วงวันที่ทำรายการ": dateFrom && dateTo ? `${dateFrom} ถึง ${dateTo}` : dateFrom ? `ตั้งแต่ ${dateFrom}` : "ทั้งหมด",
        "รหัสลูกค้า": customerFrom || customerTo ? `${customerFrom || "-"} ถึง ${customerTo || "-"}` : "ทั้งหมด",
        "สถานะการรับเงิน": selectStatus === "ALL" ? "ทั้งหมด" : selectStatus === "1" ? "รับเงินมัดจำ" : "ยกเลิก",
        "ประเภทการรับเงิน": receiptType !== "ALL" ? receiptType : "ทั้งหมด",
        "วิธีการชำระ": paymentType === "ALL" ? "ทั้งหมด" : paymentType === "C" ? "เงินสด" : "เช็ค/โอน",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ใบรับเงิน",
        "วันที่รับเงิน",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "ประเภทการรับเงิน",
        "วิธีชำระ",
        "ธนาคาร",
        "เลขที่เช็ค",
        "ใบสั่งจองอ้างอิง",
        "รุ่นรถ",
        "เลขเครื่องยนต์",
        "เลขตัวถัง/คัสซี",
        "คำอธิบาย / บันทึก",
        "จำนวนเงิน (บาท)",
        "สถานะ",
      ],
      rows: sortedItems.map((item, index) => [
        index + 1,
        item.receipt_no,
        item.receipt_date_formatted || item.deposit_date_formatted || "-",
        item.customer_code,
        item.customer_name,
        item.receipt_type_name || item.receipt_type || "-",
        item.payment_type === "C" ? "เงินสด" : "เช็ค/โอน",
        item.bank_name || item.bank_code || "-",
        item.cheque_no || "-",
        item.order_no || item.deposit_doc_no || "-",
        item.model_name || item.model_code || "-",
        item.engine_no || "-",
        item.chassis_no || "-",
        item.narration || "-",
        item.deposit_amount,
        item.status === "C" ? "ยกเลิก" : "ปกติ",
      ]),
      summary: {
        "จำนวนรายการทั้งหมด": `${sortedItems.length} รายการ`,
        "ยอดรวมเงินมัดจำทั้งสิ้น": `${formatCurrency(totalAmount)} บาท`,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* ─── Header Banner ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <Badge className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
            CRR220C
          </Badge>
          <div>
            <h1 className="font-bold text-base text-slate-900 dark:text-slate-100 leading-tight">
              รายงานการรับเงินประจำวันเพื่อการตรวจสอบ / รายงานเงินรับแทนล่วงหน้า และมัดจำ
            </h1>
            <p className="text-[11px] text-slate-500 font-mono">
              ISZLIB / CARSRC / CRR220 — BIKRT4
            </p>
          </div>
          <Badge
            variant="secondary"
            className="text-[11px] font-mono bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 ml-2"
          >
            {sortedItems.length} รายการ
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

      {/* ─── Filter Bar matching AS/400 CRR22001 DSPF ────────────────────── */}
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

          {/* Transaction Date From */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              วันที่ทำรายการ จาก
            </label>
            <AS400DatePicker
              value={dateFrom}
              onChange={setDateFrom}
              className="h-8 text-xs"
            />
          </div>

          {/* Transaction Date To */}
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

          {/* Received Type (TYP#) */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ประเภทการรับเงิน
            </label>
            <select
              value={receiptType}
              onChange={(e) => setReceiptType(e.target.value)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              {RECEIPT_TYPES.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Type */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              วิธีการชำระ
            </label>
            <select
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="ALL">ทั้งหมด (All Methods)</option>
              <option value="C">C — เงินสด (Cash)</option>
              <option value="P">P — เช็ค / โอนเงิน (Cheque / Transfer)</option>
            </select>
          </div>
        </div>

        {/* Second Row: Customer range, Status, Search */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 mt-2.5 items-end">
          {/* Customer Code From */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              รหัสลูกค้า จาก
            </label>
            <Input
              value={customerFrom}
              onChange={(e) => setCustomerFrom(e.target.value)}
              maxLength={7}
              className="h-8 text-xs font-mono uppercase"
            />
          </div>

          {/* Customer Code To */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ถึงรหัสลูกค้า
            </label>
            <Input
              value={customerTo}
              onChange={(e) => setCustomerTo(e.target.value)}
              maxLength={7}
              className="h-8 text-xs font-mono uppercase"
            />
          </div>

          {/* Received By / Status (SELECT) */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              สถานะการรับเงิน
            </label>
            <select
              value={selectStatus}
              onChange={(e) => setSelectStatus(e.target.value as any)}
              className="w-full h-8 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-medium"
            >
              <option value="ALL">ทั้งหมด (All)</option>
              <option value="1">1 — รับเงินมัดจำ (Deposit)</option>
              <option value="2">2 — ยกเลิกมัดจำ (Cancel)</option>
            </select>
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
            </select>
          </div>

          {/* Search Input */}
          <div className="xl:col-span-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 block">
              ค้นหาด่วน (เลขที่ใบเสร็จ / ลูกค้า / เช็ค / ใบสั่งซื้อ)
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
                <TableHead className="w-24 font-bold text-slate-700 dark:text-slate-200">
                  เลขที่ใบรับเงิน
                </TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700 dark:text-slate-200">
                  วันที่รับเงิน
                </TableHead>
                <TableHead className="w-20 font-bold text-slate-700 dark:text-slate-200">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="min-w-[180px] font-bold text-slate-700 dark:text-slate-200">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="w-36 font-bold text-slate-700 dark:text-slate-200">
                  ประเภทการรับเงิน
                </TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200">
                  วิธีชำระ
                </TableHead>
                <TableHead className="w-40 font-bold text-slate-700 dark:text-slate-200">
                  ธนาคาร / เลขที่เช็ค
                </TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200">
                  ใบสั่งจองอ้างอิง
                </TableHead>
                <TableHead className="w-32 font-bold text-slate-700 dark:text-slate-200">
                  รุ่นรถ / คัสซี
                </TableHead>
                <TableHead className="min-w-[140px] font-bold text-slate-700 dark:text-slate-200">
                  คำอธิบาย / บันทึก
                </TableHead>
                <TableHead className="w-28 text-right font-bold text-slate-700 dark:text-slate-200">
                  จำนวนเงิน (บาท)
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
                  <TableCell colSpan={13} className="h-48 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                      <span className="text-xs">กำลังโหลดข้อมูลการรับเงิน (BIKRT4)...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-48 text-center text-slate-500 text-xs">
                    ไม่พบข้อมูลการรับเงินตามเงื่อนไขที่ระบุ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, index) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + index
                  const isSelected = selectedRowIndex === globalIdx

                  return (
                    <TableRow
                      key={`${item.receipt_no}-${item.deposit_doc_no}-${index}`}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenDetail(item)}
                      className={cn(
                        "cursor-pointer text-xs transition-colors hover:bg-blue-50/60 dark:hover:bg-blue-950/30",
                        isSelected && "bg-blue-100/70 dark:bg-blue-900/40"
                      )}
                      title="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์ใบรับเงิน"
                    >
                      {/* Receipt No */}
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {item.receipt_no}
                      </TableCell>

                      {/* Receipt Date */}
                      <TableCell className="text-center font-mono text-[11.5px]">
                        {item.receipt_date_formatted || item.deposit_date_formatted || "-"}
                      </TableCell>

                      {/* Customer Code */}
                      <TableCell className="font-mono text-slate-600 dark:text-slate-300">
                        {item.customer_code}
                      </TableCell>

                      {/* Customer Name */}
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                        {item.customer_name}
                      </TableCell>

                      {/* Receipt Type */}
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="font-normal text-[11px] bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {item.receipt_type_name || item.receipt_type || "-"}
                        </Badge>
                      </TableCell>

                      {/* Payment Method */}
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10.5px] px-1.5 py-0",
                            item.payment_type === "C"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "border-blue-300 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                          )}
                        >
                          {item.payment_type === "C" ? "เงินสด" : "เช็ค/โอน"}
                        </Badge>
                      </TableCell>

                      {/* Bank / Cheque */}
                      <TableCell className="text-[11px] text-slate-600 dark:text-slate-400">
                        {item.bank_name ? (
                          <div className="truncate max-w-[150px] font-medium" title={item.bank_name}>
                            {item.bank_name}
                          </div>
                        ) : null}
                        {item.cheque_no ? (
                          <div className="font-mono text-slate-700 dark:text-slate-300">
                            เช็ค: {item.cheque_no}
                          </div>
                        ) : null}
                        {!item.bank_name && !item.cheque_no && "-"}
                      </TableCell>

                      {/* Order No */}
                      <TableCell className="text-center font-mono font-bold text-purple-700 dark:text-purple-400">
                        {item.order_no || item.deposit_doc_no || "-"}
                      </TableCell>

                      {/* Vehicle Info */}
                      <TableCell className="text-[11px]">
                        {item.model_name || item.model_code ? (
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[120px]" title={item.model_name || item.model_code}>
                            {item.model_name || item.model_code}
                          </div>
                        ) : null}
                        {item.chassis_no ? (
                          <div className="font-mono text-[10px] text-slate-500 truncate max-w-[120px]" title={item.chassis_no}>
                            {item.chassis_no}
                          </div>
                        ) : null}
                        {!item.model_name && !item.model_code && !item.chassis_no && "-"}
                      </TableCell>

                      {/* Narration */}
                      <TableCell className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[160px]" title={item.narration}>
                        {item.narration || "-"}
                      </TableCell>

                      {/* Amount */}
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.deposit_amount)}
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
                          title="ดูรายละเอียดใบรับเงิน"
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

      {/* ─── Detail Modal (View & Print Single Receipt) ─────────────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-blue-600" />
                ใบเสร็จรับเงินมัดจำ / รับแทนล่วงหน้า เลขที่ {selectedDeposit?.receipt_no}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                ISZLIB / CARSRC / CRM221 — BIKRT4
              </p>
            </div>
            {selectedDeposit && (
              <Button
                size="sm"
                onClick={() => handlePrintReceipt(selectedDeposit)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 mr-4 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบรับเงิน (CRM221P)
              </Button>
            )}
          </DialogHeader>

          {selectedDeposit && (
            <div className="py-2 space-y-4 max-h-[70vh] overflow-y-auto pr-1 text-xs">
              {/* Document & Company Info */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบรับเงิน:</span>
                  <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-400">
                    {selectedDeposit.receipt_no}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่รับเงิน:</span>
                  <span className="font-mono font-medium">
                    {selectedDeposit.receipt_date_formatted || selectedDeposit.deposit_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">ใบสั่งจองอ้างอิง:</span>
                  <span className="font-mono font-bold text-purple-700 dark:text-purple-400">
                    {selectedDeposit.order_no || selectedDeposit.deposit_doc_no || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ใบสั่งจอง:</span>
                  <span className="font-mono">
                    {selectedDeposit.deposit_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">บริษัท:</span>
                  <span className="font-medium">
                    {selectedDeposit.company_code === "88" ? "88 — บ.อีซูซุระยอง จก." : "99 — บ.ระยองอีซูซุเซลส์ จก."}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">สาขา:</span>
                  <span className="font-medium">
                    {selectedDeposit.branch_code === "01" ? "01 — สาขาปลวกแดง" : "00 — สำนักงานใหญ่"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">แผนก:</span>
                  <span className="font-mono font-medium">
                    {selectedDeposit.department_code || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">ผู้บันทึก:</span>
                  <span className="font-mono">
                    {selectedDeposit.user_code || "SYSTEM"}
                  </span>
                </div>
              </div>

              {/* Customer Information */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  ข้อมูลลูกค้า
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">รหัสลูกค้า:</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                      {selectedDeposit.customer_code}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ชื่อลูกค้า:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedDeposit.customer_name}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ที่อยู่:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedDeposit.customer_address1 || selectedDeposit.customer_address2 || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เบอร์โทรศัพท์:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {selectedDeposit.customer_phone || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เลขประจำตัวผู้เสียภาษี:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {selectedDeposit.customer_tax_id || "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Vehicle Specifications */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-purple-600" />
                  ข้อมูลรถยนต์อ้างอิง
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">รุ่นรถยนต์:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedDeposit.model_name || selectedDeposit.model_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">สีรถยนต์:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedDeposit.color_name || selectedDeposit.color_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">พนักงานขาย:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedDeposit.salesman_name || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เลขเครื่องยนต์:</span>
                    <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                      {selectedDeposit.engine_no || "-"}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">เลขตัวถัง (คัสซี):</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedDeposit.chassis_no || "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Details */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                  การชำระเงินและจำนวนเงิน
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">ประเภทการรับเงิน:</span>
                    <Badge variant="secondary" className="font-normal mt-0.5">
                      {selectedDeposit.receipt_type_name || selectedDeposit.receipt_type || "-"}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">วิธีการชำระ:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedDeposit.payment_type_name || (selectedDeposit.payment_type === "C" ? "เงินสด" : "เช็ค/โอน")}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">สถานะ:</span>
                    {selectedDeposit.status === "C" ? (
                      <Badge variant="destructive" className="mt-0.5">
                        ยกเลิก
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 mt-0.5">
                        ปกติ
                      </Badge>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ธนาคาร:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedDeposit.bank_name || selectedDeposit.bank_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เลขที่เช็ค:</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                      {selectedDeposit.cheque_no || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">วันครบกำหนดเช็ค:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {selectedDeposit.due_date_formatted || "-"}
                    </span>
                  </div>
                  <div className="md:col-span-3">
                    <span className="text-slate-500 block text-[11px]">คำอธิบาย / บันทึกช่วยจำ:</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {selectedDeposit.narration || "-"}
                    </span>
                  </div>
                </div>

                {/* Amount Highlight */}
                <div className="mt-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-emerald-800 dark:text-emerald-300 font-medium text-xs block">
                      ยอดเงินรับสุทธิ (Net Amount):
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                      ({thaiBahtText(selectedDeposit.deposit_amount)})
                    </span>
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedDeposit.deposit_amount)} บาท
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between">
            {selectedDeposit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePrintReceipt(selectedDeposit)}
                className="text-xs text-blue-700 border-blue-300 hover:bg-blue-50"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบรับเงิน (CRM221P)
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
            รวมทั้งสิ้น:{" "}
            <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
              {totalRecords.toLocaleString()}
            </span>{" "}
            รายการ
          </div>
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <div className="text-slate-600 dark:text-slate-400">
            ยอดเงินมัดจำรวม:{" "}
            <span className="font-bold font-mono text-emerald-700 dark:text-emerald-400 text-sm">
              {formatCurrency(totalAmount)}
            </span>{" "}
            บาท
          </div>
        </div>

        {/* Center: Pagination Controls (10 Rows Standard) */}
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
            title="พิมพ์รายงานการรับเงินประจำวัน (F8)"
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
