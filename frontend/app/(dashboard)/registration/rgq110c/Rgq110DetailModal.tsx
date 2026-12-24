"use client"

import React, { useCallback, useEffect } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { FileCheck2, Printer } from "lucide-react"
import { printElement } from "@/lib/print-utils"
import { fmtMoney, Rgq110Item } from "./types"

interface Rgq110DetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: Rgq110Item | null
  companyCode: string
  companyName: string
}

export function Rgq110DetailModal({
  open,
  onOpenChange,
  item,
  companyCode,
  companyName,
}: Rgq110DetailModalProps) {
  const printId = "rgq110-detail-print"

  const handlePrint = useCallback(() => {
    if (!item) return
    printElement(printId, `สถานะการจดทะเบียน ${item.chassis_no || item.doc_no_fmt}`)
  }, [item])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      } else if (e.key === "F8" && item) {
        e.preventDefault()
        handlePrint()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, item, onOpenChange, handlePrint])

  if (!item) return null
  const netDiff = item.amount - item.actual_amount

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader className="shrink-0 px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-emerald-700" />
            รายละเอียดสถานะงานจดทะเบียน
          </DialogTitle>
          <div className="flex items-center gap-1.5">
            <Badge
              variant="outline"
              className={item.doc_code === "171" ? "border-blue-300 bg-blue-50 text-blue-700 text-xs" : "border-indigo-300 bg-indigo-50 text-indigo-700 text-xs"}
            >
              {item.payer_label}
            </Badge>
            <Badge
              variant="outline"
              className={item.is_cleared ? "border-emerald-300 bg-emerald-50 text-emerald-700 text-xs" : "border-amber-300 bg-amber-50 text-amber-700 text-xs"}
            >
              {item.is_cleared ? "เคลียร์/จดทะเบียนแล้ว" : "รอเคลียร์/ดำเนินการ"}
            </Badge>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 text-xs">
          <div id={printId} className="space-y-4 bg-white text-slate-900">
            <div className="border-b-2 border-slate-900 pb-2 text-center">
              <div className="font-bold text-base">{companyCode} — {companyName}</div>
              <div className="text-sm font-semibold text-emerald-800 mt-0.5">รายละเอียดสถานะข้อมูลการจดทะเบียนรถยนต์</div>
            </div>

            <div className="border border-slate-200 rounded-lg p-3 bg-sky-50/40 space-y-2">
              <div className="font-bold text-slate-800 border-b border-slate-200 pb-1">1. ข้อมูลใบเสร็จรับเงิน / ใบสั่งซื้อ และข้อมูลรถ</div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">สาขา:</span>
                  <span className="font-semibold">{item.branch_code} — {item.branch_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ประเภทผู้จ่าย:</span>
                  <span className="font-semibold">{item.payer_label}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบเสร็จ / ใบสั่งซื้อ:</span>
                  <span className="font-mono font-bold">{item.doc_no_fmt} ({item.doc_date || "-"})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ใบกำกับภาษี:</span>
                  <span className="font-mono">{item.tax_inv_no ? `${String(item.tax_inv_no).padStart(6, "0")} (${item.tax_inv_date || "-"})` : "-"}</span>
                </div>
                {item.ref_order_no && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">ใบสั่งจอง / อ้างอิง:</span>
                    <span className="font-mono">{item.ref_order_no} ({item.ref_order_date || "-"})</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขตัวถัง (คัสซี):</span>
                  <span className="font-mono font-bold text-emerald-800">{item.chassis_no || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขเครื่องยนต์:</span>
                  <span className="font-mono">{item.engine_no || "-"}</span>
                </div>
                <div className="col-span-2 flex justify-between border-t border-slate-200 pt-1">
                  <span className="text-slate-500">ลูกค้า / โทรศัพท์:</span>
                  <span className="font-semibold">
                    {item.customer_code} {item.customer_name !== item.customer_code ? `— ${item.customer_name}` : ""}
                    {item.customer_phone ? ` (โทร. ${item.customer_phone})` : ""}
                  </span>
                </div>
                <div className="col-span-2 flex justify-between font-bold text-sm border-t border-slate-200 pt-1">
                  <span>จำนวนเงินรับ / สั่งซื้อ:</span>
                  <span className="font-mono text-slate-900">{fmtMoney(item.amount)} บาท</span>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-3 bg-white space-y-2">
              <div className="font-bold text-slate-800 border-b border-slate-200 pb-1">2. ข้อมูลการเคลียร์ทะเบียน ใบเสร็จขนส่ง และป้ายแดง</div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">ใบเคลียร์ / ใบรับของ:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {item.clear_doc_no ? `${item.clear_doc_no} (${item.clear_date || "-"})` : "รอเคลียร์"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขทะเบียนรถ:</span>
                  <span className="font-bold text-slate-900">{item.license_plate || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">จังหวัด:</span>
                  <span className="font-semibold">{item.province_name || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ใบเสร็จขนส่ง:</span>
                  <span className="font-mono">{item.dlt_receipt_no ? `${item.dlt_receipt_no} (${item.dlt_receipt_date || "-"})` : "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ป้ายแดง:</span>
                  <span className="font-mono font-bold text-rose-700">{item.red_plate || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ยอดจดทะเบียนจริง:</span>
                  <span className="font-mono font-bold text-emerald-700">{fmtMoney(item.actual_amount)} บาท</span>
                </div>
                <div className="col-span-2 flex justify-between font-bold border-t border-slate-200 pt-1">
                  <span>ส่วนต่างคงเหลือ (รับ - จ่ายจริง):</span>
                  <span className={`font-mono ${netDiff < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                    {fmtMoney(netDiff)} บาท
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="shrink-0 px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ปิด (F3)
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
            onClick={handlePrint}
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์เอกสาร (F8)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
