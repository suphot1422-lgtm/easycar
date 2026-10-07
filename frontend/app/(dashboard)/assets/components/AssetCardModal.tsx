"use client"

import React, { useRef } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Printer, X, Building2, Calendar, FileText, Barcode, DollarSign } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { printElementContent } from "@/lib/print-utils"

export interface AssetCardModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  asset: any | null
}

export function AssetCardModal({ open, onOpenChange, asset }: AssetCardModalProps) {
  const printRef = useRef<HTMLDivElement>(null)

  if (!asset) return null

  const handlePrint = () => {
    if (printRef.current) {
      printElementContent(printRef.current, `บัตรทะเบียนทรัพย์สิน_${asset.asset_code || asset.doc_no || ""}`)
    }
  }

  const cost = Number(asset.cost || 0)
  const accDep = Number(asset.accumulated_depreciation || asset.acc_dep || 0)
  const nbv = Number(asset.net_book_value || asset.book_value || (cost - accDep))
  const salvage = Number(asset.salvage_value || 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-800 p-0 overflow-hidden shadow-2xl">
        <DialogHeader className="bg-slate-900 text-white px-5 py-3 flex flex-row items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-rose-400" />
            <DialogTitle className="text-sm font-bold text-white tracking-wide">
              บัตรทะเบียนทรัพย์สินถาวร (Fixed Asset Register Card)
            </DialogTitle>
          </div>
          <Badge variant="outline" className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/80">
            AS/400 BIKAS1
          </Badge>
        </DialogHeader>

        {/* Printable Asset Card Content */}
        <div ref={printRef} className="p-6 space-y-5 text-slate-800 dark:text-slate-200 text-xs">
          {/* Header Info */}
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex justify-between items-start">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                บ.ระยองอีซูซุเซลส์ จก. (สำนักงานใหญ่ 00)
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                ทะเบียนและประวัติสินทรัพย์ถาวร (Fixed Asset Information Card)
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block">รหัสทรัพย์สิน (Asset Code)</span>
              <span className="font-mono font-bold text-base text-red-700 dark:text-red-400">
                {asset.asset_code || "-"}
              </span>
            </div>
          </div>

          {/* Asset Identity Card */}
          <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-md border border-slate-200 dark:border-slate-700/80">
            <div className="space-y-1.5">
              <span className="text-slate-500 dark:text-slate-400 text-[11px] block">ชื่อทรัพย์สิน / รายการ</span>
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100 block">
                {asset.asset_name || asset.type_code || "-"}
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="text-slate-500 dark:text-slate-400 text-[11px] block">หมวดหมู่ทรัพย์สิน (Group)</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 block">
                {asset.group_name || `หมวด ${asset.group_code || "-"}`}
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="text-slate-500 dark:text-slate-400 text-[11px] block">สาขา / แผนกจัดเก็บ</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 block">
                {asset.branch_name ? `${asset.branch_code} — ${asset.branch_name}` : `สาขา ${asset.branch_code || "00"}`}
                {asset.dept_name && ` (${asset.dept_name})`}
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="text-slate-500 dark:text-slate-400 text-[11px] block">เลขบาร์โค้ด / ทะเบียนอ้างอิง</span>
              <span className="font-mono text-slate-700 dark:text-slate-300 block">
                {asset.barcode || "-"}
              </span>
            </div>
          </div>

          {/* Valuation & Depreciation Summary */}
          <div className="space-y-2">
            <h3 className="font-bold text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
              มูลค่าและการคิดค่าเสื่อมราคา (Cost & Depreciation)
            </h3>
            <div className="grid grid-cols-4 gap-2.5">
              <div className="p-3 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-500 block">ราคาทุนเริ่มแรก (Cost)</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs mt-1 block">
                  ฿{formatCurrency(cost)}
                </span>
              </div>

              <div className="p-3 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-500 block">ค่าเสื่อมสะสม (Acc. Dep)</span>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs mt-1 block">
                  ฿{formatCurrency(accDep)}
                </span>
              </div>

              <div className="p-3 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-500 block">มูลค่าสุทธิ (NBV)</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs mt-1 block">
                  ฿{formatCurrency(nbv)}
                </span>
              </div>

              <div className="p-3 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-500 block">ราคาซาก (Salvage)</span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300 text-xs mt-1 block">
                  ฿{formatCurrency(salvage)}
                </span>
              </div>
            </div>
          </div>

          {/* Dates & Status */}
          <div className="grid grid-cols-3 gap-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-[11px]">
            <div>
              <span className="text-slate-500 block">วันที่ได้มา (Acquisition):</span>
              <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {asset.start_date || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">วันสิ้นสุดอายุการใช้งาน:</span>
              <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {asset.end_date || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">สถานะทรัพย์สิน:</span>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] px-2 py-0 mt-0.5",
                  asset.status === "A" && "bg-emerald-50 text-emerald-700 border-emerald-300",
                  asset.status === "D" && "bg-rose-50 text-rose-700 border-rose-300",
                  asset.status === "S" && "bg-blue-50 text-blue-700 border-blue-300",
                  asset.status === "N" && "bg-purple-50 text-purple-700 border-purple-300"
                )}
              >
                {asset.status === "A" ? "ใช้งานปกติ (Active)" : asset.status === "D" ? "ตัดจำหน่ายชำรุด (Damaged)" : asset.status === "S" ? "ขายแล้ว (Sold)" : asset.status === "N" ? "บริจาคแล้ว (Donated)" : asset.status || "ปกติ"}
              </Badge>
            </div>
          </div>
        </div>

        {/* Footer with Actions */}
        <DialogFooter className="bg-slate-50 dark:bg-slate-900/80 px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center sm:justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs border-slate-300 dark:border-slate-700"
          >
            ปิดหน้าต่าง (Esc)
          </Button>
          <Button
            size="sm"
            onClick={handlePrint}
            className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <Printer className="h-3.5 w-3.5 mr-1.5" />
            พิมพ์บัตรทรัพย์สิน
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
