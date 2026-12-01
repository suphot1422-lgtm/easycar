"use client"

import React, { useState } from "react"
import { FileText, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Apm210DetailResponse, formatDocNo6, formatMoney, paymentTypeLabel, thaiBahtText } from "./types"

interface PrintModalProps {
  open: boolean
  detail: Apm210DetailResponse | null
  onClose: () => void
}

export function Apm210PrintModal({ open, detail, onClose }: PrintModalProps) {
  const [printTab, setPrintTab] = useState<"voucher" | "gl">("voucher")
  if (!open || !detail) return null
  const h = detail.header
  const totalDr = detail.gl_entries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
  const totalCr = detail.gl_entries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)

  const settledMap = new Map<
    string,
    {
      invoice_no: string
      invoice_date: string
      po_no?: number
      due_date: string
      invoice_amount: number
      net_paid: number
      discount: number
      wht: number
    }
  >()
  for (const inv of detail.invoices) {
    const ldc = String(inv.line_doc_code || "").trim()
    const key = (inv.invoice_no || "").trim() || "__ADVANCE__"
    if (!settledMap.has(key)) {
      settledMap.set(key, {
        invoice_no: inv.invoice_no || "",
        invoice_date: inv.invoice_date || "",
        po_no: inv.po_no,
        due_date: inv.due_date || "",
        invoice_amount: Number(inv.invoice_amount || 0),
        net_paid: 0,
        discount: 0,
        wht: 0,
      })
    }
    const cur = settledMap.get(key)!
    if (["170", "171"].includes(ldc)) cur.net_paid += Number(inv.pay_amount || 0)
    else if (["172", "173", "132", "136"].includes(ldc)) cur.discount += Number(inv.pay_amount || 0)
    else if (["158", "159"].includes(ldc)) cur.wht += Number(inv.pay_amount || 0)
  }
  const settledInvoices = Array.from(settledMap.values()).filter(
    (x) => x.invoice_no !== "" || x.net_paid > 0
  )
  const netPaid = Number(h.amount || 0)

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:p-0 print:bg-white">
      <div className="bg-white text-slate-900 rounded-lg shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-auto print:shadow-none print:max-h-none print:w-full">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 print:hidden">
          <div className="font-bold text-sm">ตัวอย่างพิมพ์ใบสำคัญจ่ายเงินสด</div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={printTab === "voucher" ? "default" : "outline"}
              onClick={() => setPrintTab("voucher")}
              className="h-7 text-xs gap-1"
            >
              <FileText className="w-3.5 h-3.5" /> ใบสำคัญจ่าย
            </Button>
            <Button
              type="button"
              size="sm"
              variant={printTab === "gl" ? "default" : "outline"}
              onClick={() => setPrintTab("gl")}
              className="h-7 text-xs gap-1"
            >
              <FileText className="w-3.5 h-3.5" /> รายการลงบัญชี
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                printElement(
                  printTab === "gl" ? "apm210-print-gl" : "apm210-print-voucher",
                  printTab === "gl" ? `รายการลงบัญชี_${formatDocNo6(h.payment_no)}` : `ใบสำคัญจ่ายเงินสด_${formatDocNo6(h.payment_no)}`
                )
              }
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์เอกสาร
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">
              <X className="w-3.5 h-3.5 mr-1" /> ปิดหน้าต่าง
            </Button>
          </div>
        </div>

        {printTab === "gl" ? (
          <div className="p-5 bg-slate-100">
            <StandardGlPrintView
              id="apm210-print-gl"
              companyName={h.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
              voucherTitle="ใบสำคัญจ่ายเงินสด และรายการลงบัญชีแยกประเภท"
              docNo={formatDocNo6(h.payment_no)}
              docDate={h.payment_date}
              metaLines={[
                { label: "ผู้จำหน่าย/ผู้รับเงิน", value: `${h.vendor_code} — ${h.payee_name}` },
                { label: "วิธีชำระเงิน", value: paymentTypeLabel(h.payment_type) },
                { label: "คำอธิบาย", value: h.narrative },
              ]}
              lines={detail.gl_entries || []}
            />
          </div>
        ) : (
        <div id="apm210-print-voucher" className="p-8 text-xs space-y-4">
          {/* หัวบริษัทและชื่อเอกสาร */}
          <div className="text-center space-y-0.5">
            <div className="font-bold text-base">
              {h.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
            </div>
            {(h.company_addr1 || h.company_addr2) && (
              <div className="text-[11px] text-slate-600">
                {[h.company_addr1, h.company_addr2].filter(Boolean).join(" ")}
                {h.company_tax_id ? ` | เลขประจำตัวผู้เสียภาษี ${h.company_tax_id}` : ""}
              </div>
            )}
            <div className="text-sm font-bold underline pt-1">
              ใบสำคัญจ่ายเงินสด
            </div>
          </div>

          {/* ข้อมูลหัวใบสำคัญ */}
          <div className="grid grid-cols-12 gap-x-4 gap-y-1.5 border border-slate-400 p-3 rounded">
            <div className="col-span-8">
              <span className="text-slate-600">จ่ายให้: </span>
              <strong className="font-mono mr-2">{h.vendor_code}</strong>
              <strong>{h.payee_name}</strong>
            </div>
            <div className="col-span-4 text-right">
              <span className="text-slate-600">เลขที่ใบสำคัญ: </span>
              <strong className="font-mono text-sm">{formatDocNo6(h.payment_no)}</strong>
            </div>

            <div className="col-span-8">
              <span className="text-slate-600">ที่อยู่: </span>
              <span>{[h.vendor_addr1, h.vendor_addr2].filter(Boolean).join(" ") || "-"}</span>
            </div>
            <div className="col-span-4 text-right">
              <span className="text-slate-600">วันที่เอกสาร: </span>
              <strong className="font-mono">{h.payment_date}</strong>
            </div>

            <div className="col-span-8">
              <span className="text-slate-600">คำอธิบายรายการ: </span>
              <span>{h.narrative || "-"}</span>
            </div>
            <div className="col-span-4 text-right">
              <span className="text-slate-600">เงื่อนไขชำระ: </span>
              <strong>{h.credit_days > 0 ? `${h.credit_days} วัน` : "เงินสด / ทันที"}</strong>
            </div>

            <div className="col-span-4">
              <span className="text-slate-600">วิธีชำระ: </span>
              <strong>{paymentTypeLabel(h.payment_type)}</strong>
            </div>
            <div className="col-span-4">
              <span className="text-slate-600">ธนาคาร / เลขที่เช็ค: </span>
              <strong className="font-mono">
                {h.bank_code} {h.cheque_no ? `/ ${h.cheque_no}` : ""}
              </strong>
            </div>
            <div className="col-span-4 text-right">
              <span className="text-slate-600">วันที่เช็ค: </span>
              <strong className="font-mono">{h.cheque_date || "-"}</strong>
            </div>
          </div>

          {/* ตารางรายละเอียดใบกำกับที่ตัดจ่าย */}
          <div>
            <div className="font-bold mb-1">รายละเอียดใบกำกับภาษี / หนี้ที่ชำระ</div>
            <table className="w-full border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1 text-left">เลขที่ใบกำกับ</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-24">วันที่</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-24">เลขที่ใบสั่งซื้อ</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-24">ครบกำหนด</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">ยอดตามบิล</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">ยอดตัดจ่าย</th>
                </tr>
              </thead>
              <tbody>
                {settledInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="border border-slate-400 px-2 py-2 text-center text-slate-500">
                      จ่ายล่วงหน้า / ไม่ระบุเลขที่ใบกำกับภาษี ({formatMoney(netPaid)} บาท)
                    </td>
                  </tr>
                ) : (
                  settledInvoices.map((inv, i) => (
                    <tr key={i}>
                      <td className="border border-slate-400 px-2 py-1">
                        <div className="font-mono font-semibold">{inv.invoice_no || "จ่ายล่วงหน้า"}</div>
                        {(inv.discount > 0 || inv.wht > 0) && (
                          <div className="text-[10px] text-slate-600">
                            {inv.discount > 0 ? `ส่วนลด ${formatMoney(inv.discount)}` : ""}
                            {inv.discount > 0 && inv.wht > 0 ? " | " : ""}
                            {inv.wht > 0 ? `หัก ณ ที่จ่าย ${formatMoney(inv.wht)}` : ""}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                        {inv.invoice_date || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                        {inv.po_no && inv.po_no > 0 ? inv.po_no : "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                        {inv.due_date || "-"}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                        {formatMoney(inv.invoice_amount)}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-right font-mono font-bold">
                        {formatMoney(inv.net_paid)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={4} className="border border-slate-400 px-2 py-1.5">
                    จำนวนเงินตัวอักษร: <span className="ml-1">{thaiBahtText(netPaid)}</span>
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-right">ยอดจ่ายสุทธิ</td>
                  <td className="border border-slate-400 px-2 py-1.5 text-right font-mono text-sm">
                    {formatMoney(netPaid)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* ตารางการลงบัญชีแยกประเภท */}
          <div>
            <div className="font-bold mb-1">รายการลงบัญชีแยกประเภท</div>
            <table className="w-full border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1 text-left">คำอธิบาย / ชื่อบัญชี</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-20">สาขา/แผนก</th>
                  <th className="border border-slate-400 px-2 py-1 text-center w-28">รหัสผังบัญชี</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">เดบิต</th>
                  <th className="border border-slate-400 px-2 py-1 text-right w-28">เครดิต</th>
                </tr>
              </thead>
              <tbody>
                {detail.gl_entries.map((g, i) => (
                  <tr key={i}>
                    <td className="border border-slate-400 px-2 py-1">
                      {g.narrative || g.account_name}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                      {g.prefix_code}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-center font-mono">
                      {g.account_code}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                      {g.debit_amount > 0 ? formatMoney(g.debit_amount) : ""}
                    </td>
                    <td className="border border-slate-400 px-2 py-1 text-right font-mono">
                      {g.credit_amount > 0 ? formatMoney(g.credit_amount) : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={3} className="border border-slate-400 px-2 py-1 text-right">รวมทั้งสิ้น</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(totalDr)}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(totalCr)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* ลายเซ็น 4 ช่องตามแบบฟอร์มใบสำคัญจ่าย */}
          <div className="grid grid-cols-4 gap-4 pt-8 text-center">
            <div>
              <div className="border-b border-slate-500 h-8 mb-1" />
              <div>ผู้จัดทำ</div>
            </div>
            <div>
              <div className="border-b border-slate-500 h-8 mb-1" />
              <div>ผู้ตรวจสอบ</div>
            </div>
            <div>
              <div className="border-b border-slate-500 h-8 mb-1" />
              <div>ผู้อนุมัติ</div>
            </div>
            <div>
              <div className="border-b border-slate-500 h-8 mb-1" />
              <div>ผู้รับเงิน</div>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  )
}
