"use client"

import { useEffect } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"
import { fmtMoney, kbFetch } from "../_shared/kb-utils"

export interface Kbm230DetailData {
  year_yy: number
  company_code: string
  branch_code: string
  branch_name: string
  doc_code: string
  doc_no: number
  doc_date_dmy: string
  ship_date_dmy: string
  dept_code: string
  dept_name: string
  customer_code: string
  customer: {
    name: string
    del_addr1: string
    del_addr2: string
    del_tel: string
    reg_addr1: string
    reg_addr2: string
    reg_tel: string
  }
  status: string
  payment_type: string
  credit_days: number
  salesman_code: string
  serial_no: string
  ship_per: string
  route_code: string
  warehouse_code: string
  vat_flag: string
  vat_type: string
  currency: string
  rate: number
  remark1: string
  remark2: string
  remark3: string
  items: {
    seq_no: number
    product_code: string
    product_name: string
    unit_name: string
    color_code: string
    qty1: number
    unit_price1: number
    disc_pct: number
    net_amount: number
  }[]
  net_amount: number
  vat_amount: number
  total_amount: number
  total_baht_text: string
  is_editable: boolean
  is_cancellable: boolean
  gl_entries: { seq_no: number; prefix: string; account_code: string; account_name: string; dcr: string; amount: number; narration: string }[]
}

export function Kbm230PrintModal({
  open,
  detail,
  onClose,
  onPrinted,
}: {
  open: boolean
  detail: Kbm230DetailData | null
  onClose: () => void
  onPrinted?: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "Escape") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!detail) return null

  const handlePrint = async () => {
    try {
      await kbFetch(
        `/kbm230/${detail.year_yy}/${detail.company_code}/${detail.branch_code}/${detail.doc_code}/${detail.doc_no}/printed`,
        { method: "POST" }
      )
      onPrinted?.()
    } catch {
      // ignore non-blocking print flag error
    }
    window.print()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100">
        <DialogTitle className="sr-only">พิมพ์ใบแจ้งหนี้/ใบส่งสินค้า</DialogTitle>
        <div className="no-print flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <span className="text-sm font-bold">
            ใบแจ้งหนี้ / ใบส่งสินค้า เลขที่ {detail.doc_code}-N-{detail.doc_no}
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handlePrint} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              พิมพ์เอกสาร
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose} className="h-7 text-xs font-semibold">
              <X className="w-3.5 h-3.5 mr-1" />
              ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          <div id="printable-area" className="bg-white text-slate-900 mx-auto p-8 shadow-sm border border-slate-200 max-w-[210mm] min-h-[260mm] text-xs flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-slate-600 mt-0.5">ออกโดย {detail.branch_name}</p>
                </div>
                <div className="text-right">
                  <h3 className="text-sm font-bold">ใบแจ้งหนี้ / ใบส่งสินค้า</h3>
                  <p className="font-mono mt-0.5">เลขที่: {detail.doc_code}-N-{detail.doc_no}</p>
                  <p className="font-mono">วันที่: {detail.doc_date_dmy}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border rounded p-3 bg-slate-50/50">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-700">ชื่อลูกค้า / ที่อยู่จัดส่ง ({detail.customer_code})</p>
                  <p className="font-semibold">{detail.customer.name}</p>
                  <p>{detail.customer.del_addr1}</p>
                  <p>{detail.customer.del_addr2} {detail.customer.del_tel}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-700">ที่อยู่ตามทะเบียน</p>
                  <p>{detail.customer.reg_addr1}</p>
                  <p>{detail.customer.reg_addr2} {detail.customer.reg_tel}</p>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300">
                    <th className="text-left px-3 py-2 border-r border-slate-300">รายการสินค้า / รายละเอียด</th>
                    <th className="text-right px-3 py-2 w-24 border-r border-slate-300">จำนวน</th>
                    <th className="text-right px-3 py-2 w-28 border-r border-slate-300">ราคา/หน่วย</th>
                    <th className="text-right px-3 py-2 w-32">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it, idx) => (
                    <tr key={idx} className="border-b border-slate-200 align-top">
                      <td className="px-3 py-2.5 border-r border-slate-300 space-y-1">
                        <div className="font-semibold">{it.product_name || it.product_code}</div>
                        {detail.remark1 && <div className="text-slate-600">{detail.remark1}</div>}
                        {detail.remark2 && <div className="text-slate-600">{detail.remark2}</div>}
                        {detail.remark3 && <div className="text-slate-600">{detail.remark3}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono border-r border-slate-300">
                        {it.qty1} {it.unit_name}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono border-r border-slate-300">
                        {fmtMoney(it.unit_price1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {fmtMoney(it.net_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t-2 border-slate-800 pt-3 space-y-2">
              <div className="flex justify-between items-center">
                <span>รวมมูลค่าสินค้า</span>
                <span className="font-mono font-semibold">{fmtMoney(detail.net_amount)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>ภาษีมูลค่าเพิ่ม 7 %</span>
                <span className="font-mono font-semibold">{fmtMoney(detail.vat_amount)}</span>
              </div>
              <div className="flex justify-between items-center border-t pt-2 text-sm font-bold">
                <span>( {detail.total_baht_text} )</span>
                <span className="font-mono">{fmtMoney(detail.total_amount)}</span>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
