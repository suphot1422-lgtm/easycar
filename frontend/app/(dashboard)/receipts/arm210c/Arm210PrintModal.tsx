"use client"

import React, { useState } from "react"
import { FileText, Printer, Receipt } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { Arm210PrintData, formatCustCode, formatDocNo6 } from "./types"

interface Arm210PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Arm210PrintData | null
  onPrinted?: () => void
}

export function Arm210PrintModal({ open, onOpenChange, data, onPrinted }: Arm210PrintModalProps) {
  const [printTab, setPrintTab] = useState<"receipt" | "wht" | "gl">("receipt")

  if (!data) return null
  const certWht = (data.wht_records || []).filter((w) => w.wht_mode !== "R" && w.status === "A")

  const handlePrint = () => {
    const targetId =
      printTab === "receipt" ? "arm210-print-receipt" : printTab === "wht" ? "arm210-print-wht" : "arm210-print-gl"
    const title =
      printTab === "receipt"
        ? `ใบเสร็จรับเงิน_${formatDocNo6(data.receipt_no)}`
        : printTab === "wht"
        ? `หนังสือรับรองหักณที่จ่าย_${formatDocNo6(data.receipt_no)}`
        : `ใบสำคัญรับเงิน_${formatDocNo6(data.receipt_no)}`
    printElement(targetId, title)
    if (onPrinted) onPrinted()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900">
        <DialogHeader className="px-5 py-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            <span>ตัวอย่างก่อนพิมพ์ — เลขที่ {data.receipt_prefix}{formatDocNo6(data.receipt_no)}</span>
          </DialogTitle>
          <div className="flex items-center gap-1.5 mr-6">
            <Button
              type="button"
              size="sm"
              variant={printTab === "receipt" ? "default" : "outline"}
              onClick={() => setPrintTab("receipt")}
              className="h-7 text-xs gap-1"
            >
              <Receipt className="w-3.5 h-3.5" /> ใบเสร็จรับเงิน
            </Button>
            {certWht.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant={printTab === "wht" ? "default" : "outline"}
                onClick={() => setPrintTab("wht")}
                className="h-7 text-xs gap-1"
              >
                <FileText className="w-3.5 h-3.5" /> หนังสือรับรอง 50 ทวิ ({certWht.length})
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={printTab === "gl" ? "default" : "outline"}
              onClick={() => setPrintTab("gl")}
              className="h-7 text-xs gap-1"
            >
              <FileText className="w-3.5 h-3.5" /> รายการลงบัญชี
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-5 bg-slate-200/70 dark:bg-slate-950">
          {printTab === "receipt" && (
            <div id="arm210-print-receipt" className="bg-white text-black p-7 mx-auto max-w-[760px] shadow-md border border-slate-300 text-xs space-y-4">
              {/* หัวเอกสาร */}
              <div className="flex justify-between items-start border-b-2 border-black pb-3">
                <div className="space-y-0.5">
                  <div className="text-base font-bold">{data.company_name}</div>
                  <div className="text-[11px] font-semibold">สาขาที่ออกเอกสาร: {data.issuing_branch}</div>
                  {data.order_no && (
                    <div className="text-[11px]">เลขที่สัญญา / อ้างอิง: <span className="font-mono font-semibold">{data.order_no}</span></div>
                  )}
                </div>
                <div className="text-right space-y-0.5">
                  <div className="text-base font-bold">{data.doc_title}</div>
                  <div className="text-xs font-semibold">
                    เลขที่: <span className="font-mono font-bold text-sm">{data.receipt_prefix}{formatDocNo6(data.receipt_no)}</span>
                  </div>
                  <div className="text-xs">วันที่: <span className="font-mono font-semibold">{data.receipt_date}</span></div>
                </div>
              </div>

              {/* ข้อมูลลูกค้าและรถยนต์ */}
              <div className="grid grid-cols-12 gap-3 border border-slate-400 p-3 rounded-xs">
                <div className="col-span-7 space-y-1">
                  <div>
                    <span className="font-bold">ได้รับเงินจาก: </span>
                    <span>{data.customer_name}</span>
                    <span className="ml-2 font-mono text-[11px]">({formatCustCode(data.customer_code)})</span>
                  </div>
                  {data.customer_tax_id && (
                    <div><span className="font-bold">เลขประจำตัวผู้เสียภาษี: </span><span className="font-mono">{data.customer_tax_id}</span></div>
                  )}
                  <div><span className="font-bold">ที่อยู่: </span>{data.customer_address1} {data.customer_address2}</div>
                  {data.owner_name && (
                    <div><span className="font-bold">ผู้ครอบครอง: </span>{data.owner_name}</div>
                  )}
                </div>
                <div className="col-span-5 space-y-1 border-l border-slate-300 pl-3">
                  {data.product_name && <div><span className="font-bold">รุ่นรถ/สินค้า: </span>{data.product_name}</div>}
                  {data.model_code && <div><span className="font-bold">แบบ: </span><span className="font-mono">{data.model_code}</span></div>}
                  {data.chassis_no && <div><span className="font-bold">เลขตัวถัง/แชสซี: </span><span className="font-mono">{data.chassis_no}</span></div>}
                  {data.gl_description && <div><span className="font-bold">หมายเหตุ: </span>{data.gl_description}</div>}
                </div>
              </div>

              {/* ตารางรายการ */}
              <table className="w-full border-collapse border border-black text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-black">
                    <th className="border-r border-black px-2 py-1.5 w-10 text-center">ลำดับ</th>
                    <th className="border-r border-black px-2 py-1.5 text-left">รายการ / เอกสารอ้างอิง</th>
                    <th className="border-r border-black px-2 py-1.5 w-24 text-center">วันที่เอกสาร</th>
                    <th className="px-2 py-1.5 w-32 text-right">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.allocations && data.allocations.length > 0 ? (
                    data.allocations.map((al, i) => (
                      <tr key={`${al.invoice_no}-${i}`} className="border-b border-slate-300">
                        <td className="border-r border-black px-2 py-1.5 text-center font-mono">{i + 1}</td>
                        <td className="border-r border-black px-2 py-1.5">
                          <span className="font-semibold">{data.item_description}</span>
                          <span className="ml-2 font-mono text-[11px]">(อ้างอิงใบกำกับ: {al.invoice_no})</span>
                        </td>
                        <td className="border-r border-black px-2 py-1.5 text-center font-mono">{al.invoice_date || "-"}</td>
                        <td className="px-2 py-1.5 text-right font-mono">{formatCurrency(al.amount_paid)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-b border-slate-300">
                      <td className="border-r border-black px-2 py-2 text-center font-mono">1</td>
                      <td className="border-r border-black px-2 py-2 font-semibold">{data.item_description}</td>
                      <td className="border-r border-black px-2 py-2 text-center font-mono">{data.receipt_date}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatCurrency(data.subtotal_amount)}</td>
                    </tr>
                  )}
                  {data.has_vat_line && (
                    <>
                      <tr className="border-b border-slate-300 bg-slate-50/50">
                        <td colSpan={3} className="border-r border-black px-2 py-1 text-right font-semibold">มูลค่าสินค้า / บริการก่อนภาษีมูลค่าเพิ่ม</td>
                        <td className="px-2 py-1 text-right font-mono">{formatCurrency(data.subtotal_amount)}</td>
                      </tr>
                      <tr className="border-b border-slate-300 bg-slate-50/50">
                        <td colSpan={3} className="border-r border-black px-2 py-1 text-right font-semibold">ภาษีมูลค่าเพิ่ม 7%</td>
                        <td className="px-2 py-1 text-right font-mono">{formatCurrency(data.vat_amount)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
                <tfoot>
                  {(() => {
                    const allocSum =
                      data.allocations && data.allocations.length > 0
                        ? Number(data.allocations.reduce((s, al) => s + (al.amount_paid || 0), 0).toFixed(2))
                        : data.total_amount
                    const displayTotal = allocSum > 0 ? allocSum : data.total_amount
                    return (
                      <tr className="border-t-2 border-black bg-slate-100 font-bold">
                        <td colSpan={3} className="border-r border-black px-2 py-2">
                          รวมเป็นเงินตัวอักษร: ({thaiBahtText(displayTotal)})
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-sm">{formatCurrency(displayTotal)}</td>
                      </tr>
                    )
                  })()}
                </tfoot>
              </table>

              {/* วิธีรับเงิน */}
              <div className="border border-slate-400 p-2.5 rounded-xs space-y-1 text-[11px]">
                <div>
                  <span className="font-bold">ชำระโดย: </span>
                  <span className="font-semibold">{data.payment_type_name}</span>
                  {data.payment_type !== "1" && (
                    <span className="ml-3">
                      ธนาคาร: <strong>{data.bank_name || data.bank_code || "-"}</strong>
                      {data.cheque_no && <span className="ml-3">เลขที่เช็ค/อ้างอิง: <strong className="font-mono">{data.cheque_no}</strong></span>}
                      {data.cheque_date && <span className="ml-3">ลงวันที่: <strong className="font-mono">{data.cheque_date}</strong></span>}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-600">
                  หมายเหตุ: กรณีรับชำระเป็นเช็ค ใบเสร็จรับเงินฉบับนี้จะสมบูรณ์ต่อเมื่อบริษัทฯ ได้รับเงินตามเช็คเรียบร้อยแล้ว
                </div>
              </div>

              {/* ลายเซ็น */}
              <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                <div>
                  <div className="border-b border-dotted border-black mb-1 h-6" />
                  <div>ผู้จ่ายเงิน / ลูกค้า</div>
                  <div className="text-[10px] text-slate-500">วันที่ ____/____/____</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-black mb-1 h-6" />
                  <div>ผู้รับเงิน / การเงิน</div>
                  <div className="text-[10px] text-slate-500">วันที่ {data.receipt_date}</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-black mb-1 h-6" />
                  <div>ผู้มีอำนาจลงนาม / ตรวจสอบ</div>
                  <div className="text-[10px] text-slate-500">วันที่ ____/____/____</div>
                </div>
              </div>
            </div>
          )}

          {printTab === "wht" && certWht.length > 0 && (
            <div id="arm210-print-wht" className="space-y-6">
              {certWht.map((w, idx) => (
                <div key={`${w.id}-${idx}`} className="bg-white text-black p-7 mx-auto max-w-[760px] shadow-md border border-slate-300 text-xs space-y-4">
                  <div className="flex justify-between items-start border-b-2 border-black pb-2">
                    <div>
                      <div className="text-sm font-bold">หนังสือรับรองการหักภาษี ณ ที่จ่าย</div>
                      <div className="text-[11px]">ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">แบบ {w.wht_mode === "A" ? "ภ.ง.ด.3" : "ภ.ง.ด.53"}</div>
                      <div className="font-mono text-[11px]">เล่มที่/เลขที่: {formatDocNo6(data.receipt_no)}/{idx + 1}</div>
                    </div>
                  </div>

                  <div className="border border-black p-2.5 space-y-1">
                    <div className="font-bold underline">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</div>
                    <div>ชื่อ: {data.company_name} ({data.issuing_branch})</div>
                  </div>

                  <div className="border border-black p-2.5 space-y-1">
                    <div className="font-bold underline">ผู้ถูกหักภาษี ณ ที่จ่าย</div>
                    <div>ชื่อ: <strong>{w.payee_name}</strong></div>
                    <div>เลขประจำตัวผู้เสียภาษี: <span className="font-mono">{w.tax_id || "-"}</span></div>
                    <div>ที่อยู่: {w.address1} {w.address2}</div>
                  </div>

                  <table className="w-full border-collapse border border-black text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-black">
                        <th className="border-r border-black px-2 py-1.5 text-left">ประเภทเงินได้พึงประเมินที่จ่าย</th>
                        <th className="border-r border-black px-2 py-1.5 w-24 text-center">วันเดือนปีที่จ่าย</th>
                        <th className="border-r border-black px-2 py-1.5 w-28 text-right">จำนวนเงินที่จ่าย</th>
                        <th className="px-2 py-1.5 w-28 text-right">ภาษีที่หักและนำส่งไว้</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-black">
                        <td className="border-r border-black px-2 py-2">{w.income_type_name || "ค่าส่งเสริมการขาย / ค่าบริการ"} (อัตรา {w.wht_rate}%)</td>
                        <td className="border-r border-black px-2 py-2 text-center font-mono">{w.pay_date || data.receipt_date}</td>
                        <td className="border-r border-black px-2 py-2 text-right font-mono">{formatCurrency(w.base_amount)}</td>
                        <td className="px-2 py-2 text-right font-mono font-bold">{formatCurrency(w.wht_amount)}</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 font-bold">
                        <td colSpan={3} className="border-r border-black px-2 py-1.5">
                          รวมเงินภาษีที่หักนำส่ง (ตัวอักษร): ({thaiBahtText(w.wht_amount)})
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono">{formatCurrency(w.wht_amount)}</td>
                      </tr>
                    </tfoot>
                  </table>

                  <div className="flex justify-end pt-6 text-center text-[11px]">
                    <div className="w-60">
                      <div className="border-b border-dotted border-black mb-1 h-6" />
                      <div>ผู้จ่ายเงิน / ผู้มีอำนาจลงนาม</div>
                      <div>วันที่ {w.cert_date || data.receipt_date}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {printTab === "gl" && (
            <div id="arm210-print-gl" className="bg-white text-black p-7 mx-auto max-w-[760px] shadow-md border border-slate-300 text-xs space-y-4">
              <div className="flex justify-between items-start border-b-2 border-black pb-2">
                <div>
                  <div className="text-base font-bold">{data.company_name}</div>
                  <div className="text-[11px]">สาขา: {data.branch_name}</div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold">ใบสำคัญรับเงิน และรายการลงบัญชีแยกประเภท</div>
                  <div className="font-mono text-xs">เลขที่: {formatDocNo6(data.receipt_no)} | วันที่: {data.receipt_date}</div>
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div><strong>ลูกหนี้:</strong> {formatCustCode(data.customer_code)} — {data.customer_name}</div>
                <div><strong>วิธีชำระเงิน:</strong> {data.payment_type_name} {data.bank_name ? `(${data.bank_name})` : ""} {data.cheque_no ? `เลขที่เช็ค ${data.cheque_no}` : ""}</div>
                {data.gl_description && <div><strong>คำอธิบาย:</strong> {data.gl_description}</div>}
              </div>

              <table className="w-full border-collapse border border-black text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-black">
                    <th className="border-r border-black px-2 py-1 w-10 text-center">ลำดับ</th>
                    <th className="border-r border-black px-2 py-1 w-20 text-center">แผนก</th>
                    <th className="border-r border-black px-2 py-1 w-24 text-center">รหัสบัญชี</th>
                    <th className="border-r border-black px-2 py-1 text-left">ชื่อบัญชี / คำอธิบาย</th>
                    <th className="border-r border-black px-2 py-1 w-28 text-right">เดบิต (บาท)</th>
                    <th className="px-2 py-1 w-28 text-right">เครดิต (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.gl_lines || []).map((g, idx) => (
                    <tr key={`${g.account_code}-${idx}`} className="border-b border-slate-300">
                      <td className="border-r border-black px-2 py-1 text-center font-mono">{idx + 1}</td>
                      <td className="border-r border-black px-2 py-1 text-center font-mono">{g.prefix_code}</td>
                      <td className="border-r border-black px-2 py-1 text-center font-mono">{g.account_code}</td>
                      <td className="border-r border-black px-2 py-1">
                        <div className="font-medium">{g.account_name || g.description}</div>
                        {g.account_name && g.description && g.description !== g.account_name && (
                          <div className="text-[10px] text-slate-600">{g.description}</div>
                        )}
                      </td>
                      <td className="border-r border-black px-2 py-1 text-right font-mono">{g.debit > 0 ? formatCurrency(g.debit) : "-"}</td>
                      <td className="px-2 py-1 text-right font-mono">{g.credit > 0 ? formatCurrency(g.credit) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-black">
                    <td colSpan={4} className="border-r border-black px-2 py-1.5 text-right">รวมทั้งสิ้น</td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">
                      {formatCurrency((data.gl_lines || []).reduce((s, g) => s + (g.debit || 0), 0))}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">
                      {formatCurrency((data.gl_lines || []).reduce((s, g) => s + (g.credit || 0), 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3 bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
            <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์เอกสาร
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
