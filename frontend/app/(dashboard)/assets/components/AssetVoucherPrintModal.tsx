"use client"

import { useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Printer, XCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElementContent } from "@/lib/print-utils"

interface AssetVoucherPrintModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  voucher: any | null
  mode: "transfer" | "write-off"
  onRequestCancel?: () => void
}

export function AssetVoucherPrintModal({
  open,
  onOpenChange,
  title,
  voucher,
  mode,
  onRequestCancel,
}: AssetVoucherPrintModalProps) {
  const printRef = useRef<HTMLDivElement>(null)
  if (!voucher) return null

  const hdr = voucher.header || {}
  const lines = voucher.lines || []
  const glLines = voucher.gl_lines || []

  const handlePrint = () => {
    if (printRef.current) {
      printElementContent(printRef.current, `${title}_${hdr.doc_no || ""}`)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <DialogHeader className="bg-slate-900 text-white px-5 py-3 shrink-0 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-white">{title}</DialogTitle>
          <span className="text-xs font-mono text-slate-300">เลขที่ {hdr.doc_no}</span>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6">
          <div ref={printRef} className="space-y-5 text-xs text-slate-800 dark:text-slate-200">
            <div className="border-b border-slate-300 pb-3 flex justify-between items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {hdr.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}
                </h2>
                <p className="text-slate-500">
                  สาขา {hdr.branch_code} — {hdr.branch_name} | {title}
                </p>
                <p className="text-slate-600 mt-1">หมายเหตุ: {hdr.description || "-"}</p>
              </div>
              <div className="text-right font-mono">
                <div className="text-sm font-bold text-rose-700">เลขที่: {hdr.doc_no}</div>
                <div>วันที่: {hdr.doc_date}</div>
                <div>งวดบัญชี: {hdr.period}</div>
                <div>สถานะ: {hdr.status === "A" ? "ปกติ" : "ยกเลิก"}</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-1.5">รายการทรัพย์สิน ({lines.length} รายการ)</h3>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    <th className="border border-slate-300 p-1.5 text-center w-10">#</th>
                    <th className="border border-slate-300 p-1.5 text-left">รหัสทรัพย์สินเดิม</th>
                    <th className="border border-slate-300 p-1.5 text-left">ชื่อทรัพย์สิน</th>
                    {mode === "transfer" ? (
                      <>
                        <th className="border border-slate-300 p-1.5 text-center">สาขา/แผนกปลายทาง</th>
                        <th className="border border-slate-300 p-1.5 text-left">รหัสทรัพย์สินใหม่</th>
                      </>
                    ) : (
                      <>
                        <th className="border border-slate-300 p-1.5 text-right">ค่าเสื่อมสะสม</th>
                        <th className="border border-slate-300 p-1.5 text-right">ขาดทุนตัดชำรุด</th>
                      </>
                    )}
                    <th className="border border-slate-300 p-1.5 text-right">ราคาทุน</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((ln: any, i: number) => (
                    <tr key={i}>
                      <td className="border border-slate-300 p-1.5 text-center font-mono">{i + 1}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">
                        {mode === "transfer" ? ln.from_barcode : ln.barcode}
                      </td>
                      <td className="border border-slate-300 p-1.5">{ln.asset_name}</td>
                      {mode === "transfer" ? (
                        <>
                          <td className="border border-slate-300 p-1.5 text-center">
                            {ln.to_branch}/{ln.to_dept}
                          </td>
                          <td className="border border-slate-300 p-1.5 font-mono">{ln.to_barcode}</td>
                        </>
                      ) : (
                        <>
                          <td className="border border-slate-300 p-1.5 text-right font-mono">
                            {formatCurrency(ln.acc_dep)}
                          </td>
                          <td className="border border-slate-300 p-1.5 text-right font-mono">
                            {formatCurrency(ln.loss_amount)}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-300 p-1.5 text-right font-mono font-bold">
                        {formatCurrency(ln.cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {glLines.length > 0 && (
              <div>
                <h3 className="font-bold mb-1.5">รายละเอียดการลงบัญชีแยกประเภท</h3>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="border border-slate-300 p-1.5 text-center w-10">#</th>
                      <th className="border border-slate-300 p-1.5 text-center w-20">หน่วยงาน</th>
                      <th className="border border-slate-300 p-1.5 text-left w-28">รหัสบัญชี</th>
                      <th className="border border-slate-300 p-1.5 text-left">ชื่อบัญชี</th>
                      <th className="border border-slate-300 p-1.5 text-right w-28">เดบิต</th>
                      <th className="border border-slate-300 p-1.5 text-right w-28">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    {glLines.map((g: any, i: number) => (
                      <tr key={i}>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{i + 1}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{g.prefix}</td>
                        <td className="border border-slate-300 p-1.5 font-mono">{g.account_code}</td>
                        <td className="border border-slate-300 p-1.5">{g.account_name}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">
                          {g.debit > 0 ? formatCurrency(g.debit) : "-"}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono">
                          {g.credit > 0 ? formatCurrency(g.credit) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="p-3 bg-slate-50 dark:bg-slate-950 border-t flex items-center justify-between shrink-0">
          <div>
            {hdr.status === "A" && onRequestCancel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRequestCancel}
                className="h-8 text-xs border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                <XCircle className="h-3.5 w-3.5 mr-1" />
                ยกเลิกใบสำคัญนี้
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-slate-900 text-white">
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์เอกสาร
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
              ปิดหน้าต่าง (F12)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
