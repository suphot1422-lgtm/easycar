"use client"

import React, { useState } from "react"
import { FileText, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import {
  App210ChequeItem,
  App210FormState,
  App210GlLine,
  App210SettledInvoice,
  formatDocNo6,
  formatMoney,
  getTodayDmy,
  thaiBahtText,
} from "./types"

interface PrintModalProps {
  open: boolean
  mode: "voucher" | "report"
  companyLabel: string
  branchLabel: string
  form: App210FormState
  invoices: App210SettledInvoice[]
  glEntries: App210GlLine[]
  reportItems: App210ChequeItem[]
  dateFrom: string
  dateTo: string
  onClose: () => void
}

export function App210PrintModal({
  open,
  mode,
  companyLabel,
  branchLabel,
  form,
  invoices,
  glEntries,
  reportItems,
  dateFrom,
  dateTo,
  onClose,
}: PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const totalDr = glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
  const totalCr = glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)
  const reportSum = reportItems.reduce((s, r) => s + Number(r.amount || 0), 0)
  const showGlTab = mode === "voucher" && glEntries.length > 0

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] p-0 overflow-hidden flex flex-col gap-0">
        <div className="px-4 py-3 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between print:hidden">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {mode === "voucher"
              ? "ตัวอย่างก่อนพิมพ์ — ใบสำคัญตัดเช็คขึ้นเงิน"
              : "ตัวอย่างก่อนพิมพ์ — รายงานตรวจสอบการจ่ายชำระและตัดเช็คขึ้นเงิน"}
          </DialogTitle>
          <div className="flex items-center gap-2">
            {showGlTab && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant={printTab === "doc" ? "default" : "outline"}
                  onClick={() => setPrintTab("doc")}
                  className="h-7 text-xs gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> ใบสำคัญตัดเช็ค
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
              </>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (showGlTab && printTab === "gl") {
                  printElement("app210-print-gl", `รายการลงบัญชี_${form.cheque_no || ""}`)
                } else {
                  printElement("app210-print-doc", "ใบสำคัญตัดเช็คขึ้นเงิน")
                }
              }}
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์เอกสาร
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs gap-1">
              <X className="w-3.5 h-3.5" /> ปิดหน้าต่าง
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6 bg-white text-slate-900 text-xs space-y-4">
          {showGlTab && printTab === "gl" ? (
            <StandardGlPrintView
              id="app210-print-gl"
              companyName={companyLabel || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={branchLabel || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญตัดเช็คขึ้นเงิน และรายการลงบัญชีแยกประเภท"
              docNo={form.gl_voucher_no ? formatDocNo6(form.gl_voucher_no) : formatDocNo6(form.next_gl_voucher_no)}
              docDate={form.clear_date}
              metaLines={[
                { label: "เลขที่เช็ค", value: `${form.cheque_no} (ลงวันที่ ${form.cheque_date})` },
                { label: "ผู้รับเงิน", value: `${form.vendor_code || ""} ${form.vendor_name || ""}`.trim() },
              ]}
              lines={glEntries}
            />
          ) : (
          <div id="app210-print-doc" className="space-y-4">
          {/* หัวกระดาษมาตรฐาน */}
          <div className="border-b-2 border-slate-800 pb-3 flex items-start justify-between">
            <div>
              <div className="text-base font-bold">{companyLabel}</div>
              <div className="text-xs text-slate-700 mt-0.5">สาขา: {branchLabel}</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold">
                {mode === "voucher"
                  ? "ใบสำคัญตัดเช็คขึ้นเงินกับธนาคาร"
                  : "รายงานตรวจสอบการจ่ายชำระและตัดเช็คขึ้นเงิน"}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">วันที่พิมพ์: {getTodayDmy()}</div>
              {mode === "report" && (
                <div className="text-[11px] text-slate-600">
                  ช่วงวันที่เช็ค: {dateFrom || "ทั้งหมด"} ถึง {dateTo || "ทั้งหมด"}
                </div>
              )}
            </div>
          </div>

          {mode === "voucher" ? (
            <>
              <div className="grid grid-cols-3 gap-2 border border-slate-300 rounded p-3 bg-slate-50/50">
                <div>
                  <span className="text-slate-600">เลขที่ใบสำคัญบัญชี: </span>
                  <strong className="font-mono">
                    {form.gl_voucher_no ? formatDocNo6(form.gl_voucher_no) : formatDocNo6(form.next_gl_voucher_no)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600">วันที่ตัดเช็คขึ้นเงิน: </span>
                  <strong className="font-mono">{form.clear_date}</strong>
                </div>
                <div>
                  <span className="text-slate-600">สถานะเช็ค: </span>
                  <strong>{form.clear_status === "Y" ? "ขึ้นเงินแล้ว" : "รอตัดขึ้นเงิน"}</strong>
                </div>
                <div>
                  <span className="text-slate-600">เลขที่เช็ค: </span>
                  <strong className="font-mono">{form.cheque_no}</strong>
                </div>
                <div>
                  <span className="text-slate-600">วันที่หน้าเช็ค: </span>
                  <strong className="font-mono">{form.cheque_date}</strong>
                </div>
                <div>
                  <span className="text-slate-600">ชนิดนำฝาก / ธนาคาร: </span>
                  <strong>
                    {form.payin_type === "U" ? "ข้ามเขต" : "ในเขต"} / {form.bank_code} {form.bank_name}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-600">ผู้รับเงิน / เจ้าหนี้: </span>
                  <strong>
                    {form.vendor_code} — {form.vendor_name}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600">ใบสำคัญจ่ายอ้างอิง: </span>
                  <strong className="font-mono">
                    {form.payment_voucher_no ? formatDocNo6(form.payment_voucher_no) : "-"} ({form.payment_date || "-"})
                  </strong>
                </div>
              </div>

              <div>
                <div className="font-bold mb-1">รายการใบกำกับภาษีที่ชำระด้วยเช็คนี้</div>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 px-2 py-1.5 text-center w-12">ลำดับ</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">เลขที่ใบกำกับ / เอกสาร</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-center w-24">วันที่เอกสาร</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">คำอธิบาย</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right w-32">จำนวนเงิน (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 px-2 py-1 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-300 px-2 py-1 font-mono">{inv.invoice_no}</td>
                        <td className="border border-slate-300 px-2 py-1 text-center font-mono">{inv.invoice_date}</td>
                        <td className="border border-slate-300 px-2 py-1">{inv.narrative}</td>
                        <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(inv.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>


              <div>
                <div className="font-bold mb-1">การลงบัญชีแยกประเภท</div>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 px-2 py-1.5 text-center w-12">ลำดับ</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left w-32">รหัสบัญชี</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">ชื่อบัญชีแยกประเภท</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right w-28">เดบิต</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right w-28">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    {glEntries.map((gl, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 px-2 py-1 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-300 px-2 py-1 font-mono">{gl.account_code}</td>
                        <td className="border border-slate-300 px-2 py-1">{gl.account_name}</td>
                        <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                          {gl.debit_amount > 0 ? formatMoney(gl.debit_amount) : "-"}
                        </td>
                        <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                          {gl.credit_amount > 0 ? formatMoney(gl.credit_amount) : "-"}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={3} className="border border-slate-300 px-2 py-1.5">
                        ตัวอักษร: ({thaiBahtText(form.amount || totalDr)})
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatMoney(totalDr)}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatMoney(totalCr)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div>
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1.5 text-center w-10">ลำดับ</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">ใบสำคัญจ่าย</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">วันที่จ่าย</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">ผู้จำหน่าย / ผู้รับเงิน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">นำฝาก</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">ธนาคาร</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">เลขที่เช็ค</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">วันที่เช็ค</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">สถานะ</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">วันที่ขึ้นเงิน</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right">จำนวนเงิน</th>
                  </tr>
                </thead>
                <tbody>
                  {reportItems.map((it, idx) => (
                    <tr key={it.row_key}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                        {it.payment_voucher_no ? formatDocNo6(it.payment_voucher_no) : "-"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{it.payment_date || "-"}</td>
                      <td className="border border-slate-300 px-2 py-1">
                        {it.vendor_code} — {it.vendor_name}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center">
                        {it.payin_type === "U" ? "ข้ามเขต" : "ในเขต"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{it.bank_code}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono font-bold">{it.cheque_no}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{it.cheque_date}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center">{it.status_label}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{it.clear_date || "-"}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(it.amount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={10} className="border border-slate-300 px-2 py-1.5">
                      รวมทั้งสิ้น {reportItems.length} ฉบับ — ({thaiBahtText(reportSum)})
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatMoney(reportSum)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* ช่องลงลายมือชื่อมาตรฐาน 4 ช่อง */}
          <div className="grid grid-cols-4 gap-4 pt-6">
            {["ผู้จัดทำ", "ผู้ตรวจสอบ", "ผู้ลงบัญชี", "ผู้อนุมัติ"].map((role) => (
              <div key={role} className="border border-slate-300 rounded p-3 text-center space-y-5">
                <div className="font-semibold text-slate-700">{role}</div>
                <div className="border-b border-dotted border-slate-400 mx-4" />
                <div className="text-[11px] text-slate-500">วันที่ ....... / ....... / .......</div>
              </div>
            ))}
          </div>
          </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
