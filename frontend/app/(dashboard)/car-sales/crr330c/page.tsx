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
import { Printer, Car, User, Gift, FileText, CheckCircle2, Clock, RefreshCw, Sparkles, Building2 } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"

export default function CRR330CPage() {
  const [selectedCoupon, setSelectedCoupon] = useState<any | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // ─── Double Click Handler to View Detail & Enable Print ──────────────────
  const handleRowDoubleClick = async (row: any) => {
    setSelectedCoupon(row)
    setDetailModalOpen(true)
    setLoadingDetail(true)
    try {
      const res = await fetch(`/api/v1/car/coupons/${row.order_no}`)
      if (res.ok) {
        const fullData = await res.json()
        setSelectedCoupon((prev: any) => ({
          ...prev,
          ...fullData,
          // Preserve clicked row's coupon_no and coupon_code if specific
          coupon_no: row.coupon_no || fullData.coupon_no,
          coupon_code: row.coupon_code || fullData.coupon_code,
          coupon_name: row.coupon_name || fullData.coupon_name,
          amount: row.amount ?? fullData.amount,
          cut_date: row.cut_date || fullData.cut_date,
          is_cut: row.is_cut !== undefined ? row.is_cut : fullData.is_cut,
        }))
      }
    } catch (err) {
      console.error("Error fetching coupon detail:", err)
    } finally {
      setLoadingDetail(false)
    }
  }

  // ─── Single Coupon / Free Gift Audit Voucher Print (CRR330P Layout) ───────
  const handlePrintVoucher = (coupon: any) => {
    const title = `ใบตัดจ่ายคูปองของแถมศูนย์บริการ_${coupon.order_no}_${coupon.coupon_no || "รอตัด"}`
    const companyTitle =
      coupon.company_code === "88"
        ? "บริษัท อีซูซุระยอง จำกัด"
        : "บริษัท ระยองอีซูซุเซลส์ จำกัด"
    const branchTitle =
      coupon.branch_code === "01" ? "สาขาปลวกแดง (00001)" : "สำนักงานใหญ่ (00000)"

    const couponItems = coupon.coupons && coupon.coupons.length > 0 ? coupon.coupons : [coupon]
    const totalAmount = couponItems.reduce((sum: number, c: any) => sum + (c.amount || 0), 0)
    const thaiWords = thaiBahtText(totalAmount)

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
              <span style="font-size: 14px; font-weight: 700; display: block;">ใบตัดจ่ายคูปองและของแถมศูนย์บริการ</span>
              <span style="font-size: 10.5px; color: #475569; font-family: monospace;">COUPON & FREE GIFT AUDIT VOUCHER (CRR330)</span>
            </div>
            <div style="margin-top: 6px; font-size: 12px; font-family: monospace;">
              <b>เลขที่คูปอง (Coupon No.):</b> <span style="font-size: 14px; font-weight: bold; color: #1d4ed8;">${coupon.coupon_no || "รอตัดจ่าย"}</span>
            </div>
            <div style="margin-top: 3px; font-size: 12px; font-family: monospace;">
              <b>เลขที่ใบขอซื้อ (C.O.):</b> <span style="font-size: 13px; font-weight: bold; color: #6d28d9;">${coupon.order_no}</span>
            </div>
            ${coupon.invoice_no ? `
              <div style="font-size: 11.5px; font-family: monospace; color: #1e3a8a;">
                <b>เลขที่ใบกำกับ:</b> RY-${coupon.invoice_no} ${coupon.invoice_date ? `(${coupon.invoice_date})` : ""}
              </div>
            ` : ""}
            <div style="font-size: 11px; color: #475569;">
              <b>วันที่ตัดคูปอง:</b> ${coupon.cut_date || "-"} | <b>วันที่ขอซื้อ:</b> ${coupon.order_date || "-"}
            </div>
          </div>
        </div>

        <!-- Customer & Order Meta Box -->
        <div style="display: grid; grid-template-columns: 3fr 2fr; gap: 16px; margin-bottom: 16px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background-color: #f8fafc;">
          <div>
            <div style="margin-bottom: 4px;"><b>ชื่อลูกค้า / ผู้ขอซื้อ:</b> <span style="font-size: 13px; font-weight: 600;">${coupon.customer_name}</span> (รหัส: ${coupon.customer_code})</div>
            <div style="margin-bottom: 4px; color: #334155;"><b>สาขาบริการ:</b> ${branchTitle}</div>
            <div style="color: #334155;"><b>สังกัดบริษัท:</b> ${companyTitle}</div>
          </div>
          <div style="border-left: 1px dashed #cbd5e1; padding-left: 14px;">
            <div style="margin-bottom: 4px;"><b>เลขที่ใบขอซื้อ:</b> <span style="font-family: monospace; font-weight: 600;">${coupon.order_no}</span></div>
            <div style="margin-bottom: 4px;"><b>วันที่ขอซื้อ:</b> ${coupon.order_date || "-"}</div>
            <div style="color: #334155;"><b>สถานะคูปอง:</b> ${coupon.is_cut ? "<span style='color: #16a34a; font-weight: 600;'>ตัดจ่ายแล้ว</span>" : "<span style='color: #d97706; font-weight: 600;'>รอตัดจ่าย</span>"}</div>
          </div>
        </div>

        <!-- Vehicle Details Box -->
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 16px; font-size: 12px; background-color: #fafaf9;">
          <h3 style="font-size: 13px; font-weight: 700; margin: 0 0 8px 0; color: #1e3a8a; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
            ข้อมูลรถยนต์ที่ได้รับของแถม
          </h3>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
            <div><b>รุ่นรถยนต์:</b> ${coupon.model_name || coupon.model_code || "-"}</div>
            <div><b>เลขเครื่องยนต์:</b> <span style="font-family: monospace; font-weight: 600;">${coupon.engine_no || "-"}</span></div>
            <div><b>เลขตัวถัง (คัสซี):</b> <span style="font-family: monospace; font-weight: bold; color: #1e3a8a;">${coupon.chassis_no || "-"}</span></div>
          </div>
        </div>

        <!-- Coupon / Free Gift Table Breakdown -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
          <thead>
            <tr style="background-color: #f1f5f9; border-top: 1px solid #94a3b8; border-bottom: 1px solid #94a3b8;">
              <th style="padding: 6px 10px; text-align: center; width: 45px;">ลำดับ</th>
              <th style="padding: 6px 10px; text-align: left; width: 110px;">เลขที่คูปอง</th>
              <th style="padding: 6px 10px; text-align: left; width: 110px;">รหัสของแถม</th>
              <th style="padding: 6px 10px; text-align: left;">รายการของแถมจากศูนย์บริการ</th>
              <th style="padding: 6px 10px; text-align: center; width: 60px;">จำนวน</th>
              <th style="padding: 6px 10px; text-align: right; width: 100px;">ราคา/หน่วย</th>
              <th style="padding: 6px 10px; text-align: right; width: 110px;">มูลค่ารวม (บาท)</th>
              <th style="padding: 6px 10px; text-align: center; width: 85px;">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            ${couponItems.map((c: any, idx: number) => `
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px; text-align: center;">${idx + 1}</td>
                <td style="padding: 6px 10px; font-family: monospace; font-weight: 600; color: #1d4ed8;">${c.coupon_no || "-"}</td>
                <td style="padding: 6px 10px; font-family: monospace; color: #64748b;">${c.coupon_code || "-"}</td>
                <td style="padding: 6px 10px; font-weight: 600;">${c.coupon_name || c.coupon_code || "ของแถมศูนย์บริการ"}</td>
                <td style="padding: 6px 10px; text-align: center;">${c.qty || 1}</td>
                <td style="padding: 6px 10px; text-align: right; font-family: monospace;">${formatCurrency(c.unit_price || c.amount || 0)}</td>
                <td style="padding: 6px 10px; text-align: right; font-family: monospace; font-weight: 600; color: #047857;">${formatCurrency(c.amount || 0)}</td>
                <td style="padding: 6px 10px; text-align: center; font-size: 11px; font-weight: 600; color: ${c.is_cut ? "#16a34a" : "#d97706"};">
                  ${c.is_cut ? "ตัดจ่ายแล้ว" : "รอตัดจ่าย"}
                </td>
              </tr>
            `).join("")}
          </tbody>
          <tfoot>
            <tr style="background-color: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a;">
              <td colspan="6" style="padding: 8px 10px; font-weight: 700;">
                มูลค่ารวมของแถมทั้งสิ้น (Total Coupon Value): <span style="font-weight: normal; color: #1e3a8a;">(${thaiWords})</span>
              </td>
              <td style="padding: 8px 10px; text-align: right; font-weight: 700; font-size: 15px; color: #047857; font-family: monospace;">
                ${formatCurrency(totalAmount)}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>

        <!-- 4 Signature Blocks -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; text-align: center; font-size: 11px; margin-top: 36px;">
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( ${coupon.customer_name} )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้รับของแถม / ลูกค้า</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( พนักงานขาย / ผู้ขอเบิก )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้จัดทำเอกสารเบิกของแถม</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( แผนกอะไหล่ / ศูนย์บริการ )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้จ่ายของแถม / คูปอง</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
          <div>
            <div style="border-bottom: 1px dashed #64748b; height: 35px; margin-bottom: 6px;"></div>
            <p style="margin: 0; font-weight: 600;">( สมุห์บัญชี / ตรวจสอบ )</p>
            <p style="margin: 2px 0 0 0; color: #475569;">ผู้ตรวจสอบการตัดจ่าย</p>
            <p style="margin: 2px 0 0 0; color: #94a3b8; font-size: 10px;">วันที่: ......./......./.......</p>
          </div>
        </div>

        <div style="margin-top: 24px; border-top: 1px dotted #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8; font-family: monospace;">
          <span>ISZLIB / CARSRC / CRR330 — AS/400 BIKCPN / BIKOM5</span>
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
          <script>
            window.onload = function() {
              window.focus();
              window.print();
              setTimeout(() => {
                window.parent.document.body.removeChild(window.frameElement);
              }, 1000);
            };
          </script>
        </body>
      </html>
    `)
    doc.close()
  }

  return (
    <>
      <CarSalesReportView
        reportCode="CRR330C"
        reportTitle="รายงานของแถมจากศูนย์บริการ (Free Gifts & Coupons from Service Center)"
        as400Source="ISZLIB/CARSRC — BIKCPN"
        endpoint="/api/v1/car/coupons"
        filterOptions={[
          {
            label: "สถานะคูปอง",
            key: "status",
            options: [
              { label: "ทั้งหมด", value: "ALL" },
              { label: "ตัดจ่ายแล้ว", value: "CUT" },
              { label: "รอตัดจ่าย", value: "PENDING" },
            ],
          },
          {
            label: "บริษัท",
            key: "company_code",
            options: [
              { label: "ทั้งหมด", value: "ALL" },
              { label: "99 — บ.ระยองอีซูซุเซลส์ จก.", value: "99" },
              { label: "88 — บ.อีซูซุระยอง จก.", value: "88" },
            ],
          },
          {
            label: "สาขา",
            key: "branch_code",
            options: [
              { label: "ทั้งหมด", value: "ALL" },
              { label: "00 — สำนักงานใหญ่", value: "00" },
              { label: "01 — สาขาปลวกแดง", value: "01" },
            ],
          },
        ]}
        defaultFilters={{
          status: "ALL",
        }}
        columns={[
          {
            header: "เลขที่คูปอง",
            key: "coupon_no",
            width: "w-32",
            format: "text",
            className: "font-mono font-bold text-blue-700 dark:text-blue-400",
          },
          {
            header: "วันที่ตัดคูปอง",
            key: "cut_date",
            width: "w-24",
            format: "text",
            align: "center",
            className: "font-mono",
          },
          {
            header: "เลขที่ขอซื้อ",
            key: "order_no",
            width: "w-28",
            format: "text",
            className: "font-mono font-bold text-purple-700 dark:text-purple-400",
          },
          {
            header: "วันที่ขอซื้อ",
            key: "order_date",
            width: "w-24",
            format: "text",
            align: "center",
            className: "font-mono",
          },
          {
            header: "รหัสลูกค้า",
            key: "customer_code",
            width: "w-24",
            format: "text",
            className: "font-mono",
          },
          {
            header: "ชื่อลูกค้า",
            key: "customer_name",
            format: "text",
            className: "font-medium text-slate-900 dark:text-slate-100",
          },
          {
            header: "เลขตัวถัง/คัสซี",
            key: "chassis_no",
            width: "w-44",
            format: "text",
            className: "font-mono font-semibold",
          },
          {
            header: "รายการของแถมจากศูนย์บริการ",
            key: "coupon_name",
            format: "text",
            className: "font-semibold text-slate-800 dark:text-slate-200",
          },
          {
            header: "รหัสของแถม",
            key: "coupon_code",
            width: "w-28",
            format: "text",
            className: "font-mono text-xs text-muted-foreground",
          },
          {
            header: "มูลค่าของแถม (บาท)",
            key: "amount",
            width: "w-36",
            align: "right",
            format: "currency",
            className: "font-bold text-emerald-700 dark:text-emerald-400 font-mono",
          },
          {
            header: "สถานะ",
            key: "is_cut",
            width: "w-28",
            align: "center",
            format: "status",
          },
        ]}
        amountKey="amount"
        sortKey="order_no"
        onRowDoubleClick={handleRowDoubleClick}
        rowTooltip="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสารตัดจ่ายของแถม (CRR330P)"
      />

      {/* ─── Detail Modal (Double-Click Row) ─────────────────────────────────── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/40 rounded-lg text-blue-700 dark:text-blue-300">
                  <Gift className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    CRR330 — ตรวจสอบรายการคูปองและของแถมจากศูนย์บริการ
                    <Badge variant="outline" className="font-mono text-xs">
                      AS/400 BIKCPN
                    </Badge>
                  </DialogTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    เลขที่ใบขอซื้อ: <span className="font-mono font-bold text-purple-700 dark:text-purple-400">{selectedCoupon?.order_no}</span>
                    {selectedCoupon?.coupon_no && (
                      <> | เลขที่คูปอง: <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{selectedCoupon?.coupon_no}</span></>
                    )}
                  </p>
                </div>
              </div>
              <div>
                {selectedCoupon?.is_cut ? (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 gap-1 text-xs py-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    ตัดจ่ายแล้ว
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-amber-400 text-amber-700 bg-amber-50 dark:bg-amber-950 dark:text-amber-300 gap-1 text-xs py-1">
                    <Clock className="h-3.5 w-3.5" />
                    รอตัดจ่าย
                  </Badge>
                )}
              </div>
            </div>
          </DialogHeader>

          {loadingDetail ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin" />
              <span>กำลังดึงข้อมูลคูปองและของแถม...</span>
            </div>
          ) : selectedCoupon ? (
            <div className="space-y-4 text-xs">
              {/* Box 1: Customer Information */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <User className="h-4 w-4 text-blue-600" />
                  <span>ข้อมูลลูกค้า / ผู้ขอซื้อ</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">รหัสลูกค้า:</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      {selectedCoupon.customer_code}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-muted-foreground block text-[11px]">ชื่อลูกค้า:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedCoupon.customer_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">สังกัดสาขา:</span>
                    <span className="font-medium">
                      {selectedCoupon.branch_code === "01" ? "01 — สาขาปลวกแดง" : "00 — สำนักงานใหญ่"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Box 2: Vehicle Information */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <Car className="h-4 w-4 text-indigo-600" />
                  <span>ข้อมูลรถยนต์</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">รุ่นรถยนต์:</span>
                    <span className="font-semibold">
                      {selectedCoupon.model_name || selectedCoupon.model_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">เลขตัวถัง (คัสซี):</span>
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                      {selectedCoupon.chassis_no || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">เลขเครื่องยนต์:</span>
                    <span className="font-mono font-semibold">
                      {selectedCoupon.engine_no || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">วันที่ขอซื้อ:</span>
                    <span className="font-mono">{selectedCoupon.order_date || "-"}</span>
                  </div>
                  {selectedCoupon.invoice_no && (
                    <>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">เลขที่ใบกำกับภาษี:</span>
                        <span className="font-mono font-semibold text-purple-700">
                          RY-{selectedCoupon.invoice_no}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">วันที่ใบกำกับภาษี:</span>
                        <span className="font-mono">{selectedCoupon.invoice_date || "-"}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Box 3: All Coupons for this Sales Order */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                    <Sparkles className="h-4 w-4 text-amber-600" />
                    <span>รายการของแถมและคูปองของใบขอซื้อนี้</span>
                  </div>
                  <Badge variant="outline" className="text-[11px] font-mono">
                    {selectedCoupon.coupons?.length || 1} รายการ
                  </Badge>
                </div>

                <div className="border rounded-md overflow-hidden bg-white dark:bg-slate-950">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-100/70 dark:bg-slate-800/70 text-[11px]">
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-28">เลขที่คูปอง</TableHead>
                        <TableHead className="w-24">วันที่ตัด</TableHead>
                        <TableHead className="w-28">รหัสของแถม</TableHead>
                        <TableHead>รายการของแถม</TableHead>
                        <TableHead className="text-right w-24">มูลค่า (บาท)</TableHead>
                        <TableHead className="text-center w-24">สถานะ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(selectedCoupon.coupons && selectedCoupon.coupons.length > 0
                        ? selectedCoupon.coupons
                        : [selectedCoupon]
                      ).map((c: any, idx: number) => (
                        <TableRow key={idx} className="hover:bg-slate-50/50 text-[11px]">
                          <TableCell className="text-center font-mono text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {c.coupon_no || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-center">{c.cut_date || "-"}</TableCell>
                          <TableCell className="font-mono text-muted-foreground text-xs">{c.coupon_code || "-"}</TableCell>
                          <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                            {c.coupon_name || c.coupon_code || "ของแถมศูนย์บริการ"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(c.amount || 0)}
                          </TableCell>
                          <TableCell className="text-center">
                            {c.is_cut ? (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-300 text-emerald-700 bg-emerald-50">
                                ตัดแล้ว
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-300 text-amber-700 bg-amber-50">
                                รอตัด
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex justify-between items-center mt-3 pt-2 border-t border-slate-200 dark:border-slate-700 font-medium">
                  <span className="text-muted-foreground">
                    มูลค่ารวมของแถม:{" "}
                    <span className="text-blue-700 dark:text-blue-400">
                      ({thaiBahtText(
                        (selectedCoupon.coupons || [selectedCoupon]).reduce(
                          (sum: number, it: any) => sum + (it.amount || 0),
                          0
                        )
                      )})
                    </span>
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    ฿
                    {formatCurrency(
                      (selectedCoupon.coupons || [selectedCoupon]).reduce(
                        (sum: number, it: any) => sum + (it.amount || 0),
                        0
                      )
                    )}
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter className="mt-2 flex items-center justify-between sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDetailModalOpen(false)}
            >
              ปิด (Esc)
            </Button>
            {selectedCoupon && (
              <Button
                type="button"
                size="sm"
                onClick={() => handlePrintVoucher(selectedCoupon)}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-sm"
              >
                <Printer className="h-4 w-4" />
                <span>พิมพ์เอกสาร (CRR330P)</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
