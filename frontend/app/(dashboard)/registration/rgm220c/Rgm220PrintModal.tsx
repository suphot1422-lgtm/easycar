"use client"

import React, { useState } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import { printElement } from "@/lib/print-utils"
import { ClearanceVoucherDetail, fmtMoney } from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: ClearanceVoucherDetail | null
}

export function Rgm220PrintModal({ open, onOpenChange, detail }: Props) {
  const [tab, setTab] = useState<"clearance" | "cheque">("clearance")
  if (!detail) return null
  const { header, lines, cheque } = detail
  const printId = `rgm220-print-${header.doc_no}-${tab}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-6xl w-[95vw] p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <DialogTitle className="text-sm font-bold text-slate-900">
              ตัวอย่างก่อนพิมพ์ — ใบสรุปรายการเคลียร์เงินค่าจดทะเบียน
            </DialogTitle>
            {cheque && (
              <div className="flex items-center gap-1 ml-3">
                <Button type="button" size="sm" className="h-7 text-xs" variant={tab === "clearance" ? "default" : "outline"} onClick={() => setTab("clearance")}>
                  ใบเคลียร์เงิน
                </Button>
                <Button type="button" size="sm" className="h-7 text-xs" variant={tab === "cheque" ? "default" : "outline"} onClick={() => setTab("cheque")}>
                  ใบเช็คจ่าย
                </Button>
              </div>
            )}
          </div>
          <span className="text-xs font-mono text-slate-600">เลขที่ {header.doc_no}</span>
        </DialogHeader>

        <div className="max-h-[75vh] overflow-auto p-5 bg-slate-100">
          {tab === "clearance" && (
            <div id={printId} className="bg-white text-black p-6 shadow-sm border border-slate-200 mx-auto">
              <div className="border-b-2 border-slate-900 pb-3 mb-3 flex justify-between items-start text-xs">
                <div>
                  <div className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
                  <div className="text-sm font-semibold mt-0.5">
                    ใบสรุปรายการเคลียร์เงินค่าจดทะเบียน (เพื่อขออนุมัติ)
                  </div>
                  <div className="text-[11px] text-slate-700 mt-1 flex flex-wrap gap-4">
                    <span>บริษัท: {header.company_code}</span>
                    <span>สาขา: {header.branch_code} — {header.branch_name}</span>
                    <span>สถานที่จดทะเบียน: {header.place_label}</span>
                    <span>ประเภท: {header.reg_type_label}</span>
                  </div>
                </div>
                <div className="text-right text-[11px] font-mono space-y-0.5">
                  <div>เลขที่ใบเคลียร์: <strong>{header.doc_no}</strong></div>
                  <div>วันที่เอกสาร: {header.doc_date}</div>
                  <div>จำนวนรถ: {lines.length} คัน</div>
                </div>
              </div>

              <table className="w-full text-[11px] border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-400">
                    <th className="border border-slate-400 px-1 py-1 text-center w-7">#</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">รุ่นรถ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ใบกำกับ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">เลขเครื่อง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">เลขตัวถัง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">ชื่อลูกค้า</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ทะเบียน</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">จังหวัด</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">เลขที่ใบเสร็จ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">วันที่ใบเสร็จ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ป้ายแดง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">ยอดใบสั่งขาย</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">ค่าจดทะเบียน</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">อื่นๆ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">รวมจ่ายจริง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">ส่วนต่าง</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((ln, idx) => (
                    <tr key={ln.seq_no}>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 px-1.5 py-1">{ln.product_name || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{ln.tax_inv_no || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 font-mono">{ln.engine_no || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 font-mono">{ln.chassis_no || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1">{ln.customer_name || ln.customer_code}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-semibold">{ln.plate_no || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1">{ln.province_name || ln.province_code}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">
                        {ln.receipt_book || ln.receipt_no ? `${ln.receipt_book}/${ln.receipt_no}` : "-"}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{ln.receipt_date || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{ln.red_plate_no || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(ln.co_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(ln.reg_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(ln.other_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono font-semibold">{fmtMoney(ln.total_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(ln.margin_amt)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-800">
                    <td colSpan={11} className="border border-slate-400 px-2 py-1.5 text-right">
                      รวมทั้งสิ้น ({lines.length} คัน):
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(header.total_co_amt)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(header.total_reg_amt)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(header.total_other_amt)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(header.total_amount)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(header.total_margin)}</td>
                  </tr>
                </tfoot>
              </table>

              <div className="mt-8 grid grid-cols-3 gap-8 text-center text-[11px] text-slate-700">
                <div><div className="border-b border-dotted border-slate-500 pb-6 mb-1" /><div>ผู้จัดทำ / เจ้าหน้าที่ทะเบียน</div></div>
                <div><div className="border-b border-dotted border-slate-500 pb-6 mb-1" /><div>ผู้ตรวจสอบ / บัญชี</div></div>
                <div><div className="border-b border-dotted border-slate-500 pb-6 mb-1" /><div>ผู้อนุมัติ</div></div>
              </div>
              <div className="mt-4 text-center text-[10px] text-slate-500">*** สิ้นสุดรายงาน ***</div>
            </div>
          )}

          {tab === "cheque" && cheque && (
            <div id={printId} className="bg-white text-black border-2 border-dashed border-slate-400 p-8 rounded-lg space-y-4 max-w-2xl mx-auto text-xs">
              <div className="flex justify-between font-semibold">
                <span>ขีดคร่อมเข้าบัญชีผู้รับเงินเท่านั้น</span>
                <span>วันที่หน้าเช็ค {cheque.cheque_date}</span>
              </div>
              <div className="text-sm">สั่งจ่าย: <strong>สำนักงานขนส่งจังหวัด / เคลียร์เงินทะเบียน</strong></div>
              <div className="text-sm">
                จำนวนเงิน: <strong className="font-mono text-base">{fmtMoney(cheque.amount)} บาท</strong>
              </div>
              <div className="text-slate-600 flex justify-between border-t pt-3">
                <span>รหัสธนาคาร: <strong className="font-mono">{cheque.bank_code || "-"}</strong></span>
                <span>เลขที่เช็ค: <strong className="font-mono">{cheque.cheque_no || "-"}</strong></span>
                <span>เลขที่ใบเคลียร์: <strong className="font-mono">{header.doc_no}</strong></span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ปิด
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
            onClick={() => printElement(printId, `${tab === "cheque" ? "เช็คจ่ายใบเคลียร์เงิน" : "ใบเคลียร์เงินทะเบียน"} ${header.doc_no}`)}
          >
            <Printer className="w-3.5 h-3.5" />
            {tab === "cheque" ? "พิมพ์ใบเช็คจ่าย" : "พิมพ์ใบเคลียร์เงิน"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
