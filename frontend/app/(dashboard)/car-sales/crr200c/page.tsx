"use client"

import { useState } from "react"
import { CarSalesReportView } from "../components/CarSalesReportView"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Printer, Car, User, CreditCard, Gift, FileText, CheckCircle2, Clock, Tag } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"

export default function CRR200CPage() {
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // ─── Double Click Handler to View Campaign Detail & Enable Print ─────────
  const handleRowDoubleClick = async (row: any) => {
    setSelectedOrder(row)
    setDetailModalOpen(true)
    setLoadingDetail(true)
    try {
      const res = await fetch(`/api/v1/car/sales-summary/${row.order_no}`)
      if (res.ok) {
        const fullData = await res.json()
        setSelectedOrder((prev: any) => ({ ...prev, ...fullData }))
      }
    } catch (err) {
      console.error("Error fetching campaign order detail:", err)
    } finally {
      setLoadingDetail(false)
    }
  }

  // ─── Campaign & Car Sales Voucher Print (CRR200P / CRR200PT Layout) ──────
  const handlePrintVoucher = (order: any) => {
    const title = `ใบสรุปสถานะแคมเปญและการขาย_${order.order_no}`
    const thaiWords = thaiBahtText(order.net_amount || 0)
    const companyTitle =
      order.company_code === "88"
        ? "บริษัท อีซูซุระยอง จำกัด"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"
    const branchTitle =
      order.branch_code === "01" ? "สาขาปลวกแดง (00001)" : "สำนักงานใหญ่ (00000)"

    const campaigns = order.accessories || []
    const totalCampaignAmount = campaigns.reduce((sum: number, c: any) => sum + (c.net_amount || c.total_amount || 0), 0)

    const html = `
      <div style="font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.4; padding: 24px; max-width: 800px; margin: 0 auto;">
        
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
          <div>
            <h1 style="font-size: 20px; font-weight: 700; margin: 0 0 4px 0; color: #0f172a;">${companyTitle}</h1>
            <p style="font-size: 13px; margin: 0; color: #334155;">
              ${branchTitle} | ศูนย์บริการและโชว์รูมมาตรฐานอีซูซุ
            </p>
            <p style="font-size: 11px; margin: 2px 0 0 0; color: #64748b;">
              99 หมู่ 3 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000 โทร. 038-611234
            </p>
          </div>
          <div style="text-align: right;">
            <div style="display: inline-block; border: 1.5px solid #0f172a; padding: 6px 14px; text-align: center; border-radius: 4px;">
              <span style="font-size: 14px; font-weight: 700; display: block;">ใบสรุปสถานะแคมเปญและการขายรถยนต์</span>
              <span style="font-size: 10.5px; color: #475569; font-family: monospace;">CAMPAIGN OUTSTANDING VOUCHER (CRR200)</span>
            </div>
            <div style="margin-top: 6px; font-size: 12px; font-family: monospace;">
              <b>เลขที่ใบขอซื้อ (C.O.):</b> <span style="font-size: 14px; font-weight: bold; color: #6d28d9;">${order.order_no}</span>
            </div>
            ${order.invoice_no ? `
              <div style="font-size: 11.5px; font-family: monospace; color: #1e3a8a;">
                <b>เลขที่ใบกำกับ:</b> RY-${order.invoice_no}
              </div>
            ` : ""}
            <div style="font-size: 11px; color: #475569;">
              <b>วันที่ขอซื้อ:</b> ${order.order_date_formatted || "-"}
            </div>
          </div>
        </div>

        <!-- Customer & Order Meta Box -->
        <div style="display: grid; grid-template-columns: 3fr 2fr; gap: 16px; margin-bottom: 16px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background-color: #f8fafc;">
          <div>
            <div style="margin-bottom: 4px;"><b>ชื่อลูกค้า / ผู้ขอซื้อ:</b> <span style="font-size: 13px; font-weight: 600;">${order.customer_name}</span> (รหัส: ${order.customer_code})</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>ที่อยู่:</b> ${order.customer_address1 || order.customer_address2 || "99 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000"}</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>เบอร์โทรศัพท์:</b> ${order.customer_phone || "-"}</div>
            <div style="color: #334155;"><b>เลขประจำตัวผู้เสียภาษี:</b> ${order.customer_tax_id || "-"}</div>
          </div>
          <div style="border-left: 1px dashed #cbd5e1; padding-left: 14px;">
            <div style="margin-bottom: 4px;"><b>พนักงานขาย:</b> ${order.salesman_name || order.salesman_code || "-"}</div>
            <div style="margin-bottom: 4px;"><b>การชำระเงิน / ไฟแนนซ์:</b> <span style="font-weight: 600; color: #1e3a8a;">${order.finance_name || order.finance_code || "ซื้อสด"}</span></div>
            <div style="margin-bottom: 4px;"><b>สาขาบริการ:</b> ${branchTitle}</div>
            <div style="color: #334155;"><b>สถานะเอกสาร:</b> ${order.is_approved ? "<span style='color: #16a34a; font-weight: 600;'>อนุมัติแล้ว</span>" : "<span style='color: #d97706; font-weight: 600;'>รออนุมัติ</span>"}</div>
          </div>
        </div>

        <!-- Vehicle Details Box -->
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 16px; font-size: 12px; background-color: #fafaf9;">
          <h3 style="font-size: 13px; font-weight: 700; margin: 0 0 8px 0; color: #3b0764; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            ข้อมูลรถยนต์และรายละเอียดการขาย
          </h3>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
            <div><b>รุ่นรถยนต์:</b> ${order.model_name || order.model_code || "-"}</div>
            <div><b>สีรถยนต์:</b> ${order.color_name || order.color_code || "-"}</div>
            <div><b>ประเภทการขาย:</b> ${order.finance_code ? "เช่าซื้อ / ไฟแนนซ์" : "ขายสด"}</div>
            <div><b>เลขเครื่องยนต์:</b> <span style="font-family: monospace; font-weight: 600;">${order.engine_no || "-"}</span></div>
            <div style="grid-column: span 2;"><b>เลขตัวถัง (คัสซี):</b> <span style="font-family: monospace; font-weight: bold; color: #1e3a8a;">${order.chassis_no || "-"}</span></div>
          </div>
        </div>

        <!-- Campaign Line Items Table (AS/400 CRR200PT DTL11/DTL12) -->
        <div style="margin-bottom: 16px;">
          <h3 style="font-size: 13px; font-weight: 700; margin: 0 0 8px 0; color: #1e293b; display: flex; justify-content: space-between;">
            <span>รายการแคมเปญและของแถม (Campaign Outstanding Items)</span>
            <span style="font-weight: normal; font-size: 11px; color: #64748b;">${campaigns.length} รายการ</span>
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
            <thead>
              <tr style="background-color: #f1f5f9; border-top: 1.5px solid #475569; border-bottom: 1.5px solid #475569;">
                <th style="padding: 5px 6px; text-align: center; width: 40px;">ลำดับ</th>
                <th style="padding: 5px 6px; text-align: left; width: 140px;">รหัสแคมเปญ (Campaign Code)</th>
                <th style="padding: 5px 6px; text-align: left;">รายละเอียดแคมเปญ (Description)</th>
                <th style="padding: 5px 6px; text-align: center; width: 60px;">จำนวน</th>
                <th style="padding: 5px 6px; text-align: right; width: 90px;">ราคา/หน่วย</th>
                <th style="padding: 5px 6px; text-align: right; width: 110px;">ยอดเงิน (บาท)</th>
              </tr>
            </thead>
            <tbody>
              ${campaigns.length === 0 ? `
                <tr>
                  <td colspan="6" style="padding: 12px; text-align: center; color: #94a3b8;">
                    ไม่มีรายการแคมเปญคงค้างสำหรับใบขอซื้อนี้
                  </td>
                </tr>
              ` : campaigns.map((c: any, idx: number) => `
                <tr style="border-bottom: 1px solid #e2e8f0;">
                  <td style="padding: 5px 6px; text-align: center; font-family: monospace;">${idx + 1}</td>
                  <td style="padding: 5px 6px; font-family: monospace; font-weight: 600; color: #6d28d9;">${c.accessory_code || c.item_name}</td>
                  <td style="padding: 5px 6px;">${c.accessory_name || c.item_name || "-"}</td>
                  <td style="padding: 5px 6px; text-align: center; font-family: monospace;">${c.quantity}</td>
                  <td style="padding: 5px 6px; text-align: right; font-family: monospace;">${formatCurrency(c.unit_price)}</td>
                  <td style="padding: 5px 6px; text-align: right; font-family: monospace; font-weight: 600;">${formatCurrency(c.net_amount || c.total_amount || 0)}</td>
                </tr>
              `).join("")}
            </tbody>
            ${campaigns.length > 0 ? `
              <tfoot>
                <tr style="background-color: #f8fafc; border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; font-weight: bold;">
                  <td colspan="5" style="padding: 6px; text-align: right;">รวมมูลค่าแคมเปญทั้งสิ้น (Total Campaign):</td>
                  <td style="padding: 6px; text-align: right; font-family: monospace; font-size: 13px; color: #047857;">${formatCurrency(totalCampaignAmount)}</td>
                </tr>
              </tfoot>
            ` : ""}
          </table>
        </div>

        <!-- Financial Summary Breakdown Table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8;">
              <th style="padding: 6px 10px; text-align: left;">รายการสรุปการขาย</th>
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
            ${order.finance_amount > 0 ? `
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">ยอดจัดเช่าซื้อไฟแนนซ์ (Finance Amount)</td>
                <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(order.finance_amount)}</td>
              </tr>
            ` : ""}
            ${order.discount_amount > 0 ? `
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">ส่วนลดพิเศษ / ซัพดาวน์ (Discount / Support Down)</td>
                <td style="padding: 6px 10px; text-align: right; font-family: monospace; color: #dc2626;">-${formatCurrency(order.discount_amount)}</td>
              </tr>
            ` : ""}
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px;">ภาษีมูลค่าเพิ่ม (VAT 7%)</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(order.tax_amount || 0)}</td>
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

        <!-- 4 Signature Blocks -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; text-align: center; font-size: 11px; margin-top: 36px;">
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${order.customer_name} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ลูกค้า / ผู้ขอซื้อรถยนต์</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${order.salesman_name || order.user_code || "พนักงานขาย"} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้จัดทำเอกสาร / พนักงานขาย</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( สมุห์บัญชี / การเงิน )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้ตรวจสอบแคมเปญ</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ผู้จัดการฝ่ายขาย )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้อนุมัติเอกสาร</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 24px; border-top: 1px dotted #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          <span>ISZLIB / CARSRC / CRR200 — AS/400 BIKOM5</span>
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

  return (
    <>
      <CarSalesReportView
        reportCode="CRR200C"
        reportTitle="รายงานสถานะแคมเปญคงค้าง (Outstanding Campaign Status)"
        as400Source="ISZLIB/CARSRC — BIKOM5"
        endpoint="/api/v1/car/orders"
        columns={[
          { header: "เลขที่ขอซื้อ", key: "order_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
          { header: "วันที่ขอซื้อ", key: "order_date", width: "w-24", align: "center", format: "date" },
          { header: "รหัสลูกค้า", key: "customer_code", width: "w-28", format: "text", className: "font-mono" },
          { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium text-slate-900 dark:text-slate-100" },
          { header: "รุ่นรถ", key: "model_code", width: "w-28", format: "text", className: "font-mono" },
          { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
          { header: "ยอดเงินสุทธิ (บาท)", key: "net_amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
          { header: "สถานะ", key: "is_approved", width: "w-24", align: "center", format: "status" },
        ]}
        filterOptions={[
          {
            label: "บริษัท",
            key: "company_code",
            options: [
              { label: "99 — บ.ระยองอีซูซุเซลส์ จก.", value: "99" },
              { label: "88 — บ.อีซูซุระยอง จก.", value: "88" },
              { label: "ทั้งหมด (All)", value: "ALL" },
            ],
          },
          {
            label: "สาขา",
            key: "branch_code",
            options: [
              { label: "ทั้งหมดทุกสาขา", value: "ALL" },
              { label: "00 — สำนักงานใหญ่", value: "00" },
              { label: "01 — สาขาปลวกแดง", value: "01" },
            ],
          },
          {
            label: "สถานะอนุมัติ",
            key: "approval_status",
            options: [
              { label: "ทั้งหมด", value: "ALL" },
              { label: "อนุมัติแล้ว", value: "Y" },
              { label: "รออนุมัติ", value: "N" },
            ],
          },
        ]}
        defaultFilters={{ company_code: "99", branch_code: "ALL" }}
        amountKey="net_amount"
        sortKey="order_no"
        onRowDoubleClick={handleRowDoubleClick}
        rowTooltip="ดับเบิลคลิกเพื่อดูรายละเอียดแคมเปญและสั่งพิมพ์เอกสาร"
      />

      {/* ─── Detail Modal (View & Print Campaign Voucher — Image 2 Gold Standard) ─── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Car className="w-5 h-5 text-blue-600" />
                รายละเอียดสถานะแคมเปญและการขาย — ใบขอซื้อเลขที่ {selectedOrder?.order_no}
                {selectedOrder?.invoice_no && (
                  <span className="text-sm font-normal text-slate-500">
                    (ใบกำกับ RY-{selectedOrder.invoice_no})
                  </span>
                )}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                ISZLIB / CARSRC / CRR200 — BIKOM5
              </p>
            </div>
            {selectedOrder && (
              <Button
                size="sm"
                onClick={() => handlePrintVoucher(selectedOrder)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 mr-4 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบสรุปแคมเปญ (CRR200P)
              </Button>
            )}
          </DialogHeader>

          {selectedOrder && (
            <div className="py-2 space-y-4 max-h-[72vh] overflow-y-auto pr-1 text-xs">
              {/* Header Box (Matching Image 2) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบขอซื้อ (C/O No.):</span>
                  <span className="font-mono font-bold text-sm text-purple-700 dark:text-purple-400">
                    {selectedOrder.order_no}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ขอซื้อ:</span>
                  <span className="font-mono font-medium">
                    {selectedOrder.order_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบกำกับภาษี:</span>
                  <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-400">
                    {selectedOrder.invoice_no ? `RY-${selectedOrder.invoice_no}` : "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ออกใบกำกับ:</span>
                  <span className="font-mono font-medium">
                    {selectedOrder.invoice_date_formatted || "-"}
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
                  <span className="font-medium">
                    {selectedOrder.department_code ? `${selectedOrder.department_code} — ฝ่ายขายรถยนต์` : "ฝ่ายขายรถยนต์"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">สถานะอนุมัติ:</span>
                  <Badge
                    variant="outline"
                    className={selectedOrder.is_approved ? "bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px]" : "bg-amber-50 text-amber-700 border-amber-300 text-[10px]"}
                  >
                    {selectedOrder.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
                  </Badge>
                </div>
              </div>

              {/* Customer Information Box */}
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
                    <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                      {selectedOrder.customer_name}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ที่อยู่:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {selectedOrder.customer_address1 || selectedOrder.customer_address2 || "99 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000"}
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

              {/* Vehicle Specifications Box */}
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
                    <span className="font-mono font-bold text-blue-900 dark:text-blue-300">
                      {selectedOrder.chassis_no || "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Campaign & Line Items Table (AS/400 CRR200PT) */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-purple-600" />
                    รายการแคมเปญคงค้างและของแถม (Campaign Outstanding Items)
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    {selectedOrder.accessories ? selectedOrder.accessories.length : 0} รายการ
                  </Badge>
                </h4>
                {selectedOrder.accessories && selectedOrder.accessories.length > 0 ? (
                  <div className="rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                          <TableHead className="w-12 text-center">ลำดับ</TableHead>
                          <TableHead>รหัสแคมเปญ (Code)</TableHead>
                          <TableHead>รายละเอียด / ชื่อแคมเปญ</TableHead>
                          <TableHead className="w-16 text-center">จำนวน</TableHead>
                          <TableHead className="w-24 text-right">ราคาต่อหน่วย</TableHead>
                          <TableHead className="w-24 text-right">ยอดรวม (บาท)</TableHead>
                          <TableHead className="w-20 text-center">สถานะ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedOrder.accessories.map((acc: any, idx: number) => (
                          <TableRow key={acc.seq_no || idx} className="text-xs">
                            <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                            <TableCell className="font-mono font-bold text-purple-700 dark:text-purple-400">
                              {acc.accessory_code || acc.item_name}
                            </TableCell>
                            <TableCell className="font-medium">
                              {acc.accessory_name || acc.item_name}
                            </TableCell>
                            <TableCell className="text-center font-mono">{acc.quantity}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(acc.unit_price)}</TableCell>
                            <TableCell className="text-right font-mono font-semibold">{formatCurrency(acc.net_amount || acc.total_amount || 0)}</TableCell>
                            <TableCell className="text-center">
                              {acc.is_free_bool || acc.is_free ? (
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
                ) : (
                  <div className="py-4 text-center text-slate-500 text-xs bg-slate-50 dark:bg-slate-800/40 rounded border border-dashed border-slate-200">
                    ไม่มีรายการแคมเปญคงค้างสำหรับใบขอซื้อนี้
                  </div>
                )}
              </div>

              {/* Financial & Finance Details Card */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                  เงื่อนไขการเงินและยอดเงินตามสัญญา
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
                      {formatCurrency(selectedOrder.finance_amount || selectedOrder.net_amount - selectedOrder.down_payment)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">จำนวนงวด:</span>
                    <span className="font-mono">
                      {selectedOrder.terms_months > 0 ? `${selectedOrder.terms_months} งวด` : "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">อัตราดอกเบี้ย:</span>
                    <span className="font-mono">
                      {selectedOrder.interest_rate > 0 ? `${Number(selectedOrder.interest_rate).toFixed(2)} %` : "-"}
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
                      ยอดเงินสุทธิทั้งสิ้น (Total Net Amount):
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
                พิมพ์ใบสรุปแคมเปญ (CRR200P)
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
    </>
  )
}
