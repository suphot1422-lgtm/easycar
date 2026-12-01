"use client"

import React, { useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlLine, StandardGlPrintView } from "@/components/StandardGlPrintView"
import { DeliveryLineItem, deliveryMethodThai } from "./types"

interface Arm130PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  docNo: string
  companyCode?: string
  branchCode?: string
  companyName: string
  branchName: string
  invoiceDate: string
  shipDate: string
  creditDays: number
  customerCode: string
  customerName: string
  customerEngName: string
  customerAddress1: string
  customerAddress2: string
  customerRegAddress?: string
  customerTaxId: string
  customerBranchLabel: string
  shipToCode: string
  shipToName: string
  departmentCode: string
  departmentName: string
  deliveryMethod: string
  shipFromName: string
  shipToRouteName: string
  refInvNo: string
  conditionText: string
  installmentNo: number
  installmentTotal: string
  vatStatus: "Y" | "I" | "N"
  vatType: "1" | "2"
  remark1: string
  remark2: string
  remark3: string
  shippingMarks: string[]
  items: DeliveryLineItem[]
  subtotal: number
  vatAmount: number
  netTotal: number
  isPrinted: boolean
  glEntries?: StandardGlLine[]
  onMarkedPrinted: () => void
}

export function Arm130PrintModal({
  open,
  onOpenChange,
  docNo,
  companyCode = "99",
  branchCode = "00",
  companyName,
  branchName,
  invoiceDate,
  shipDate,
  creditDays,
  customerCode,
  customerName,
  customerEngName,
  customerAddress1,
  customerAddress2,
  customerRegAddress = "",
  customerTaxId,
  customerBranchLabel,
  shipToCode,
  shipToName,
  departmentCode,
  departmentName,
  deliveryMethod,
  shipFromName,
  shipToRouteName,
  refInvNo,
  conditionText,
  installmentNo,
  installmentTotal,
  vatStatus,
  vatType,
  remark1,
  remark2,
  remark3,
  shippingMarks,
  items,
  subtotal,
  vatAmount,
  netTotal,
  isPrinted,
  glEntries = [],
  onMarkedPrinted,
}: Arm130PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const isTaxInvoice = vatStatus !== "N" && vatType === "1"
  const docHeading = isTaxInvoice
    ? "ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า"
    : "ต้นฉบับใบส่งสินค้า / ใบแจ้งหนี้"

  const nonEmptyMarks = shippingMarks.slice(0, 9).map((m) => m.trim()).filter(Boolean)
  const totalCartons = items.reduce((acc, it) => {
    if (it.carton_from > 0 && it.carton_to >= it.carton_from) {
      return acc + (it.carton_to - it.carton_from + 1)
    }
    return acc
  }, 0)
  const totalNetWeight = items.reduce((acc, it) => acc + (Number(it.net_weight) || 0), 0)
  const totalGrossWeight = items.reduce((acc, it) => acc + (Number(it.gross_weight) || 0), 0)

  const handlePrint = async () => {
    if (printTab === "gl") {
      printElement("arm130-print-gl", `รายการลงบัญชี เลขที่ 112-N-${formatDocNo(docNo)}`)
      return
    }
    if (docNo && docNo !== "ออกเลขเมื่อบันทึก") {
      try {
        const qs = new URLSearchParams({ company_code: companyCode, branch_code: branchCode })
        const endpoint = isPrinted ? "reprint" : "mark-printed"
        await fetch(`/api/v1/general-sales/invoices/${encodeURIComponent(docNo)}/${endpoint}?${qs.toString()}`, {
          method: "POST",
        })
        onMarkedPrinted()
      } catch {
        // ดำเนินการพิมพ์ต่อได้แม้อัปเดตสถานะพิมพ์ไม่สำเร็จ
      }
    }
    printElement("arm130-print-area", `${docHeading} เลขที่ 112-N-${formatDocNo(docNo)}`)
  }

  const normalItems = items.filter((it) => it.product_code.trim() !== "KB-500")
  const kb500Total = items
    .filter((it) => it.product_code.trim() === "KB-500")
    .reduce(
      (sum, it) =>
        sum +
        (it.shipped_qty * it.unit_price + (it.shipped_qty2 || 0) * (it.unit_price2 || 0)) *
          (1 - (it.discount_pct || 0) / 100),
      0
    )
  const displayItems =
    kb500Total > 0
      ? [
          ...normalItems,
          {
            id: "kb-500-sum",
            order_no: items.find((i) => i.product_code.trim() === "KB-500")?.order_no || 0,
            seq_no: 0,
            product_code: "KB-500",
            product_name: "ส่วนลดการค้าส่งเสริมการขาย",
            color_code: "",
            serial_no: "",
            unit1_name: "รายการ",
            unit2_name: "",
            conv_factor: 0,
            stock_flag: "N",
            stock_qty1: 0,
            stock_qty2: 0,
            warehouse: "MKS",
            order_qty: 1,
            order_qty2: 0,
            max_qty: 1,
            max_qty2: 0,
            shipped_qty: 1,
            shipped_qty2: 0,
            unit_price: kb500Total,
            unit_price2: 0,
            discount_pct: 0,
            carton_from: 0,
            carton_to: 0,
            package_qty: 0,
            net_weight: 0,
            gross_weight: 0,
            line_remark1: "ส่วนลดการค้าส่งเสริมการขาย (รวมยอดตามใบส่งสินค้า)",
            line_remark2: "",
          },
        ]
      : normalItems

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์ใบส่งสินค้า / ใบกำกับภาษี
              {isPrinted && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำ
                </span>
              )}
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={printTab === "doc" ? "default" : "outline"}
                onClick={() => setPrintTab("doc")}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                ใบส่งสินค้า/ใบกำกับ
              </Button>
              <Button
                type="button"
                size="sm"
                variant={printTab === "gl" ? "default" : "outline"}
                onClick={() => setPrintTab("gl")}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                รายการลงบัญชี
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePrint}
                className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                สั่งพิมพ์เอกสาร
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-7 px-3 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4">
          {printTab === "gl" ? (
            <StandardGlPrintView
              id="arm130-print-gl"
              companyName={companyName || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={branchName || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญขาย และรายการลงบัญชีแยกประเภท"
              docNo={docNo && docNo !== "ออกเลขเมื่อบันทึก" ? `112-N-${formatDocNo(docNo)}` : docNo}
              docDate={invoiceDate}
              metaLines={[
                { label: "ลูกหนี้", value: `${customerCode} — ${customerName}` },
                { label: "แผนก", value: `${departmentCode} ${departmentName}`.trim() },
                { label: "หมายเหตุ", value: [remark1, remark2].filter(Boolean).join(" ") },
              ]}
              lines={glEntries}
            />
          ) : (
          <div
            id="arm130-print-area"
            className="bg-white text-slate-900 mx-auto max-w-[210mm] p-6 shadow-sm border border-slate-300 text-xs leading-relaxed"
          >
            {/* ส่วนหัวบริษัทและชื่อเอกสาร */}
            <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3 mb-3">
              <div>
                <div className="text-base font-bold text-slate-900">{companyName || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                <div className="text-xs text-slate-700">ออกโดย {branchName || "สำนักงานใหญ่"} · แผนก {departmentCode} {departmentName}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold px-3 py-1 border-2 border-slate-800 inline-block">
                  {docHeading}
                </div>
                <div className="mt-1 text-[11px] font-mono text-slate-700">
                  เลขที่ 112-N-{formatDocNo(docNo)} · {isTaxInvoice ? "เอกสารออกเป็นชุด" : "ส่งมอบสินค้าผ่านใบคำสั่งซื้อ"}
                </div>
              </div>
            </div>

            {/* ข้อมูลลูกค้าและเลขที่เอกสาร */}
            <div className="grid grid-cols-12 gap-3 mb-3 border border-slate-400 p-2.5">
              <div className="col-span-7 space-y-1 border-r border-slate-300 pr-2.5">
                <div>
                  <span className="font-bold">รหัสลูกค้า:</span> <span className="font-mono">{customerCode}</span>{" "}
                  <span className="font-bold ml-2">ชื่อลูกค้า:</span> {customerName}
                </div>
                {customerEngName && (
                  <div className="text-slate-700">{customerEngName}</div>
                )}
                <div>
                  <span className="font-bold">ที่อยู่ส่งเอกสาร:</span> {[customerAddress1, customerAddress2].filter(Boolean).join(" ") || "-"}
                </div>
                {customerRegAddress && (
                  <div>
                    <span className="font-bold">ที่อยู่ตามทะเบียน:</span> {customerRegAddress}
                  </div>
                )}
                <div className="flex flex-wrap gap-4">
                  <span>
                    <span className="font-bold">เลขประจำตัวผู้เสียภาษี:</span>{" "}
                    <span className="font-mono">{customerTaxId || "-"}</span>
                  </span>
                  <span>
                    <span className="font-bold">สถานประกอบการ:</span> {customerBranchLabel || "สำนักงานใหญ่"}
                  </span>
                </div>
                {shipToCode && shipToCode !== customerCode && (
                  <div>
                    <span className="font-bold">สถานที่ส่งมอบ:</span> {shipToCode} — {shipToName}
                  </div>
                )}
              </div>

              <div className="col-span-5 space-y-1 pl-1">
                <div className="flex justify-between">
                  <span className="font-bold">เลขที่เอกสาร:</span>
                  <span className="font-mono font-bold text-sm">{formatDocNo(docNo)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">วันที่เอกสาร:</span>
                  <span className="font-mono">{invoiceDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">กำหนดส่งของ / เครดิต:</span>
                  <span>{shipDate || invoiceDate} ({creditDays} วัน)</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">วิธีจัดส่ง / เส้นทาง:</span>
                  <span>
                    {deliveryMethodThai(deliveryMethod)}
                    {(shipFromName || shipToRouteName) ? ` (${shipFromName || "-"} → ${shipToRouteName || "-"})` : ""}
                  </span>
                </div>
                {(refInvNo || installmentNo > 0 || conditionText) && (
                  <div className="flex justify-between text-[11px]">
                    <span className="font-bold">อ้างอิง / งวดส่ง:</span>
                    <span>
                      {refInvNo || "-"}
                      {installmentNo > 0 ? ` · งวด ${installmentNo}/${installmentTotal || "-"}` : ""}
                      {conditionText ? ` · ${conditionText}` : ""}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* ตารางรายการสินค้า */}
            <table className="w-full border-collapse border border-slate-600 text-xs mb-3">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-600">
                  <th className="border-r border-slate-400 py-1.5 px-2 w-10 text-center">ลำดับ</th>
                  <th className="border-r border-slate-400 py-1.5 px-2 w-24 text-center">ใบสั่งขาย</th>
                  <th className="border-r border-slate-400 py-1.5 px-2 text-left">รหัสสินค้า / รายละเอียด</th>
                  <th className="border-r border-slate-400 py-1.5 px-2 w-14 text-center">คลัง</th>
                  <th className="border-r border-slate-400 py-1.5 px-2 w-24 text-right">จำนวนส่ง</th>
                  <th className="border-r border-slate-400 py-1.5 px-2 w-24 text-right">ราคาต่อหน่วย</th>
                  <th className="border-r border-slate-400 py-1.5 px-2 w-14 text-right">ส่วนลด%</th>
                  <th className="py-1.5 px-2 w-28 text-right">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>
                {displayItems.map((it, i) => {
                  const lineNet =
                    (it.shipped_qty * it.unit_price + (it.shipped_qty2 || 0) * (it.unit_price2 || 0)) *
                    (1 - (it.discount_pct || 0) / 100)
                  return (
                    <tr key={it.id} className="border-b border-slate-300 align-top">
                      <td className="border-r border-slate-300 py-1.5 px-2 text-center font-mono">{i + 1}</td>
                      <td className="border-r border-slate-300 py-1.5 px-2 text-center font-mono">
                        {it.order_no ? formatDocNo(it.order_no) : "-"}
                      </td>
                      <td className="border-r border-slate-300 py-1.5 px-2">
                        <div className="font-semibold">
                          <span className="font-mono mr-1.5">{it.product_code}</span>
                          {it.product_name}
                        </div>
                        {(it.serial_no || it.color_code) && (
                          <div className="text-[11px] text-slate-600">
                            {it.serial_no ? `หมายเลขตัวถัง/ซีเรียล: ${it.serial_no} ` : ""}
                            {it.color_code ? `สี: ${it.color_code}` : ""}
                          </div>
                        )}
                        {(it.line_remark1 || it.line_remark2) && (
                          <div className="text-[11px] text-slate-600">
                            {[it.line_remark1, it.line_remark2].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="border-r border-slate-300 py-1.5 px-2 text-center font-mono">{it.warehouse}</td>
                      <td className="border-r border-slate-300 py-1.5 px-2 text-right font-mono">
                        {it.shipped_qty.toLocaleString()} {it.unit1_name || "ชิ้น"}
                        {it.shipped_qty2 > 0 ? ` + ${it.shipped_qty2.toLocaleString()} ${it.unit2_name}` : ""}
                      </td>
                      <td className="border-r border-slate-300 py-1.5 px-2 text-right font-mono">
                        {formatCurrency(it.unit_price)}
                      </td>
                      <td className="border-r border-slate-300 py-1.5 px-2 text-right font-mono">
                        {it.discount_pct > 0 ? it.discount_pct.toFixed(1) : "-"}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-semibold">
                        {formatCurrency(lineNet)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* หีบห่อ หมายเหตุ และยอดรวมสุทธิ */}
            <div className="grid grid-cols-12 gap-3 border border-slate-600 p-2.5 mb-4">
              <div className="col-span-7 space-y-1 border-r border-slate-300 pr-2.5">
                {(remark1 || remark2 || remark3) && (
                  <div>
                    <span className="font-bold">หมายเหตุ:</span>{" "}
                    {[remark1, remark2, remark3].filter(Boolean).join(" / ")}
                  </div>
                )}
                {nonEmptyMarks.length > 0 && (
                  <div className="text-[11px] text-slate-700">
                    <span className="font-bold">เครื่องหมายหีบห่อ:</span> {nonEmptyMarks.join(" · ")}
                  </div>
                )}
                {(totalCartons > 0 || totalNetWeight > 0 || totalGrossWeight > 0) && (
                  <div className="text-[11px] text-slate-700">
                    จำนวนหีบห่อรวม: <strong>{totalCartons}</strong> กล่อง · น้ำหนักสุทธิ:{" "}
                    <strong>{totalNetWeight.toFixed(2)}</strong> กก. · น้ำหนักรวม:{" "}
                    <strong>{totalGrossWeight.toFixed(2)}</strong> กก.
                  </div>
                )}
                <div className="pt-1 font-bold text-slate-900">
                  ตัวอักษร: ({thaiBahtText(netTotal)})
                </div>
              </div>

              <div className="col-span-5 space-y-1 pl-1">
                <div className="flex justify-between">
                  <span>รวมมูลค่าสินค้าก่อนภาษี:</span>
                  <span className="font-mono font-semibold">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>ภาษีมูลค่าเพิ่ม {vatStatus !== "N" ? "ร้อยละ 7" : "(ยกเว้น)"}:</span>
                  <span className="font-mono font-semibold">{formatCurrency(vatAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-600 pt-1 text-sm font-bold">
                  <span>จำนวนเงินรวมทั้งสิ้น:</span>
                  <span className="font-mono">{formatCurrency(netTotal)} บาท</span>
                </div>
              </div>
            </div>

            {/* ช่องลงนาม */}
            <div className="grid grid-cols-3 gap-6 pt-4 text-center text-xs">
              <div className="border-t border-slate-400 pt-2">
                <div>ผู้รับสินค้า / วันที่รับของ</div>
                <div className="text-[11px] text-slate-500 mt-4">........../........../..........</div>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <div>ผู้จัดส่งสินค้า</div>
                <div className="text-[11px] text-slate-500 mt-4">........../........../..........</div>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <div>ผู้มีอำนาจลงนาม</div>
                <div className="text-[11px] text-slate-500 mt-4">........../........../..........</div>
              </div>
            </div>
          </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
