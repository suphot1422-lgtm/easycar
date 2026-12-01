"use client"

import React, { useMemo, useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlLine, StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Arm140LineItem, Arm140VehicleInfo, deliveryMethodThai } from "./types"

interface Arm140PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  docNo: string
  docType: "112" | "111" | string
  companyCode: string
  companyName: string
  branchCode: string
  branchName: string
  invoiceDate: string
  shipDate: string
  dueDate: string
  creditDays: number
  buyerCode: string
  buyerName: string
  buyerAddress1: string
  buyerAddress2: string
  buyerTaxId: string
  buyerBranchLabel: string
  departmentCode: string
  departmentName: string
  deliveryMethod: string
  chassisNo: string
  vehicleRequestNo: number
  vatStatus: "Y" | "I" | "N"
  vatType: "1" | "2"
  remark1: string
  remark2: string
  remark3: string
  shippingMarks: string[]
  items: Arm140LineItem[]
  exchangeRate: number
  subtotal: number
  vatAmount: number
  netTotal: number
  isPrinted: boolean
  vehicleInfo?: Arm140VehicleInfo | null
  glEntries?: StandardGlLine[]
  onMarkedPrinted: () => void
}

export function Arm140PrintModal(p: Arm140PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const isTaxInvoice = p.vatStatus !== "N" && p.vatType === "1"
  const docHeading =
    p.docType === "111"
      ? "ต้นฉบับใบเสร็จรับเงิน / ใบส่งสินค้าขายเงินสด"
      : isTaxInvoice
      ? "ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า"
      : "ต้นฉบับใบส่งสินค้า / ใบแจ้งหนี้"

  const issuerBranchCodeLabel =
    p.branchCode === "00" || p.branchCode === "99" || !p.branchCode
      ? "สำนักงานใหญ่"
      : `สาขา ${p.branchCode.padStart(5, "0")}`

  const printableRows = useMemo(() => {
    const active = p.items.filter((i) => i.product_code.trim().length > 0)
    const out: Array<{
      seq: number
      code: string
      dtl1: string
      dtl2: string
      qty: number
      unit: string
      unitPrice: number
      amount: number
    }> = []
    let kbAgg: { qty: number; amt: number; dtl1: string; dtl2: string } | null = null

    for (const ln of active) {
      const amt =
        Math.round(
          (ln.shipped_qty * ln.unit_price + ln.shipped_qty2 * ln.unit_price2) *
            (1 - ln.discount_pct / 100) *
            p.exchangeRate *
            100
        ) / 100
      const d1 = [ln.line_desc1 || p.remark1, ln.line_desc2 || p.remark2].filter(Boolean).join(" ").trim() || ln.product_name || ln.product_code
      const d2 = [ln.line_desc3 || p.remark3, p.shippingMarks[0] || ""].filter(Boolean).join(" ").trim() || ln.sub_description

      if (ln.product_code.trim().toUpperCase() === "KB-500") {
        if (!kbAgg) {
          kbAgg = { qty: ln.shipped_qty || 1, amt, dtl1: d1, dtl2: d2 }
        } else {
          kbAgg.amt = Math.round((kbAgg.amt + amt) * 100) / 100
        }
      } else {
        out.push({
          seq: out.length + 1,
          code: ln.product_code,
          dtl1: d1,
          dtl2: d2,
          qty: ln.shipped_qty,
          unit: ln.unit1_name || "ชิ้น",
          unitPrice: ln.unit_price,
          amount: amt,
        })
      }
    }
    if (kbAgg) {
      out.push({
        seq: out.length + 1,
        code: "KB-500",
        dtl1: kbAgg.dtl1,
        dtl2: kbAgg.dtl2,
        qty: 1,
        unit: "รายการ",
        unitPrice: kbAgg.amt,
        amount: kbAgg.amt,
      })
    }
    return out
  }, [p.items, p.exchangeRate, p.remark1, p.remark2, p.remark3, p.shippingMarks])

  const printedDocNo =
    p.docNo && p.docNo !== "ออกเลขเมื่อบันทึก" ? `${p.docType || "112"}-N-${formatDocNo(p.docNo)}` : p.docNo

  const handlePrint = async () => {
    if (printTab === "gl") {
      printElement("arm140-print-gl", `รายการลงบัญชี เลขที่ ${printedDocNo}`)
      return
    }
    if (p.docNo && p.docNo !== "ออกเลขเมื่อบันทึก") {
      try {
        const qs = new URLSearchParams({
          doc_type: String(p.docType || "112"),
          company_code: p.companyCode || "99",
          branch_code: p.branchCode || "00",
        })
        await fetch(`/api/v1/general-sales/arm140/invoices/${encodeURIComponent(p.docNo)}/reprint?${qs.toString()}`, {
          method: "POST",
        })
        p.onMarkedPrinted()
      } catch {
        // ดำเนินการพิมพ์ต่อได้แม้อัปเดตสถานะพิมพ์ไม่สำเร็จ
      }
    }
    printElement("arm140-print-area", `${docHeading} เลขที่ ${printedDocNo}`)
  }

  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์ใบส่งสินค้า / ใบกำกับภาษี
              {p.isPrinted && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำสำเนา
                </span>
              )}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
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
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {printTab === "gl" ? (
            <StandardGlPrintView
              id="arm140-print-gl"
              companyName={p.companyName || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={p.branchName || issuerBranchCodeLabel}
              voucherTitle="ใบสำคัญขาย และรายการลงบัญชีแยกประเภท"
              docNo={printedDocNo}
              docDate={p.invoiceDate}
              metaLines={[
                { label: "ผู้ซื้อ / ลูกหนี้", value: `${p.buyerCode} — ${p.buyerName}` },
                { label: "แผนก", value: `${p.departmentCode} ${p.departmentName}`.trim() },
                { label: "เลขตัวถัง", value: p.chassisNo },
                { label: "หมายเหตุ", value: [p.remark1, p.remark2].filter(Boolean).join(" ") },
              ]}
              lines={p.glEntries || []}
            />
          ) : (
          <div
            id="arm140-print-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4"
          >
            {/* ส่วนหัวบริษัทและสาขาที่ออกใบกำกับภาษีตามรูปแบบเอกสาร */}
            <div className="flex items-start justify-between border-b border-black pb-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-semibold text-slate-700">
                  สาขาที่ออกใบกำกับภาษี คือ {p.branchName || issuerBranchCodeLabel} ({issuerBranchCodeLabel})
                </div>
                <div className="text-base font-bold">{p.companyName || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                <div className="text-[11px]">แผนก: {p.departmentCode} — {p.departmentName || "-"}</div>
              </div>
              <div className="text-right space-y-0.5">
                <div className="text-sm font-bold border border-black px-3 py-1 inline-block">{docHeading}</div>
                <div className="pt-1 font-mono font-bold">เลขที่เอกสาร: {printedDocNo}</div>
                <div>วันที่: <span className="font-mono font-semibold">{p.invoiceDate}</span></div>
              </div>
            </div>

            {/* ข้อมูลผู้ซื้อ / ออกใบกำกับในนาม และเงื่อนไขการชำระ */}
            <div className="grid grid-cols-12 gap-3 border border-black p-2.5">
              <div className="col-span-7 space-y-0.5 border-r border-slate-300 pr-2">
                <div><span className="font-bold">รหัสผู้ซื้อ:</span> <span className="font-mono">{p.buyerCode}</span></div>
                <div><span className="font-bold">นามผู้ซื้อ:</span> <span className="font-semibold">{p.buyerName}</span></div>
                <div><span className="font-bold">ที่อยู่:</span> {[p.buyerAddress1, p.buyerAddress2].filter(Boolean).join(" ") || "-"}</div>
                <div>
                  <span className="font-bold">เลขประจำตัวผู้เสียภาษี:</span>{" "}
                  <span className="font-mono">{p.buyerTaxId || "-"}</span>{" "}
                  <span className="ml-2 font-semibold">({p.buyerBranchLabel || "สำนักงานใหญ่"})</span>
                </div>
              </div>
              <div className="col-span-5 space-y-0.5 pl-1">
                <div><span className="font-bold">วันที่จัดส่ง:</span> <span className="font-mono">{p.shipDate}</span></div>
                <div>
                  <span className="font-bold">เงื่อนไขชำระเงิน:</span>{" "}
                  {p.creditDays > 0 ? `เครดิต ${p.creditDays} วัน (ครบกำหนด ${p.dueDate || p.invoiceDate})` : "ชำระเงินสด"}
                </div>
                <div><span className="font-bold">วิธีการจัดส่ง:</span> {deliveryMethodThai(p.deliveryMethod)}</div>
                {p.chassisNo && <div><span className="font-bold">เลขตัวถัง:</span> <span className="font-mono">{p.chassisNo}</span></div>}
                {p.vehicleRequestNo > 0 && (
                  <div><span className="font-bold">อ้างถึงใบคำขอ:</span> <span className="font-mono">{p.vehicleRequestNo}</span></div>
                )}
              </div>
            </div>

            {p.vehicleInfo && (
              <div className="grid grid-cols-3 gap-2 border border-black px-2.5 py-1.5 text-[11px] bg-slate-50">
                <div><span className="font-bold">ยี่ห้อ / แบบรถ:</span> {[p.vehicleInfo.brand, p.vehicleInfo.model_name || p.vehicleInfo.model_code].filter(Boolean).join(" ") || "-"}</div>
                <div><span className="font-bold">สี / เลขตัวถัง:</span> {[p.vehicleInfo.color_name, p.vehicleInfo.chassis_no].filter(Boolean).join(" · ") || "-"}</div>
                <div><span className="font-bold">ผู้จองซื้อ:</span> {p.vehicleInfo.customer_name || "-"}</div>
              </div>
            )}

            {/* ตารางรายการสินค้า / ทรัพย์สิน */}
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b border-black bg-slate-100">
                  <th className="border-r border-black px-2 py-1.5 w-10 text-center">ลำดับ</th>
                  <th className="border-r border-black px-2 py-1.5 w-32 text-left">รหัส</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">รายการ / รายละเอียด</th>
                  <th className="border-r border-black px-2 py-1.5 w-20 text-right">จำนวน</th>
                  <th className="border-r border-black px-2 py-1.5 w-16 text-center">หน่วย</th>
                  <th className="border-r border-black px-2 py-1.5 w-28 text-right">ราคาต่อหน่วย</th>
                  <th className="px-2 py-1.5 w-28 text-right">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>
                {printableRows.map((r) => (
                  <tr key={r.seq} className="border-b border-slate-300 align-top">
                    <td className="border-r border-black px-2 py-1.5 text-center font-mono">{r.seq}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{r.code}</td>
                    <td className="border-r border-black px-2 py-1.5">
                      <div className="font-semibold">{r.dtl1}</div>
                      {r.dtl2 && <div className="text-[11px] text-slate-700">{r.dtl2}</div>}
                    </td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">{r.qty.toLocaleString("en-US")}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center">{r.unit}</td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">{formatCurrency(r.unitPrice)}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold">{formatCurrency(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* สรุปยอดเงินและตัวอักษร */}
            <div className="grid grid-cols-12 border border-black">
              <div className="col-span-7 p-2.5 flex flex-col justify-between border-r border-black">
                <div className="space-y-0.5 text-[11px]">
                  {p.shippingMarks.filter((m) => (m || "").trim()).map((m, i) => (
                    <div key={i}>{m}</div>
                  ))}
                </div>
                <div className="pt-2 font-bold">ตัวอักษร: ({thaiBahtText(p.netTotal)})</div>
              </div>
              <div className="col-span-5 text-xs">
                <div className="flex justify-between px-2.5 py-1 border-b border-slate-300">
                  <span>รวมมูลค่าสินค้า</span>
                  <span className="font-mono font-semibold">{formatCurrency(p.subtotal)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1 border-b border-black">
                  <span>ภาษีมูลค่าเพิ่ม 7 %</span>
                  <span className="font-mono font-semibold">{formatCurrency(p.vatAmount)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 font-bold bg-slate-100">
                  <span>จำนวนเงินรวมทั้งสิ้น</span>
                  <span className="font-mono text-sm">{formatCurrency(p.netTotal)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[11px]">
              <div>
                <div className="border-b border-dotted border-black h-7 mb-1" />
                <div>ผู้รับสินค้า / ผู้ซื้อ</div>
              </div>
              <div>
                <div className="border-b border-dotted border-black h-7 mb-1" />
                <div>ผู้ส่งสินค้า</div>
              </div>
              <div>
                <div className="border-b border-dotted border-black h-7 mb-1" />
                <div>ผู้รับมอบอำนาจ / ผู้อนุมัติ</div>
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t bg-white dark:bg-slate-950 flex items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenChange(false)} className="h-8 px-3 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="h-8 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            สั่งพิมพ์เอกสาร
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
