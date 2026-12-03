"use client"

import React, { useRef } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { Crm210FormState } from "./types"

interface Crm210PrintModalProps {
  open: boolean
  data: Crm210FormState | null
  companyName?: string
  onClose: () => void
}

export function Crm210PrintModal({
  open,
  data,
  companyName = "บริษัท ชลบุรีอีซูซุเซลส์ จำกัด",
  onClose,
}: Crm210PrintModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  if (!open || !data) return null

  const orderNoStr = String(data.order_no || 0).padStart(6, "0")
  const accList = (data.accessories || []).filter((a) => a.item_name || a.item_code)

  const handlePrint = () => {
    const iframe = iframeRef.current
    if (!iframe) return
    const doc = iframe.contentDocument || iframe.contentWindow?.document
    if (!doc) return

    const accRowsHtml =
      accList.length > 0
        ? accList
            .map(
              (a, i) => `
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td>${a.item_name || a.item_code}</td>
            <td style="text-align:center;">${a.quantity}</td>
            <td style="text-align:right;">${formatCurrency(a.unit_price)}</td>
            <td style="text-align:center;">${a.is_free ? "แถมฟรี" : "คิดเงิน"}</td>
            <td style="text-align:right;">${formatCurrency(a.total_amount)}</td>
          </tr>`
            )
            .join("")
        : `<tr><td colspan="6" style="text-align:center;color:#666;">ไม่มีรายการของแถม/อุปกรณ์เพิ่มเติม</td></tr>`

    const narHtml = (data.narration_lines || [])
      .filter((x) => x.trim())
      .map((x) => `<div>• ${x}</div>`)
      .join("")

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="utf-8" />
        <title>ใบสั่งจองรถยนต์_${orderNoStr}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          body { font-family: 'Sarabun', 'TH Sarabun New', sans-serif; font-size: 12px; color: #111; line-height: 1.45; }
          .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 10px; }
          .title { font-size: 18px; font-weight: bold; }
          .box { border: 1px solid #333; padding: 8px; margin-bottom: 8px; border-radius: 3px; }
          .box-title { font-weight: bold; border-bottom: 1px solid #ccc; margin-bottom: 5px; padding-bottom: 2px; }
          .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
          table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 11.5px; }
          th, td { border: 1px solid #444; padding: 4px 6px; }
          th { background: #f3f4f6; }
          .sigs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 28px; text-align: center; }
          .sig-line { border-bottom: 1px dotted #111; height: 32px; margin-bottom: 4px; }
        </style>
      </head>
      <body>
        <div class="hdr">
          <div>
            <div style="font-size:15px;font-weight:bold;">${companyName}</div>
            <div class="title">ใบขอซื้อรถยนต์ / สัญญาการจองรถยนต์</div>
          </div>
          <div style="text-align:right;">
            <div><strong>เลขที่เอกสาร:</strong> ${orderNoStr}</div>
            <div><strong>วันที่เอกสาร:</strong> ${data.order_date || "-"}</div>
            <div><strong>แผนก:</strong> ${data.department_code || "00"}</div>
          </div>
        </div>

        <div class="grid2">
          <div class="box">
            <div class="box-title">ข้อมูลผู้จอง / ลูกค้า</div>
            <div><strong>รหัสลูกค้า:</strong> ${data.customer_code}</div>
            <div><strong>ชื่อ-สกุล / บริษัท:</strong> ${data.customer_name || "-"}</div>
            <div><strong>ที่อยู่:</strong> ${[data.customer_address1, data.customer_address2].filter(Boolean).join(" ") || "-"}</div>
            <div><strong>โทรศัพท์:</strong> ${data.customer_phone || "-"} | <strong>เลขผู้เสียภาษี:</strong> ${data.customer_tax_id || "-"}</div>
          </div>
          <div class="box">
            <div class="box-title">รายละเอียดรถยนต์ที่จอง</div>
            <div><strong>แบบรุ่น:</strong> ${data.model_code} ${data.model_name ? `- ${data.model_name}` : ""}</div>
            <div><strong>สีรถยนต์:</strong> ${data.color_name || data.color_code || "-"}</div>
            <div><strong>เลขตัวถัง/คัสซี:</strong> ${data.chassis_no || "-"}</div>
            <div><strong>เลขเครื่องยนต์:</strong> ${data.engine_no || "-"} | <strong>กำหนดส่งมอบ:</strong> ${data.delivery_date || "-"}</div>
          </div>
        </div>

        <div class="box">
          <div class="box-title">เงื่อนไขราคาและการชำระเงิน</div>
          <div class="grid2">
            <div>
              <div><strong>ราคารถยนต์:</strong> ${formatCurrency(data.car_price)} บาท</div>
              <div><strong>ส่วนลด:</strong> ${formatCurrency(data.discount_amount)} บาท (${data.discount_pct}%)</div>
              <div><strong>ค่าใช้จ่าย/ค่าธรรมเนียมรวม:</strong> ${formatCurrency((data.other_expenses || 0) + (data.red_plate_deposit || 0) + (data.reg_fee || 0) + (data.booking_deposit || 0) + (data.insurance_fee || 0))} บาท</div>
              <div><strong>ราคาสุทธิทั้งสิ้น:</strong> <strong>${formatCurrency(data.net_price)} บาท</strong></div>
            </div>
            <div>
              <div><strong>ประเภทการขาย:</strong> ${data.sale_type === "F" ? "เช่าซื้อ / ไฟแนนซ์" : "เงินสด"}</div>
              ${
                data.sale_type === "F"
                  ? `<div><strong>ไฟแนนซ์:</strong> ${data.finance_name || data.finance_code || "-"}</div>
                     <div><strong>เงินดาวน์:</strong> ${formatCurrency(data.down_payment)} บาท | <strong>ยอดจัด:</strong> ${formatCurrency(data.finance_amount)} บาท</div>
                     <div><strong>ผ่อนชำระ:</strong> ${data.terms_months} งวด | <strong>ดอกเบี้ย:</strong> ${data.interest_rate}% | <strong>งวดละ:</strong> ${formatCurrency(data.monthly_payment)} บาท</div>`
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="box">
          <div class="box-title">รายการของแถมและอุปกรณ์ตกแต่ง</div>
          <table>
            <thead>
              <tr>
                <th style="width:32px;">#</th>
                <th>รายการ</th>
                <th style="width:50px;">จำนวน</th>
                <th style="width:85px;">ราคา/หน่วย</th>
                <th style="width:65px;">ประเภท</th>
                <th style="width:85px;">รวมเงิน</th>
              </tr>
            </thead>
            <tbody>${accRowsHtml}</tbody>
          </table>
        </div>

        ${
          narHtml
            ? `<div class="box"><div class="box-title">บันทึกช่วยจำ / หมายเหตุ</div>${narHtml}</div>`
            : ""
        }

        <div class="sigs">
          <div><div class="sig-line"></div><div>ผู้จอง / ลูกค้า</div></div>
          <div><div class="sig-line"></div><div>พนักงานขาย (${data.salesman_name || "-"})</div></div>
          <div><div class="sig-line"></div><div>ผู้จัดการฝ่ายขาย</div></div>
          <div><div class="sig-line"></div><div>ผู้มีอำนาจลงนามบริษัท</div></div>
        </div>
      </body>
      </html>
    `)
    doc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 150)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="bg-slate-900 text-white px-4 py-2.5 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold">
            ตัวอย่างเอกสารใบขอซื้อรถยนต์ เลขที่ {orderNoStr}
          </DialogTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              สั่งพิมพ์เอกสาร
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClose}
              className="h-7 px-2 text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-6 bg-slate-100 dark:bg-slate-950">
          <div className="bg-white text-slate-900 p-6 rounded shadow-sm max-w-[780px] mx-auto space-y-4 text-xs border">
            <div className="flex justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <div className="font-bold text-sm">{companyName}</div>
                <div className="text-lg font-bold">ใบขอซื้อรถยนต์ / สัญญาการจองรถยนต์</div>
              </div>
              <div className="text-right space-y-0.5">
                <div>
                  เลขที่เอกสาร: <strong className="font-mono">{orderNoStr}</strong>
                </div>
                <div>วันที่เอกสาร: {data.order_date || "-"}</div>
                <div>แผนก: {data.department_code || "00"}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="border border-slate-300 rounded p-2.5 space-y-1">
                <div className="font-bold border-b pb-1">ข้อมูลผู้จอง / ลูกค้า</div>
                <div>รหัสลูกค้า: {data.customer_code}</div>
                <div>ชื่อ-สกุล: {data.customer_name || "-"}</div>
                <div>
                  ที่อยู่: {[data.customer_address1, data.customer_address2].filter(Boolean).join(" ") || "-"}
                </div>
                <div>โทร: {data.customer_phone || "-"}</div>
              </div>
              <div className="border border-slate-300 rounded p-2.5 space-y-1">
                <div className="font-bold border-b pb-1">รายละเอียดรถยนต์</div>
                <div>
                  แบบรุ่น: {data.model_code} {data.model_name ? `- ${data.model_name}` : ""}
                </div>
                <div>สี: {data.color_name || data.color_code || "-"}</div>
                <div>เลขตัวถัง: {data.chassis_no || "-"}</div>
                <div>
                  เลขเครื่อง: {data.engine_no || "-"} | ส่งมอบ: {data.delivery_date || "-"}
                </div>
              </div>
            </div>

            <div className="border border-slate-300 rounded p-2.5 grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div>ราคารถยนต์: {formatCurrency(data.car_price)} บาท</div>
                <div>ส่วนลด: {formatCurrency(data.discount_amount)} บาท</div>
                <div className="font-bold text-emerald-700">
                  ราคาสุทธิทั้งสิ้น: {formatCurrency(data.net_price)} บาท
                </div>
              </div>
              <div className="space-y-1">
                <div>ประเภทการขาย: {data.sale_type === "F" ? "เช่าซื้อ / ไฟแนนซ์" : "เงินสด"}</div>
                {data.sale_type === "F" && (
                  <>
                    <div>ไฟแนนซ์: {data.finance_name || data.finance_code || "-"}</div>
                    <div>
                      ดาวน์ {formatCurrency(data.down_payment)} | ผ่อน {data.terms_months} งวด (
                      {formatCurrency(data.monthly_payment)}/ด.)
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="border border-slate-300 rounded p-2.5">
              <div className="font-bold mb-1.5">รายการของแถมและอุปกรณ์ตกแต่ง ({accList.length} รายการ)</div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border px-2 py-1 w-8">#</th>
                    <th className="border px-2 py-1 text-left">รายการ</th>
                    <th className="border px-2 py-1 w-14">จำนวน</th>
                    <th className="border px-2 py-1 w-24 text-right">ราคา</th>
                    <th className="border px-2 py-1 w-16">ประเภท</th>
                    <th className="border px-2 py-1 w-24 text-right">รวมเงิน</th>
                  </tr>
                </thead>
                <tbody>
                  {accList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="border px-2 py-2 text-center text-slate-400">
                        ไม่มีรายการของแถม
                      </td>
                    </tr>
                  ) : (
                    accList.map((a, idx) => (
                      <tr key={idx}>
                        <td className="border px-2 py-1 text-center">{idx + 1}</td>
                        <td className="border px-2 py-1">{a.item_name || a.item_code}</td>
                        <td className="border px-2 py-1 text-center">{a.quantity}</td>
                        <td className="border px-2 py-1 text-right">{formatCurrency(a.unit_price)}</td>
                        <td className="border px-2 py-1 text-center">
                          {a.is_free ? "แถมฟรี" : "คิดเงิน"}
                        </td>
                        <td className="border px-2 py-1 text-right">{formatCurrency(a.total_amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-4 gap-4 pt-8 text-center">
              <div>
                <div className="border-b border-dotted border-slate-700 h-8 mb-1" />
                <div>ผู้จอง / ลูกค้า</div>
              </div>
              <div>
                <div className="border-b border-dotted border-slate-700 h-8 mb-1" />
                <div>พนักงานขาย</div>
              </div>
              <div>
                <div className="border-b border-dotted border-slate-700 h-8 mb-1" />
                <div>ผู้จัดการฝ่ายขาย</div>
              </div>
              <div>
                <div className="border-b border-dotted border-slate-700 h-8 mb-1" />
                <div>ผู้มีอำนาจลงนามบริษัท</div>
              </div>
            </div>
          </div>
        </div>

        <iframe ref={iframeRef} className="hidden" title="CRM211P Print Frame" />
      </DialogContent>
    </Dialog>
  )
}
