"use client"

import { useEffect } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer, X } from "lucide-react"
import { fmtMoney } from "../_shared/kb-utils"

export interface Kbm210PrintDoc {
  form_type: string
  doc_no: number
  display_doc_no: string
  doc_date_dmy: string
  branch_name: string
  issued_by_text: string
  customer: { name: string; addr1: string; addr2: string; branch_txt: string; tax_id: string }
  pay_method: string
  bank_name: string
  cheque_no: string
  due_date_dmy: string
  lines: { description: string; amount: number }[]
  has_vat: boolean
  net_amount: number
  vat_amount: number
  total_amount: number
  total_baht_text: string
}

export function Kbm210PrintModal({
  open,
  documents,
  onClose,
}: {
  open: boolean
  documents: Kbm210PrintDoc[]
  onClose: () => void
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

  if (!documents.length) return null

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showClose={false} className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100">
        <DialogTitle className="sr-only">พิมพ์ใบเสร็จรับเงิน</DialogTitle>
        <div className="no-print flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white shrink-0">
          <span className="text-sm font-bold">ตัวอย่างการพิมพ์ใบเสร็จรับเงิน ({documents.length} ฉบับ)</span>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => window.print()} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์ใบเสร็จ
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose} className="h-7 text-xs font-semibold">
              <X className="w-3.5 h-3.5 mr-1" /> ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-6">
          <div id="printable-area" className="space-y-6">
            {documents.map((doc, idx) => (
              <div
                key={idx}
                className="bg-white text-slate-900 mx-auto p-8 shadow-sm border border-slate-200 max-w-[210mm] min-h-[250mm] text-xs flex flex-col justify-between break-after-page"
              >
                <div className="space-y-4">
                  <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
                    <div>
                      <h2 className="text-base font-bold">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                      <p className="text-slate-600 mt-0.5">{doc.issued_by_text}</p>
                    </div>
                    <div className="text-right">
                      <h3 className="text-sm font-bold">
                        {doc.has_vat ? "ใบเสร็จรับเงิน / ใบกำกับภาษี" : "ใบเสร็จรับเงิน"}
                      </h3>
                      <p className="font-mono mt-0.5">เลขที่: {doc.display_doc_no}</p>
                      <p className="font-mono">วันที่: {doc.doc_date_dmy}</p>
                    </div>
                  </div>

                  <div className="border rounded p-3 bg-slate-50/50 space-y-1">
                    <div className="flex justify-between">
                      <span className="font-bold">ได้รับเงินจาก: {doc.customer.name}</span>
                      {doc.customer.branch_txt && <span>{doc.customer.branch_txt}</span>}
                    </div>
                    <p>{doc.customer.addr1} {doc.customer.addr2}</p>
                    {doc.customer.tax_id && (
                      <p className="text-slate-600">เลขประจำตัวผู้เสียภาษี: {doc.customer.tax_id}</p>
                    )}
                  </div>

                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300">
                        <th className="text-center px-2 py-2 w-12 border-r border-slate-300">ลำดับ</th>
                        <th className="text-left px-3 py-2 border-r border-slate-300">รายการรับเงิน</th>
                        <th className="text-right px-3 py-2 w-36">จำนวนเงิน (บาท)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doc.lines.map((ln, li) => (
                        <tr key={li} className="border-b border-slate-200">
                          <td className="px-2 py-2 text-center font-mono border-r border-slate-300">{li + 1}</td>
                          <td className="px-3 py-2 border-r border-slate-300">{ln.description}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">{fmtMoney(ln.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t-2 border-slate-800 pt-3 space-y-2">
                  <div className="flex justify-between items-center text-[11px] text-slate-600">
                    <span>
                      ชำระโดย: <strong>{doc.pay_method}</strong> {doc.bank_name ? `(${doc.bank_name})` : ""}{" "}
                      {doc.cheque_no ? `เลขที่ ${doc.cheque_no}` : ""} {doc.due_date_dmy ? `ครบกำหนด ${doc.due_date_dmy}` : ""}
                    </span>
                    <div className="text-right space-y-0.5">
                      {doc.has_vat && (
                        <>
                          <div>มูลค่าสินค้า/บริการ: <span className="font-mono font-semibold">{fmtMoney(doc.net_amount)}</span></div>
                          <div>ภาษีมูลค่าเพิ่ม 7%: <span className="font-mono font-semibold">{fmtMoney(doc.vat_amount)}</span></div>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between items-center border-t pt-2 text-sm font-bold">
                    <span>( {doc.total_baht_text} )</span>
                    <span className="font-mono">{fmtMoney(doc.total_amount)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
