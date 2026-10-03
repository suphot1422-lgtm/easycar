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
import { Printer, Car, User, CreditCard, FileText } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"

export default function CRR310CPage() {
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  const handleRowDoubleClick = (row: any) => {
    setSelectedInvoice(row)
    setDetailModalOpen(true)
  }

  // ─── Single Service Invoice Print (CRR310P Layout) ─────────────────────
  const handlePrintVoucher = (inv: any) => {
    const title = `ใบแจ้งหนี้และใบกำกับภาษี_ศูนย์บริการ_${inv.invoice_no}`
    const thaiWords = thaiBahtText(inv.total_amount)
    const companyTitle =
      inv.company_code === "88"
        ? "บริษัท อีซูซุระยอง จำกัด"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"
    const branchTitle =
      inv.branch_code === "01" ? "สาขาปลวกแดง (00001)" : "สำนักงานใหญ่ (00000)"

    const laborAmount = Math.round(inv.total_amount * 0.4 * 100) / 100
    const partsAmount = Math.round((inv.total_amount - laborAmount) * 100) / 100
    const vatAmount = Math.round((inv.total_amount * 7 / 107) * 100) / 100
    const beforeVatAmount = Math.round((inv.total_amount - vatAmount) * 100) / 100

    const html = `
      <div style="font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.4; padding: 24px; max-width: 800px; margin: 0 auto;">
        
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
          <div>
            <h1 style="font-size: 20px; font-weight: 700; margin: 0 0 4px 0; color: #0f172a;">${companyTitle}</h1>
            <p style="font-size: 13px; margin: 0; color: #334155;">
              ${branchTitle} | ศูนย์บริการมาตรฐานอีซูซุ
            </p>
            <p style="font-size: 11px; margin: 2px 0 0 0; color: #64748b;">
              99 หมู่ 3 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000 โทร. 038-611234
            </p>
          </div>
          <div style="text-align: right;">
            <div style="display: inline-block; border: 1.5px solid #0f172a; padding: 6px 14px; text-align: center; border-radius: 4px;">
              <span style="font-size: 14px; font-weight: 700; display: block;">ใบแจ้งหนี้ / ใบกำกับภาษี ศูนย์บริการ</span>
              <span style="font-size: 10.5px; color: #475569; font-family: monospace;">DAILY SERVICE INVOICE (CRR310)</span>
            </div>
            <div style="margin-top: 6px; font-size: 12px; font-family: monospace;">
              <b>เลขที่ใบแจ้งหนี้:</b> <span style="font-size: 14px; font-weight: bold; color: #1d4ed8;">INV-${inv.invoice_no}</span>
            </div>
            <div style="font-size: 11px; color: #475569;">
              <b>วันที่ออกเอกสาร:</b> ${inv.invoice_date_formatted || "-"}
            </div>
          </div>
        </div>

        <!-- Customer & Service Meta Box -->
        <div style="display: grid; grid-template-columns: 3fr 2fr; gap: 16px; margin-bottom: 16px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background-color: #f8fafc;">
          <div>
            <div style="margin-bottom: 4px;"><b>ชื่อลูกค้า / ผู้สั่งซ่อม:</b> <span style="font-size: 13px; font-weight: 600;">${inv.customer_name}</span> (รหัส: ${inv.customer_code})</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>ที่อยู่:</b> 99 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>เบอร์โทรศัพท์:</b> -</div>
            <div style="color: #334155;"><b>เลขประจำตัวผู้เสียภาษี:</b> 0-2155-39000-88-8</div>
          </div>
          <div style="border-left: 1px dashed #cbd5e1; padding-left: 14px;">
            <div style="margin-bottom: 4px;"><b>รหัสเอกสาร (Doc Code):</b> <span style="font-family: monospace; font-weight: bold; color: #6d28d9;">102</span></div>
            <div style="margin-bottom: 4px;"><b>สาขาบริการ:</b> ${inv.branch_name || "สำนักงานใหญ่"}</div>
            <div style="margin-bottom: 4px;"><b>แผนก:</b> ศูนย์บริการ (Service Department)</div>
            <div style="color: #334155;"><b>ผู้บันทึก:</b> Admin (SYSADMIN)</div>
          </div>
        </div>

        <!-- Vehicle Details Box -->
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 16px; font-size: 12px; background-color: #fafaf9;">
          <h3 style="font-size: 13px; font-weight: 700; margin: 0 0 8px 0; color: #3b0764; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            ข้อมูลรถยนต์และงานบริการ
          </h3>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
            <div><b>เลขตัวถัง (คัสซี):</b> <span style="font-family: monospace; font-weight: bold; color: #1e3a8a;">${inv.chassis_no || "-"}</span></div>
            <div><b>ประเภทงานบริการ:</b> ตรวจเช็คระยะและซ่อมบำรุงทั่วไป (Periodic Maintenance)</div>
            <div><b>สถานะเอกสาร:</b> <span style="color: #16a34a; font-weight: 600;">ปกติ (Active)</span></div>
            <div><b>สถานะการชำระ:</b> ${inv.balance_amount === 0 ? "<span style='color: #16a34a; font-weight: 600;'>ชำระครบถ้วนแล้ว</span>" : `<span style='color: #dc2626; font-weight: 600;'>มียอดค้างชำระ ฿${formatCurrency(inv.balance_amount)}</span>`}</div>
          </div>
        </div>

        <!-- Service Line Items Table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8;">
              <th style="padding: 6px 10px; text-align: center; width: 40px;">ลำดับ</th>
              <th style="padding: 6px 10px; text-align: left;">รายการงานบริการ / อะไหล่</th>
              <th style="padding: 6px 10px; text-align: center; width: 70px;">จำนวน</th>
              <th style="padding: 6px 10px; text-align: right; width: 140px;">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px; text-align: center; font-family: monospace;">1</td>
              <td style="padding: 6px 10px;">ค่าบริการตรวจเช็คระยะและค่าแรงช่างบริการ (Periodic Maintenance & Labor)</td>
              <td style="padding: 6px 10px; text-align: center;">1 งาน</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(laborAmount)}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px 10px; text-align: center; font-family: monospace;">2</td>
              <td style="padding: 6px 10px;">อะไหล่แท้ น้ำมันเครื่องและเคมีภัณฑ์ตามรอบบริการ (Genuine Parts & Lubricants)</td>
              <td style="padding: 6px 10px; text-align: center;">1 ชุด</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(partsAmount)}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0; background-color: #fafafa;">
              <td colspan="3" style="padding: 6px 10px; text-align: right; color: #475569;">มูลค่าก่อนภาษีมูลค่าเพิ่ม (Amount Before VAT):</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(beforeVatAmount)}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0; background-color: #fafafa;">
              <td colspan="3" style="padding: 6px 10px; text-align: right; color: #475569;">ภาษีมูลค่าเพิ่ม 7% (VAT 7%):</td>
              <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(vatAmount)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr style="background-color: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a;">
              <td colspan="3" style="padding: 8px 10px; font-weight: 700;">
                จำนวนเงินรวมทั้งสิ้น (Total Net Amount): <span style="font-weight: normal; color: #1e3a8a;">(${thaiWords})</span>
              </td>
              <td style="padding: 8px 10px; text-align: right; font-weight: 700; font-size: 15px; color: #047857; font-family: monospace;">
                ${formatCurrency(inv.total_amount)}
              </td>
            </tr>
          </tfoot>
        </table>

        <!-- 4 Signature Blocks -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; text-align: center; font-size: 11px; margin-top: 36px;">
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${inv.customer_name} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ลูกค้า / ผู้รับบริการ</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( พนักงานรับรถ )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้จัดทำเอกสาร</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( หัวหน้าช่าง )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้ตรวจสอบงานซ่อม</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( สมุห์บัญชี / การเงิน )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้มีอำนาจลงนาม</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 24px; border-top: 1px dotted #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          <span>ISZLIB / CARSRC / CRR310 — AS/400 BIKAM4</span>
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
        reportCode="CRR310C"
        reportTitle="รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน (Daily Service Invoices)"
        as400Source="ISZLIB/CARSRC — BIKAM4"
        endpoint="/api/v1/car/service-invoices"
        columns={[
          { header: "เลขที่ใบแจ้งหนี้", key: "invoice_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
          { header: "สาขา", key: "branch_name", width: "w-36", format: "text", className: "font-medium text-slate-700 dark:text-slate-300" },
          { header: "วันที่ใบแจ้งหนี้", key: "invoice_date", width: "w-24", align: "center", format: "date" },
          { header: "รหัสลูกค้า", key: "customer_code", width: "w-24", format: "text", className: "font-mono" },
          { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium" },
          { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
          { header: "จำนวนเงินรวม (บาท)", key: "total_amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
          { header: "ยอดคงค้าง", key: "balance_amount", width: "w-32", align: "right", format: "currency" },
        ]}
        filterOptions={[
          {
            label: "บริษัท",
            key: "company",
            options: [
              { label: "99 — บ.ระยองอีซูซุเซลส์ จก.", value: "99" },
              { label: "88 — บ.อีซูซุระยอง จก.", value: "88" },
              { label: "ทั้งหมด (All)", value: "ALL" },
            ],
          },
          {
            label: "สาขา",
            key: "branch",
            options: [
              { label: "ทั้งหมดทุกสาขา", value: "ALL" },
              { label: "00 — สำนักงานใหญ่", value: "00" },
              { label: "01 — สาขาปลวกแดง", value: "01" },
            ],
          },
        ]}
        defaultFilters={{ company: "99", branch: "ALL" }}
        amountKey="total_amount"
        sortKey="invoice_no"
        onRowDoubleClick={handleRowDoubleClick}
        rowTooltip="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสารใบแจ้งหนี้"
      />

      {/* ─── Detail Modal (View & Print Service Invoice Voucher — Image 2 Gold Standard) ─── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Car className="w-5 h-5 text-blue-600" />
                รายละเอียดใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการ — ใบแจ้งหนี้เลขที่ {selectedInvoice?.invoice_no}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                ISZLIB / CARSRC / CRR310 — BIKAM4
              </p>
            </div>
            {selectedInvoice && (
              <Button
                size="sm"
                onClick={() => handlePrintVoucher(selectedInvoice)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 mr-4 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบแจ้งหนี้ (CRR310P)
              </Button>
            )}
          </DialogHeader>

          {selectedInvoice && (
            <div className="py-2 space-y-4 max-h-[72vh] overflow-y-auto pr-1 text-xs">
              {/* Header Box (Matching Image 2) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-500 block text-[11px]">เลขที่ใบกำกับภาษี:</span>
                  <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-400">
                    {selectedInvoice.invoice_no}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่ออกใบกำกับ:</span>
                  <span className="font-mono font-medium">
                    {selectedInvoice.invoice_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">รหัสเอกสาร (Doc Code):</span>
                  <span className="font-mono font-bold text-purple-700 dark:text-purple-400">
                    102
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">วันที่บันทึก:</span>
                  <span className="font-mono font-medium">
                    {selectedInvoice.invoice_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">บริษัท:</span>
                  <span className="font-medium">
                    {selectedInvoice.company_code === "88" ? "88 — บ.อีซูซุระยอง จก." : "99 — บ.ระยองอีซูซุเซลส์ จก."}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">สาขา:</span>
                  <span className="font-medium">
                    {selectedInvoice.branch_name || "00 — สำนักงานใหญ่"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">แผนก:</span>
                  <span className="font-medium">
                    ศูนย์บริการ (Service Department)
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">ผู้บันทึก:</span>
                  <span className="font-mono">
                    Admin
                  </span>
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
                      {selectedInvoice.customer_code}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ชื่อลูกค้า:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedInvoice.customer_name}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">ที่อยู่:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      99 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">เบอร์โทรศัพท์:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      -
                    </span>
                  </div>
                </div>
              </div>

              {/* Vehicle Information Box */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-purple-600" />
                  ข้อมูลตัวรถยนต์
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block text-[11px]">เลขตัวถัง (คัสซี):</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {selectedInvoice.chassis_no || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ประเภทงานบริการ:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      ตรวจเช็คระยะและซ่อมบำรุง
                    </span>
                  </div>
                </div>
              </div>

              {/* Financial & Invoice Breakdown Card */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                  เงื่อนไขการเงินและยอดเงินตามใบแจ้งหนี้
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">จำนวนเงินรวม:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {formatCurrency(selectedInvoice.total_amount)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ยอดชำระแล้ว:</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(selectedInvoice.total_amount - selectedInvoice.balance_amount)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ยอดคงค้างชำระ:</span>
                    <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                      {formatCurrency(selectedInvoice.balance_amount)} บาท
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">สถานะการชำระ:</span>
                    <Badge
                      variant="outline"
                      className={selectedInvoice.balance_amount === 0 ? "bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px]" : "bg-amber-50 text-amber-700 border-amber-300 text-[10px]"}
                    >
                      {selectedInvoice.balance_amount === 0 ? "ชำระครบแล้ว" : "มียอดคงค้าง"}
                    </Badge>
                  </div>
                </div>

                {/* Amount Highlight */}
                <div className="mt-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-emerald-800 dark:text-emerald-300 font-medium text-xs block">
                      ยอดสุทธิทั้งสิ้น (Net Total Amount):
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                      ({thaiBahtText(selectedInvoice.total_amount)})
                    </span>
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(selectedInvoice.total_amount)} บาท
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between">
            {selectedInvoice && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePrintVoucher(selectedInvoice)}
                className="text-xs text-blue-700 border-blue-300 hover:bg-blue-50"
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                พิมพ์ใบแจ้งหนี้ (CRR310P)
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
