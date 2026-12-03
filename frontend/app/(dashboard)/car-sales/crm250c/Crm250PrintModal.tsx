"use client"

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Printer } from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Crm250OrderDetail } from "./types"

interface Crm250PrintModalProps {
  open: boolean
  onClose: () => void
  doc: Crm250OrderDetail | null
}

export function Crm250PrintModal({ open, onClose, doc }: Crm250PrintModalProps) {
  if (!doc) return null

  const isBranch01 = doc.branch_code === "01"
  const companyTitle = doc.company_name || "บริษัท ระยองอีซูซุเซลส์ จำกัด"
  const branchText = isBranch01 ? "สาขาที่ 00001" : "สำนักงานใหญ่"
  const addrText = isBranch01
    ? "เลขที่ 988 หมู่ 6 ต.ปลวกแดง อ.ปลวกแดง จ.ระยอง 21140"
    : "54/3 ม.3 ต.บ้านแลง อ.เมือง จ.ระยอง 21000"

  const prefixLabel = doc.doc_code === "501" ? "Y-" : "N-"

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader className="print:hidden">
          <DialogTitle className="text-sm font-bold">
            พิมพ์{doc.doc_type_name} เลขที่ {doc.doc_no}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto bg-white text-black p-6 border rounded text-xs font-sans">
          {/* Header */}
          <div className="flex justify-between items-start mb-3">
            <div>
              <div className="text-sm font-bold">{companyTitle}</div>
              <div>
                {branchText} {doc.department_name ? `แผนก ${doc.department_name}` : ""}
              </div>
              <div className="text-[11px] text-slate-700">{addrText}</div>
            </div>
            <div className="text-right">
              <div className="text-base font-bold tracking-wide">{doc.doc_type_eng}</div>
              <div className="text-xs font-semibold">{doc.doc_type_name}</div>
            </div>
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-12 border border-black text-[11px] mb-2">
            <div className="col-span-5 border-r border-black p-2 space-y-0.5">
              <div className="font-bold">ผู้จำหน่าย / ร้านค้า ({doc.vendor_code})</div>
              <div>{doc.vendor_name || "-"}</div>
              <div>{doc.vendor_addr1 || ""}</div>
              <div>{doc.vendor_addr2 || ""}</div>
            </div>
            <div className="col-span-4 border-r border-black p-2 space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold">วันที่ส่งมอบ:</span>
                <span className="font-mono">{doc.doc_date_formatted}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">เงื่อนไขชำระ:</span>
                <span>{doc.credit_days} DAYS</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">ที่ปรึกษาการขาย:</span>
                <span>{doc.salesman_name || "-"}</span>
              </div>
            </div>
            <div className="col-span-3 p-2 space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold">No.:</span>
                <span className="font-mono font-bold">
                  {doc.doc_code}-{prefixLabel}
                  {doc.doc_no}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">Date:</span>
                <span className="font-mono">{doc.doc_date_formatted}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">Warehouse:</span>
                <span className="font-mono">
                  {doc.warehouse_code} ({doc.company_code}-{doc.department_code})
                </span>
              </div>
            </div>
          </div>

          {/* Vehicle & Customer Box */}
          <div className="grid grid-cols-12 border border-black text-[11px] mb-2">
            <div className="col-span-4 border-r border-black p-1.5">
              <div className="font-bold">ชื่อลูกค้า</div>
              <div>{doc.customer_name || "-"}</div>
            </div>
            <div className="col-span-2 border-r border-black p-1.5">
              <div className="font-bold">ใบจอง</div>
              <div className="font-mono">{doc.booking_order_no || "-"}</div>
            </div>
            <div className="col-span-1 border-r border-black p-1.5">
              <div className="font-bold">สี</div>
              <div>{doc.color_code || "-"}</div>
            </div>
            <div className="col-span-2 border-r border-black p-1.5">
              <div className="font-bold">เลขเครื่อง</div>
              <div className="font-mono">{doc.engine_no || "-"}</div>
            </div>
            <div className="col-span-3 p-1.5">
              <div className="font-bold">เลขตัวถัง / แบบรถ</div>
              <div className="font-mono">{doc.chassis_no || "-"}</div>
              <div>{doc.model_name || doc.model_code || ""}</div>
            </div>
          </div>

          {/* Items Table */}
          <table className="w-full border-collapse border border-black text-[11px] mb-2">
            <thead>
              <tr className="bg-slate-100 border-b border-black">
                <th className="border-r border-black py-1 px-1.5 w-8 text-center">No.</th>
                <th className="border-r border-black py-1 px-1.5 w-28 text-left">Item Code</th>
                <th className="border-r border-black py-1 px-1.5 text-left">Description</th>
                <th className="border-r border-black py-1 px-1.5 w-24 text-right">Quantity</th>
                <th className="border-r border-black py-1 px-1.5 w-24 text-right">Unit Cost</th>
                <th className="py-1 px-1.5 w-24 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((it, i) => (
                <tr key={i} className="border-b border-slate-300">
                  <td className="border-r border-black py-1 px-1.5 text-center">{i + 1}</td>
                  <td className="border-r border-black py-1 px-1.5 font-mono">{it.item_code}</td>
                  <td className="border-r border-black py-1 px-1.5">
                    {it.item_name}
                    {it.color_name ? ` (${it.color_name})` : ""}
                  </td>
                  <td className="border-r border-black py-1 px-1.5 text-right font-mono">
                    {it.qty1 > 0 ? `${it.qty1} ${it.unit1}` : `${it.qty2} ${it.unit2}`}
                  </td>
                  <td className="border-r border-black py-1 px-1.5 text-right font-mono">
                    {formatCurrency(it.qty1 > 0 ? it.unit_cost1 : it.unit_cost2)}
                  </td>
                  <td className="py-1 px-1.5 text-right font-mono">{formatCurrency(it.line_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="border border-black text-[11px] mb-8">
            {doc.vat_flag === "Y" && (
              <>
                <div className="flex justify-between px-3 py-1 border-b border-slate-300">
                  <span>มูลค่าก่อนภาษีมูลค่าเพิ่ม</span>
                  <span className="font-mono">{formatCurrency(doc.subtotal)}</span>
                </div>
                <div className="flex justify-between px-3 py-1 border-b border-black">
                  <span>ภาษีมูลค่าเพิ่ม (VAT 7%)</span>
                  <span className="font-mono">{formatCurrency(doc.vat_amount)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between items-center px-3 py-1.5 font-bold bg-slate-50">
              <span>({thaiBahtText(doc.grand_total)})</span>
              <span className="font-mono text-sm">Total {formatCurrency(doc.grand_total)}</span>
            </div>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-3 gap-8 pt-6 text-center text-[11px]">
            <div>
              <div className="border-b border-black h-6 mb-1" />
              <div>Purchasing Manager</div>
            </div>
            <div>
              <div className="border-b border-black h-6 mb-1" />
              <div>Controller</div>
            </div>
            <div>
              <div className="border-b border-black h-6 mb-1" />
              <div>General Manager</div>
            </div>
          </div>
        </div>

        <DialogFooter className="print:hidden gap-2">
          <Button variant="outline" size="sm" onClick={onClose} className="h-8 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button
            size="sm"
            onClick={() => window.print()}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            พิมพ์เอกสาร
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
