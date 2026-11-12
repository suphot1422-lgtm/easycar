"use client"

import React from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import {
  formatOrderNo6,
  formatCustomerCodeWithHyphen,
} from "./types"

interface Arm110PrintModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  loading: boolean
  selectedOrder: any
  onExecutePrint: () => void
}

export function Arm110PrintModal({
  open,
  onOpenChange,
  loading,
  selectedOrder,
  onExecutePrint,
}: Arm110PrintModalProps) {
  const hdr = selectedOrder?.header || {}
  const ordNoFmt = formatOrderNo6(hdr.ORDOM1)
  const sampleNo = Number(hdr.RSPOT1 || hdr.design_sample_no || 0)

  const handlePrintClick = () => {
    onExecutePrint()
    printElement("printable-area", `ใบคำสั่งซื้อจากลูกค้า - เลขที่ ${ordNoFmt}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl rounded-lg"
      >
        <DialogHeader className="px-4 py-2.5 border-b bg-muted/30 shrink-0">
          <DialogTitle className="text-sm font-semibold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-600" />
              แบบพิมพ์ใบคำสั่งซื้อจากลูกค้า เลขที่:{" "}
              <strong className="font-mono text-blue-700 text-base">{ordNoFmt}</strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 border-slate-300"
                onClick={handlePrintClick}
              >
                <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => onOpenChange(false)}
              >
                ปิดหน้าต่าง (Esc)
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 bg-slate-100/90 dark:bg-slate-900/90">
          {loading ? (
            <div className="py-20 text-center text-xs text-muted-foreground">
              กำลังโหลดแบบพิมพ์ใบคำสั่งซื้อลูกค้า...
            </div>
          ) : selectedOrder ? (
            <div
              id="printable-area"
              className="bg-white text-slate-900 p-8 shadow-xl rounded-sm max-w-[210mm] mx-auto text-xs font-sans border border-slate-200"
            >
              <div className="text-center border-b border-slate-400 pb-3 mb-3">
                <div className="text-base font-bold text-slate-900">
                  บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)
                </div>
                <div className="text-sm font-bold mt-1.5 underline">
                  ใบคำสั่งซื้อจากลูกค้า
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border border-slate-300 p-3 rounded mb-3 bg-slate-50/50">
                <div className="space-y-1">
                  <div>
                    <span className="inline-block w-28 text-slate-600">เลขที่ใบสั่งขาย:</span>
                    <strong className="font-mono text-blue-800">{ordNoFmt}</strong>
                  </div>
                  <div>
                    <span className="inline-block w-28 text-slate-600">วันที่ใบสั่งขาย:</span>
                    <span className="font-mono">{hdr.order_date_formatted}</span>
                  </div>
                  <div>
                    <span className="inline-block w-28 text-slate-600">กำหนดส่งสินค้า:</span>
                    <span className="font-mono">{hdr.etd_date_formatted || hdr.order_date_formatted}</span>
                  </div>
                  {hdr.eta_date_formatted && (
                    <div>
                      <span className="inline-block w-28 text-slate-600">วันที่ส่งถึง:</span>
                      <span className="font-mono">{hdr.eta_date_formatted}</span>
                    </div>
                  )}
                  <div>
                    <span className="inline-block w-28 text-slate-600">รหัสลูกค้า:</span>
                    <strong className="font-mono text-red-700">
                      {formatCustomerCodeWithHyphen(hdr.CNOOM1)}
                    </strong>
                  </div>
                  <div>
                    <span className="inline-block w-28 text-slate-600">ชื่อลูกค้า:</span>
                    <strong className="text-slate-900">{hdr.customer_name}</strong>
                  </div>
                  {(hdr.customer_address1 || hdr.customer_address2) && (
                    <div>
                      <span className="inline-block w-28 text-slate-600">ที่อยู่:</span>
                      <span className="text-slate-700">
                        {[hdr.customer_address1, hdr.customer_address2].filter(Boolean).join(" ")}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div>
                    <span className="inline-block w-28 text-slate-600">บริษัท / สาขา:</span>
                    <span>
                      {(hdr.CMPOM1 || "99").trim()} / {(hdr.BRNOM1 || "00").trim()}
                    </span>
                  </div>
                  <div>
                    <span className="inline-block w-28 text-slate-600">ประเภทการขาย:</span>
                    <span className="font-mono font-semibold">
                      {(hdr.CMPOM1 || "99").trim()}-{(hdr.DEPOM1 || "62").trim()}
                      {hdr.department_name ? ` (${hdr.department_name})` : ""}
                    </span>
                  </div>
                  {sampleNo > 0 && (
                    <div>
                      <span className="inline-block w-28 text-slate-600">เลขตัวอย่างแบบ:</span>
                      <span className="font-mono font-semibold">{String(sampleNo).padStart(6, "0")}</span>
                    </div>
                  )}
                  <div>
                    <span className="inline-block w-28 text-slate-600">การชำระเงิน:</span>
                    <span>
                      {hdr.PTYOM1 === "S" ? "เงินสด" : `เงินเชื่อ · เครดิต ${hdr.CRTOM1 ?? 30} วัน`}
                    </span>
                  </div>
                  <div>
                    <span className="inline-block w-28 text-slate-600">วิธีส่ง / เส้นทาง:</span>
                    <span>
                      {hdr.SPROM1 === "S" ? "ทางเรือ" : hdr.SPROM1 === "A" ? "ทางอากาศ" : "ทางบก"} · เส้นทาง{" "}
                      {(hdr.STOOM1 || "01").trim()}
                    </span>
                  </div>
                  {hdr.SEROM1 && (
                    <div>
                      <span className="inline-block w-28 text-slate-600">เลขตัวถัง / รุ่นรถ:</span>
                      <span className="font-mono">
                        {hdr.SEROM1} {hdr.STYOM1 || ""}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="inline-block w-28 text-slate-600">สถานะใบสั่งขาย:</span>
                    <strong>{hdr.is_cancelled ? "ยกเลิก" : "ปกติ"}</strong>
                  </div>
                </div>
              </div>

              <div className="border border-slate-300 rounded overflow-hidden mb-3">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 border-b border-slate-300">
                    <tr className="h-7 text-[11px] text-slate-700">
                      <th className="py-1 px-2 text-center w-10">ลำดับ</th>
                      <th className="py-1 px-2 font-mono w-28">รหัสสินค้า</th>
                      <th className="py-1 px-2">รายการสินค้า</th>
                      <th className="py-1 px-2 text-center w-14">คลัง</th>
                      <th className="py-1 px-2 text-right w-24">จำนวนสั่ง</th>
                      <th className="py-1 px-2 text-right w-18">เผื่อผลิต</th>
                      <th className="py-1 px-2 text-right w-18">ค้างส่ง</th>
                      <th className="py-1 px-2 text-right w-24">ราคา/หน่วย</th>
                      <th className="py-1 px-2 text-right w-28">จำนวนเงิน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedOrder.items?.map((it: any, i: number) => {
                      const shippedMark = it.is_locked && !hdr.is_cancelled ? "*" : ""
                      const qtyLabel =
                        Number(it.qty2) > 0
                          ? `${it.order_qty} ${it.unit1 || ""} / ${it.qty2} ${it.unit2 || ""}`
                          : `${it.order_qty} ${it.unit1 || ""}`.trim()
                      const prodLabel =
                        Number(it.prod_qty2) > 0
                          ? `${it.prod_qty1 || 0}/${it.prod_qty2 || 0}`
                          : `${it.prod_qty1 || 0}`
                      const lineTotal = Number(it.total_amount || 0) + Number(it.prod_extra_amount || 0)
                      return (
                        <tr key={i} className="h-7">
                          <td className="py-1 px-2 text-center font-mono">
                            {it.seq_no}
                            {shippedMark}
                          </td>
                          <td className="py-1 px-2 font-mono font-medium">{it.product_code}</td>
                          <td className="py-1 px-2">
                            {it.product_name}
                            {it.color_code ? ` (สี ${it.color_code})` : ""}
                          </td>
                          <td className="py-1 px-2 text-center font-mono">{it.warehouse || "MKS"}</td>
                          <td className="py-1 px-2 text-right font-mono">{qtyLabel}</td>
                          <td className="py-1 px-2 text-right font-mono">{prodLabel}</td>
                          <td className="py-1 px-2 text-right font-mono">{it.balance_qty}</td>
                          <td className="py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</td>
                          <td className="py-1 px-2 text-right font-mono font-semibold">
                            {formatCurrency(lineTotal)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {(hdr.RE1OM1 || hdr.RE2OM1 || hdr.RE3OM1) && (
                <div className="border border-slate-300 p-2.5 rounded mb-3 bg-slate-50/30 text-[11px]">
                  <span className="font-semibold text-slate-600 mr-2">หมายเหตุ:</span>
                  <span>{[hdr.RE1OM1, hdr.RE2OM1, hdr.RE3OM1].filter(Boolean).join(" / ")}</span>
                </div>
              )}

              <div className="grid grid-cols-12 gap-4 border border-slate-300 p-3 rounded mb-6 bg-slate-50/50 items-end">
                <div className="col-span-7">
                  <span className="text-slate-500 text-[11px] block">จำนวนเงินตัวอักษร:</span>
                  <strong className="text-slate-800">( {thaiBahtText(selectedOrder.total_amount)} )</strong>
                  <div className="text-[10px] text-slate-500 mt-1">
                    หมายเหตุ: เครื่องหมาย * หมายถึงรายการที่มีการตัดส่งสินค้าแล้ว
                  </div>
                </div>
                <div className="col-span-5 space-y-1 text-right">
                  <div className="flex justify-between">
                    <span className="text-slate-600">รวมเงินก่อนภาษี:</span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(selectedOrder.before_vat ?? selectedOrder.total_amount)} บาท
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ภาษีมูลค่าเพิ่ม ({selectedOrder.vat_pct ?? 7}%):</span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(selectedOrder.vat_amount ?? 0)} บาท
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-1">
                    <span className="font-bold text-slate-800">รวมเงินทั้งสิ้น:</span>
                    <strong className="font-mono text-sm text-blue-800">
                      {formatCurrency(selectedOrder.total_amount)} บาท
                    </strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-4 text-center text-[11px]">
                <div className="border-t border-dashed border-slate-400 pt-2">
                  <div className="font-semibold text-slate-700">ผู้จัดทำ</div>
                  <div className="text-slate-500 mt-4">วันที่ ......../......../........</div>
                </div>
                <div className="border-t border-dashed border-slate-400 pt-2">
                  <div className="font-semibold text-slate-700">ผู้อนุมัติ</div>
                  <div className="text-slate-500 mt-4">วันที่ ......../......../........</div>
                </div>
                <div className="border-t border-dashed border-slate-400 pt-2">
                  <div className="font-semibold text-slate-700">ผู้รับคำสั่งซื้อ</div>
                  <div className="text-slate-500 mt-4">วันที่ ......../......../........</div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
