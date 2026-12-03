"use client"

import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { CarOrderDetail } from "./types"

interface Crm230PrintModalProps {
  open: boolean
  onClose: () => void
  detail: CarOrderDetail | null
  onMarkPrinted: (orderNo: number) => void
}

export function Crm230PrintModal({ open, onClose, detail, onMarkPrinted }: Crm230PrintModalProps) {
  if (!open || !detail) return null

  const handlePrint = () => {
    onMarkPrinted(detail.order_no)
    window.print()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 print:p-0 print:bg-white">
      <div className="bg-white text-slate-900 rounded-lg border border-slate-300 w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] print:max-h-none print:shadow-none print:border-0">
        <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between print:hidden">
          <span className="text-sm font-bold">ตัวอย่างใบอนุมัติขายรถยนต์</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handlePrint} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" />
              <span>สั่งพิมพ์เอกสาร</span>
            </Button>
            <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-auto space-y-4 text-xs">
          <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
            <div>
              <h1 className="text-base font-bold">ใบอนุมัติขายรถยนต์</h1>
              <p className="text-slate-600">บริษัท {detail.company_code} / สาขา {detail.branch_code}</p>
            </div>
            <div className="text-right space-y-0.5">
              <div>เลขที่อนุมัติ: <strong className="font-mono text-sm">{detail.approval_no || "-"}</strong></div>
              <div>วันที่อนุมัติ: <strong className="font-mono">{detail.approved_date_formatted}</strong></div>
              <div>เลขที่ใบสั่งจอง: <strong className="font-mono">{detail.order_no}</strong> ({detail.order_date_formatted})</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border border-slate-300 rounded p-3">
            <div><span className="text-slate-500">ลูกค้า:</span> <strong>{detail.customer_code} - {detail.customer_name}</strong></div>
            <div><span className="text-slate-500">โทรศัพท์:</span> {detail.customer_phone || "-"}</div>
            <div className="col-span-2"><span className="text-slate-500">ที่อยู่:</span> {detail.customer_address1} {detail.customer_address2}</div>
            <div><span className="text-slate-500">พนักงานขาย:</span> {detail.salesman_code} - {detail.salesman_name}</div>
            <div><span className="text-slate-500">ประเภทการขาย:</span> {detail.sale_type === "F" ? `เช่าซื้อ (${detail.finance_name})` : "เงินสด"}</div>
          </div>

          <div className="grid grid-cols-2 gap-3 border border-slate-300 rounded p-3">
            <div><span className="text-slate-500">แบบรถ:</span> <strong>{detail.model_code} - {detail.model_name}</strong></div>
            <div><span className="text-slate-500">สี:</span> {detail.color_code} - {detail.color_name}</div>
            <div><span className="text-slate-500">เลขตัวถัง:</span> <strong className="font-mono">{detail.chassis_no}</strong></div>
            <div><span className="text-slate-500">เลขเครื่อง:</span> <strong className="font-mono">{detail.engine_no}</strong></div>
          </div>

          <div className="border border-slate-300 rounded p-3 space-y-1">
            <div className="flex justify-between"><span>ราคารถยนต์</span><span className="font-mono">{formatCurrency(detail.unit_price)}</span></div>
            <div className="flex justify-between"><span>ส่วนลด ({detail.discount_pct}%)</span><span className="font-mono">{formatCurrency(detail.discount_amount)}</span></div>
            <div className="flex justify-between"><span>ภาษีมูลค่าเพิ่ม</span><span className="font-mono">{formatCurrency(detail.tax_amount)}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-sm">
              <span>ยอดเงินสุทธิ ({thaiBahtText(detail.net_amount)})</span>
              <span className="font-mono">{formatCurrency(detail.net_amount)}</span>
            </div>
          </div>

          {(detail.note1 || detail.note2 || detail.note3) && (
            <div className="border border-slate-300 rounded p-3">
              <div className="font-bold mb-1">หมายเหตุการอนุมัติ:</div>
              <div>{[detail.note1, detail.note2, detail.note3].filter(Boolean).join(" / ")}</div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-6 pt-8 text-center">
            <div className="border-t border-slate-400 pt-1">ผู้จัดทำ / พนักงานขาย</div>
            <div className="border-t border-slate-400 pt-1">ผู้ตรวจสอบบัญชี</div>
            <div className="border-t border-slate-400 pt-1">ผู้อนุมัติ ({detail.approved_by || "Admin"})</div>
          </div>
        </div>
      </div>
    </div>
  )
}
