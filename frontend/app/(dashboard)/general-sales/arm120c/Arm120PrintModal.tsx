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
  formatCustomerCodeWithHyphen,
  formatOrderNo6,
  formatPaymentTypeLabel,
  formatShipMethodLabel,
  formatVatModeLabel,
  fmtPrice2Or3,
} from "./types"

interface Arm120PrintModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  selectedOrder: any
  onMarkPrinted: () => void
}

export function Arm120PrintModal({
  open,
  onOpenChange,
  selectedOrder,
  onMarkPrinted,
}: Arm120PrintModalProps) {
  const hdr = selectedOrder?.header || {}
  const ordNoFmt = formatOrderNo6(hdr.ORDOM1)
  const sampleNo = Number(hdr.RSPOT1 || hdr.design_sample_no || 0)
  const rawItems: any[] = Array.isArray(selectedOrder?.items) ? selectedOrder.items : []
  const printableItems = hdr.is_cancelled
    ? rawItems
    : rawItems.filter((it) => (it.status || "A") !== "I")

  const cmp = String(hdr.CMPOM1 || "99").trim()
  const brn = String(hdr.BRNOM1 || "00").trim()
  const dep = String(hdr.DEPOM1 || "62").trim()
  const vatFlag = String(hdr.PSHOM1 || "Y").trim().toUpperCase()
  const vatPct = selectedOrder?.vat_pct ?? (vatFlag === "N" ? 0 : 7)
  const vatModeText = formatVatModeLabel(vatFlag, vatPct)

  const companyHeader = hdr.company_name
    ? `${hdr.company_name}${hdr.branch_name ? ` (${hdr.branch_name})` : ""}`
    : "บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)"

  const approvalNotes = [hdr.NT1OM1, hdr.NT2OM1, hdr.NT3OM1]
    .map((v: any) => String(v || "").trim())
    .filter(Boolean)

  const headerRemarks = [hdr.RE1OM1, hdr.RE2OM1, hdr.RE3OM1]
    .map((v: any) => String(v || "").trim())
    .filter(Boolean)

  const handlePrintClick = () => {
    onMarkPrinted()
    printElement("printable-area-120", `ใบคำสั่งซื้อลูกค้า_${ordNoFmt}`)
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
              พิมพ์ซ้ำใบคำสั่งซื้อลูกค้าเลขที่:{" "}
              <strong className="font-mono text-blue-700 text-base">{ordNoFmt}</strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 border-slate-300"
                onClick={handlePrintClick}
              >
                <Printer className="h-3.5 w-3.5" /> สั่งพิมพ์
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => onOpenChange(false)}
              >
                ปิดหน้าต่าง (F12)
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 bg-slate-100/90 dark:bg-slate-900/90">
          {selectedOrder && (
            <div
              id="printable-area-120"
              className="bg-white text-slate-900 p-8 shadow-xl rounded-sm max-w-[210mm] mx-auto text-xs font-sans border border-slate-200"
            >
              <div className="text-center border-b border-slate-400 pb-2.5 mb-3">
                <div className="text-base font-bold text-slate-900">{companyHeader}</div>
                <div className="text-sm font-bold mt-1 underline">
                  ใบคำสั่งซื้อจากลูกค้า (พิมพ์ซ้ำ)
                </div>
              </div>

              <div className="grid grid-cols-12 border border-slate-400 rounded-xs mb-3 text-[11px]">
                <div className="col-span-6 p-2.5 border-r border-slate-300 space-y-1">
                  <div className="font-bold text-slate-900 text-xs">{hdr.customer_name || "-"}</div>
                  {hdr.customer_address1 && (
                    <div className="text-slate-700">{hdr.customer_address1}</div>
                  )}
                  {hdr.customer_address2 && (
                    <div className="text-slate-700">{hdr.customer_address2}</div>
                  )}
                  <div className="pt-1 border-t border-slate-200 mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
                    <span>
                      <span className="text-slate-500">รหัสลูกค้า: </span>
                      <strong className="font-mono text-red-700">
                        {formatCustomerCodeWithHyphen(hdr.CNOOM1)}
                      </strong>
                    </span>
                    <span>
                      <span className="text-slate-500">การชำระ: </span>
                      <span>{formatPaymentTypeLabel(hdr.PTYOM1, hdr.CRTOM1)}</span>
                    </span>
                    {hdr.salesman_name && (
                      <span>
                        <span className="text-slate-500">พนักงานขาย: </span>
                        <span>{hdr.DTLOM1} {hdr.salesman_name}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="col-span-6 p-2.5 space-y-1 bg-slate-50/40">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">เลขที่ใบสั่งขาย: </span>
                      <strong className="font-mono text-blue-800">{ordNoFmt}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่สั่งขาย: </span>
                      <span className="font-mono">{hdr.order_date_formatted || "-"}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">กำหนดส่งสินค้า: </span>
                      <span className="font-mono">{hdr.etd_date_formatted || hdr.order_date_formatted || "-"}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">สถานะอนุมัติ: </span>
                      <strong>{hdr.so_status_label || "-"}</strong>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">ขนส่ง / เส้นทาง: </span>
                      <span>
                        {formatShipMethodLabel(hdr.SPROM1)} · {hdr.route_name || hdr.STOOM1 || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">คลัง / แผนก: </span>
                      <span className="font-mono">
                        {hdr.WHSOM1 || "MKS"} ({cmp}-{dep})
                      </span>
                    </div>
                  </div>
                  {(sampleNo > 0 || hdr.eta_date_formatted) && (
                    <div className="grid grid-cols-2 gap-2">
                      {sampleNo > 0 && (
                        <div>
                          <span className="text-slate-500">เลขตัวอย่างแบบ: </span>
                          <span className="font-mono">{String(sampleNo).padStart(6, "0")}</span>
                        </div>
                      )}
                      {hdr.eta_date_formatted && (
                        <div>
                          <span className="text-slate-500">วันที่ส่งถึง: </span>
                          <span className="font-mono">{hdr.eta_date_formatted}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="border border-slate-400 rounded-xs overflow-hidden mb-3">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-100 border-b border-slate-400">
                    <tr className="h-7 text-[11px] text-slate-800">
                      <th className="py-1 px-1.5 text-center w-10 border-r border-slate-300">ลำดับ</th>
                      <th className="py-1 px-1.5 font-mono w-28 border-r border-slate-300">รหัสสินค้า</th>
                      <th className="py-1 px-2 border-r border-slate-300">รายการสินค้า / รายละเอียด</th>
                      <th className="py-1 px-1.5 text-right w-24 border-r border-slate-300">จำนวน</th>
                      <th className="py-1 px-1.5 text-right w-24 border-r border-slate-300">
                        ราคา/หน่วย ({hdr.currency_name || "บาท"})
                      </th>
                      <th className="py-1 px-1.5 text-right w-24 border-r border-slate-300">
                        จำนวนเงิน ({hdr.currency_name || "บาท"})
                      </th>
                      <th className="py-1 px-1.5 text-center w-20">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(hdr.SEROM1 || hdr.STYOM1) && (
                      <tr className="bg-slate-50/70 text-[11px]">
                        <td className="py-1 px-1.5 border-r border-slate-300" />
                        <td className="py-1 px-1.5 text-slate-600 font-semibold border-r border-slate-300">
                          เลขตัวถัง/รุ่นรถ
                        </td>
                        <td className="py-1 px-2 font-mono font-semibold border-r border-slate-300">
                          {hdr.SEROM1} {hdr.STYOM1 ? `· ${hdr.STYOM1}` : ""}
                          {hdr.job_description ? ` (${hdr.job_description})` : ""}
                        </td>
                        <td className="border-r border-slate-300" />
                        <td className="border-r border-slate-300" />
                        <td className="border-r border-slate-300" />
                        <td />
                      </tr>
                    )}
                    {printableItems.map((it: any, i: number) => {
                      const shippedMark = it.is_locked && !hdr.is_cancelled ? "*" : ""
                      const q1 = Number(it.order_qty || 0)
                      const q2 = Number(it.qty2 || 0)
                      const onlyUnit2 = q1 === 0 && q2 > 0
                      const mainQty = onlyUnit2 ? q2 : q1
                      const mainUnit = onlyUnit2 ? it.unit2 || "" : it.unit1 || ""
                      const mainPrice = onlyUnit2 ? Number(it.price2 || 0) : Number(it.unit_price || 0)
                      const showSecondRow = q1 > 0 && q2 > 0
                      const lineTotal = Number(it.total_amount || 0) + Number(it.prod_extra_amount || 0)
                      return (
                        <tr key={i} className="h-7 align-top">
                          <td className="py-1 px-1.5 text-center font-mono border-r border-slate-300">
                            {i + 1}
                          </td>
                          <td className="py-1 px-1.5 font-mono font-medium border-r border-slate-300">
                            {it.product_code}
                          </td>
                          <td className="py-1 px-2 border-r border-slate-300">
                            <div>
                              {it.product_name}
                              {it.color_code
                                ? ` (สี ${it.color_code}${it.color_name ? ` ${it.color_name}` : ""})`
                                : ""}
                              {Number(it.discount_pct || 0) > 0 ? ` · ส่วนลด ${it.discount_pct}%` : ""}
                            </div>
                            {it.name_th2 && (
                              <div className="text-[10px] text-slate-600">{it.name_th2}</div>
                            )}
                            {it.ref_note1 && (
                              <div className="text-[10px] text-slate-500">หมายเหตุ: {it.ref_note1}</div>
                            )}
                          </td>
                          <td className="py-1 px-1.5 text-right font-mono border-r border-slate-300">
                            <div>
                              {mainQty} {mainUnit}
                            </div>
                            {showSecondRow && (
                              <div className="text-[10px] text-slate-600">
                                {q2} {it.unit2 || ""}
                              </div>
                            )}
                          </td>
                          <td className="py-1 px-1.5 text-right font-mono border-r border-slate-300">
                            <div>{fmtPrice2Or3(mainPrice)}</div>
                            {showSecondRow && (
                              <div className="text-[10px] text-slate-600">
                                {fmtPrice2Or3(Number(it.price2 || 0))}
                              </div>
                            )}
                          </td>
                          <td className="py-1 px-1.5 text-right font-mono font-semibold border-r border-slate-300">
                            {formatCurrency(lineTotal)}
                          </td>
                          <td className="py-1 px-1.5 text-center font-mono text-[10px] text-slate-700">
                            ({brn}-{dep}){shippedMark}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {(headerRemarks.length > 0 || approvalNotes.length > 0 || hdr.reject_reason_code) && (
                <div className="border border-slate-300 p-2 rounded-xs mb-3 bg-slate-50/30 text-[11px] space-y-1">
                  {headerRemarks.length > 0 && (
                    <div>
                      <span className="font-semibold text-slate-600">หมายเหตุเอกสาร: </span>
                      <span className="text-slate-800">{headerRemarks.join(" / ")}</span>
                    </div>
                  )}
                  {(hdr.reject_reason_code || approvalNotes.length > 0) && (
                    <div>
                      <span className="font-semibold text-slate-600">บันทึกการพิจารณาอนุมัติ: </span>
                      {hdr.reject_reason_code && (
                        <span className="text-rose-700 font-semibold mr-2">
                          [{hdr.reject_reason_code} {hdr.reject_reason_name || ""}]
                        </span>
                      )}
                      <span className="text-slate-800">{approvalNotes.join(" / ")}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-12 gap-4 border border-slate-400 p-3 rounded-xs mb-6 bg-slate-50/50 items-end">
                <div className="col-span-7">
                  <span className="text-slate-500 text-[11px] block">จำนวนเงินตัวอักษร:</span>
                  <strong className="text-slate-800">
                    ( {thaiBahtText(selectedOrder.total_amount)} )
                  </strong>
                  <div className="text-[10px] text-slate-500 mt-1">
                    หมายเหตุ: เครื่องหมาย * หมายถึงรายการที่มีการตัดส่งสินค้าแล้ว
                  </div>
                </div>
                <div className="col-span-5 space-y-1 text-right">
                  {Number(selectedOrder.discount_total || 0) > 0 && (
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>ส่วนลดรวม:</span>
                      <span className="font-mono">{formatCurrency(selectedOrder.discount_total)} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">รวมเงินก่อนภาษี:</span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(selectedOrder.before_vat ?? selectedOrder.total_amount)} บาท
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ภาษีมูลค่าเพิ่ม ({vatModeText}):</span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(selectedOrder.vat_amount ?? 0)} บาท
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-400 pt-1">
                    <span className="font-bold text-slate-800">รวมเงินทั้งสิ้น:</span>
                    <strong className="font-mono text-sm text-blue-800">
                      {formatCurrency(selectedOrder.total_amount)} บาท
                    </strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-6 text-center text-[11px]">
                <div className="border-t border-dashed border-slate-400 pt-2">
                  <div className="font-semibold text-slate-700">ผู้จัดทำ ({hdr.USROM1 || "-"})</div>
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
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
