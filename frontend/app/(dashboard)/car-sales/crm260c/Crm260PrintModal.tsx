"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Printer } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Crm260OrderDetail } from "./types"

interface Crm260PrintModalProps {
  open: boolean
  detail: Crm260OrderDetail | null
  onClose: () => void
}

export function Crm260PrintModal({ open, detail, onClose }: Crm260PrintModalProps) {
  if (!detail) return null

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6">
        <DialogHeader className="print:hidden border-b pb-2">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-emerald-600" />
            ตัวอย่างก่อนพิมพ์ — ใบสั่งติดตั้งอุปกรณ์ตกแต่ง
          </DialogTitle>
        </DialogHeader>

        <div className="bg-white text-slate-900 p-4 space-y-4 text-xs border border-slate-200 rounded print:border-0">
          <div className="flex justify-between items-start border-b border-slate-300 pb-3">
            <div>
              <div className="text-base font-bold">
                {detail.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
              </div>
              <div className="text-slate-600">
                สาขา: {detail.branch_code} {detail.branch_name}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold">ใบสั่งติดตั้งอุปกรณ์ตกแต่ง</div>
              <div>
                เลขที่ใบสั่ง:{" "}
                <span className="font-mono font-bold">{detail.order_no}</span>
              </div>
              <div>วันที่เอกสาร: {detail.order_date_formatted || "-"}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
            <div>
              <span className="font-semibold">ผู้จำหน่าย/ติดตั้ง:</span>{" "}
              {detail.vendor_code_formatted} {detail.vendor_name}
            </div>
            <div>
              <span className="font-semibold">แผนก:</span> {detail.department_code}{" "}
              {detail.department_name}
            </div>
            <div>
              <span className="font-semibold">ที่อยู่:</span>{" "}
              {[detail.vendor_address1, detail.vendor_address2].filter(Boolean).join(" ") || "-"}
            </div>
            <div>
              <span className="font-semibold">เลขตัวถัง / แบบรถ:</span>{" "}
              {detail.chassis_no || "-"} ({detail.model_name || detail.model_code || "-"})
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 py-1 px-2 text-center w-10">#</th>
                <th className="border border-slate-300 py-1 px-2 text-left">รหัสอุปกรณ์</th>
                <th className="border border-slate-300 py-1 px-2 text-left">รายการอุปกรณ์ตกแต่ง</th>
                <th className="border border-slate-300 py-1 px-2 text-center w-14">สี</th>
                <th className="border border-slate-300 py-1 px-2 text-right w-16">จำนวน #1</th>
                <th className="border border-slate-300 py-1 px-2 text-right w-16">จำนวน #2</th>
                <th className="border border-slate-300 py-1 px-2 text-right w-24">จำนวนเงิน</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((it) => (
                <tr key={it.seq}>
                  <td className="border border-slate-300 py-1 px-2 text-center font-mono">
                    {it.seq}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 font-mono">
                    {it.item_code}
                  </td>
                  <td className="border border-slate-300 py-1 px-2">{it.item_name}</td>
                  <td className="border border-slate-300 py-1 px-2 text-center font-mono">
                    {it.color_code || "-"}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-right font-mono">
                    {it.qty1.toLocaleString("th-TH")}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-right font-mono">
                    {it.qty2.toLocaleString("th-TH")}
                  </td>
                  <td className="border border-slate-300 py-1 px-2 text-right font-mono">
                    {formatCurrency(it.line_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-slate-50">
                <td colSpan={5} className="border border-slate-300 py-1.5 px-2">
                  จำนวนเงินตัวอักษร: ({thaiBahtText(detail.total_amount)})
                </td>
                <td className="border border-slate-300 py-1.5 px-2 text-right">รวมสุทธิ</td>
                <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">
                  {formatCurrency(detail.total_amount)}
                </td>
              </tr>
            </tfoot>
          </table>

          <div className="grid grid-cols-3 gap-4 pt-6 text-center">
            <div>
              <div className="border-t border-slate-400 pt-1 mx-4">ผู้จัดทำ</div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-1 mx-4">
                ผู้อนุมัติ ({detail.app_code === "Y" ? "อนุมัติแล้ว" : "รออนุมัติ"})
              </div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-1 mx-4">ผู้รับเหมา / ติดตั้ง</div>
            </div>
          </div>
        </div>

        <DialogFooter className="print:hidden gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-8 text-xs">
            ปิด
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => window.print()}
            className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Printer className="w-3.5 h-3.5" />
            สั่งพิมพ์เอกสาร
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
