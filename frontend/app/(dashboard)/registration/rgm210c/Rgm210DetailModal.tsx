"use client"

import React from "react"
import { Edit2, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AdvanceVoucherDetail, fmtMoney } from "./types"

interface Props {
  detail: AdvanceVoucherDetail
  onClose: () => void
  onEdit: (detail: AdvanceVoucherDetail) => void
  onPrint: (detail: AdvanceVoucherDetail) => void
}

export function Rgm210DetailModal({ detail, onClose, onEdit, onPrint }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-xl">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              รายละเอียดใบเบิกเงินทดรองจ่าย เลขที่ {detail.doc_no_fmt}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              บริษัท {detail.company_code} ({detail.company_name}) · สาขา {detail.branch_code} ({detail.branch_name}) · วันที่ {detail.doc_date}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div><span className="text-slate-500 block">ประเภทค่าใช้จ่าย</span><span className="font-semibold text-slate-900">{detail.reg_type_label}</span></div>
            <div><span className="text-slate-500 block">จำนวนรถ</span><span className="font-semibold text-slate-900">{detail.totals.vehicle_count} คัน</span></div>
            <div><span className="text-slate-500 block">สถานะ</span><span className="font-semibold text-slate-900">{detail.status_label}</span></div>
            <div><span className="text-slate-500 block">รวมขอเบิกทั้งสิ้น</span><span className="font-bold text-emerald-700 text-sm">{fmtMoney(detail.totals.grand_total)} บาท</span></div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left">ลำดับ</th>
                  <th className="px-3 py-2 text-left">ใบคำขอ / รุ่นรถ</th>
                  <th className="px-3 py-2 text-left">เลขตัวถัง / เลขเครื่อง</th>
                  <th className="px-3 py-2 text-left">ลูกค้า</th>
                  <th className="px-3 py-2 text-right">ค่าทะเบียนเบิก</th>
                  <th className="px-3 py-2 text-right">ค่าอื่นๆ เบิก</th>
                  <th className="px-3 py-2 text-right">รวมเบิก</th>
                  <th className="px-3 py-2 text-right">ยอดตั้ง/รับจริง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items.map((it) => (
                  <tr key={it.seq}>
                    <td className="px-3 py-2">{it.seq}</td>
                    <td className="px-3 py-2">
                      <div className="font-mono font-semibold">{it.cust_order_no}</div>
                      <div className="text-slate-500">{it.model_name}</div>
                    </td>
                    <td className="px-3 py-2 font-mono">
                      <div>{it.chassis_no}</div>
                      <div className="text-slate-500">{it.engine_no}</div>
                    </td>
                    <td className="px-3 py-2">{it.customer_name}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(it.reg_amt)}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(it.oth_amt)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700">{fmtMoney(it.total_amt)}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(it.actual_amt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 rounded-b-xl flex items-center justify-between">
          <div>
            {detail.can_edit_cancel && (
              <Button size="sm" variant="outline" onClick={() => onEdit(detail)}>
                <Edit2 className="w-3.5 h-3.5 mr-1.5" /> แก้ไขใบเบิก
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => onPrint(detail)}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์ใบเบิก / พิมพ์เช็ค
            </Button>
            <Button size="sm" variant="outline" onClick={onClose}>ปิดหน้าต่าง</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
