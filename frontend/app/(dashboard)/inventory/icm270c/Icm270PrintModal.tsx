"use client"

import React, { useEffect, useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn, formatCurrency } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Icm270DocumentDetail } from "./types"

interface Icm270PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: Icm270DocumentDetail | null
  initialFormType?: "TRANSFER" | "RUSTPROOF"
  onMarkedPrinted: () => void
}

export function Icm270PrintModal({
  open,
  onOpenChange,
  detail,
  initialFormType = "TRANSFER",
  onMarkedPrinted,
}: Icm270PrintModalProps) {
  const [formType, setFormType] = useState<"TRANSFER" | "RUSTPROOF" | "GL">(initialFormType)

  useEffect(() => {
    if (open) setFormType(initialFormType)
  }, [open, initialFormType])

  if (!detail) return null

  const now = new Date()
  const printDate = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
  const printTime = now.toTimeString().slice(0, 8)
  const isRustproof = formType === "RUSTPROOF"
  const formHeading = isRustproof ? "ใบอนุมัติพ่นกันสนิมรถใหม่" : "ใบรับโอนรถยนต์"

  const handlePrint = async () => {
    if (formType === "GL") {
      printElement("icm270-print-gl", `รายการลงบัญชี เลขที่ ${detail.doc_no_formatted}`)
      return
    }
    try {
      const qs = new URLSearchParams({
        company_code: detail.company_code,
        branch_code: detail.branch_code,
      })
      await fetch(`/api/v1/inv/icm270/${encodeURIComponent(detail.doc_code)}/${detail.doc_no}/reprint?${qs.toString()}`, {
        method: "POST",
      })
      onMarkedPrinted()
    } catch {
      // ดำเนินการพิมพ์ต่อได้แม้บันทึกสถานะพิมพ์ซ้ำไม่สำเร็จ
    }
    printElement("printable-area", `${formHeading} เลขที่ ${detail.doc_no_formatted}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์เอกสาร
              {detail.printed && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำ
                </span>
              )}
            </DialogTitle>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFormType("TRANSFER")}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold transition-colors",
                  formType === "TRANSFER"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                )}
              >
                ใบรับโอนรถยนต์
              </button>
              <button
                type="button"
                onClick={() => setFormType("RUSTPROOF")}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold transition-colors",
                  formType === "RUSTPROOF"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                )}
              >
                ใบอนุมัติพ่นกันสนิมรถใหม่
              </button>
              <button
                type="button"
                onClick={() => setFormType("GL")}
                className={cn(
                  "px-3 py-1 rounded text-xs font-semibold transition-colors inline-flex items-center gap-1",
                  formType === "GL"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                รายการลงบัญชี
              </button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {formType === "GL" ? (
            <StandardGlPrintView
              id="icm270-print-gl"
              companyName={detail.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={detail.to_warehouse_name || detail.branch_name || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญรับโอนรถยนต์ และรายการลงบัญชีแยกประเภท"
              docNo={detail.doc_no_formatted}
              docDate={detail.doc_date_formatted}
              metaLines={[
                { label: "ต้นทาง → ปลายทาง", value: `${detail.from_warehouse_name || detail.from_warehouse} → ${detail.to_warehouse_name || detail.to_warehouse}` },
                { label: "เอกสารอ้างอิง", value: detail.ref_doc_no },
              ]}
              lines={detail.gl_entries || []}
            />
          ) : (
          <div
            id="printable-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4"
          >
            {/* ส่วนหัวแบบฟอร์ม */}
            <div className="space-y-1 border-b border-black pb-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold">{detail.printed ? "** พิมพ์ซ้ำ **" : ""}</span>
                <span className="font-mono">
                  {printDate} &nbsp; {printTime}
                </span>
              </div>

              <div className="grid grid-cols-12 items-start">
                <div className="col-span-3" />
                <div className="col-span-6 text-center space-y-0.5">
                  <div className="text-base font-bold">{detail.company_name || "บ.ระยองอีซูซุเซลส์ จก."}</div>
                  <div className="text-sm font-bold">{formHeading}</div>
                  <div>
                    สาขา <span className="font-semibold">{detail.to_warehouse_name || detail.branch_name}</span>
                  </div>
                  <div>
                    วันที่ <span className="font-mono font-semibold">{detail.doc_day}</span>{" "}
                    <span>{detail.doc_thai_month_year}</span>
                  </div>
                </div>
                <div className="col-span-3 text-right space-y-0.5">
                  <div>
                    เลขที่ <span className="font-mono font-bold text-sm">{detail.doc_no_formatted}</span>
                  </div>
                  {isRustproof && detail.rustproof_pos.length > 0 && (
                    <div className="text-[11px] font-mono">
                      อ้างใบสั่งซื้อ {detail.rustproof_pos.map((po) => po.po_no_formatted).join(", ")}
                    </div>
                  )}
                </div>
              </div>

              {!isRustproof && (
                <div className="grid grid-cols-12 gap-2 pt-2 text-xs">
                  <div className="col-span-4">
                    <span className="font-bold">ต้นทาง</span>{" "}
                    <span>{detail.from_warehouse_name || "บจก.ยานสยามขนส่ง"}</span>
                  </div>
                  <div className="col-span-3">
                    <span className="font-bold">ค่าขนส่ง</span>{" "}
                    <span className="font-mono">{formatCurrency(detail.transport_amount)}</span> บาท
                  </div>
                  <div className="col-span-3">
                    <span className="font-bold">เลขที่เอกสารอ้างอิง</span>{" "}
                    <span className="font-mono">{detail.ref_doc_no || "-"}</span>
                  </div>
                  <div className="col-span-2 text-right">
                    <span className="font-bold">วันที่</span>{" "}
                    <span className="font-mono">{detail.ref_doc_date_formatted || "-"}</span>
                  </div>
                </div>
              )}
            </div>

            {/* ตารางรายการ 7 คอลัมน์ตรงตาม PRTF */}
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b border-black bg-slate-100">
                  <th className="border-r border-black px-2 py-1.5 text-left">รหัสสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">รุ่นรถยนต์</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">เลขเครื่อง</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">เลขแชสซี</th>
                  <th className="border-r border-black px-2 py-1.5 text-center w-14">สี</th>
                  <th className="border-r border-black px-2 py-1.5 text-right w-14">จำนวน</th>
                  <th className="px-2 py-1.5 text-center w-14">หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((it) => (
                  <tr key={`${it.seq_no}-${it.chassis_no}`} className="border-b border-slate-300">
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.item_code}</td>
                    <td className="border-r border-black px-2 py-1.5">{it.item_name}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono">{it.engine_no || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.chassis_no}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center font-mono">{it.color_code}</td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">{it.qty.toLocaleString("th-TH")}</td>
                    <td className="px-2 py-1.5 text-center">{it.unit_name || "คัน"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* ส่วนท้ายแบบฟอร์มตาม PRTF จริง */}
            {!isRustproof ? (
              <div className="space-y-3 pt-2">
                <div className="space-y-1">
                  <div>
                    <span className="font-bold">อุปกรณ์ติดรถยนต์ :</span>{" "}
                    <span>{detail.equipment_1 || "-"}</span>
                    {detail.equipment_2 ? `  ${detail.equipment_2}` : ""}
                  </div>
                  <div className="pt-1">
                    ได้รับรถยนต์คันดังกล่าวที่อยู่ในสภาพเรียบร้อยตามรายการที่แจ้งไว้ดังกล่าวข้างต้นทุกประการ
                  </div>
                  <div>
                    <span className="font-bold">หมายเหตุ :</span> {detail.description || "-"}
                  </div>
                </div>

                <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                  <div>
                    <div className="border-b border-black h-7 mb-1" />
                    <div className="font-semibold">ผู้จัดทำ</div>
                    <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                  </div>
                  <div>
                    <div className="border-b border-black h-7 mb-1" />
                    <div className="font-semibold">ผู้รับรถ</div>
                    <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                  </div>
                  <div>
                    <div className="border-b border-black h-7 mb-1" />
                    <div className="font-semibold">ผู้อนุมัติ</div>
                    <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="space-y-1">
                  <div>
                    <span className="font-bold">สถานที่พ่นกันสนิม :</span> ศูนย์ป้องกันสนิมรถยนต์คาร์การ์ด
                  </div>
                  <div className="pt-1 leading-relaxed">
                    <span className="font-bold">หมายเหตุ :</span>{" "}
                    ผู้เบิกรถกรุณาตรวจสอบสภาพรถยนต์และอุปกรณ์ให้เรียบร้อยก่อนนำรถออกและส่งมอบรถคืนบริษัท
                    หากทางบริษัทตรวจพบความบกพร่องหรือความเสียหายเกี่ยวกับตัวรถ ทางผู้ขอเบิกต้องรับผิดชอบในความเสียหายนั้น
                  </div>
                </div>

                <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                  <div>
                    <div className="border-b border-black h-7 mb-1" />
                    <div className="font-semibold">ผู้ขอเบิกรถใหม่</div>
                    <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                  </div>
                  <div>
                    <div className="border-b border-black h-7 mb-1" />
                    <div className="font-semibold">สต๊อกรถ</div>
                    <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                  </div>
                  <div>
                    <div className="border-b border-black h-7 mb-1" />
                    <div className="font-semibold">ผู้อนุมัติปล่อยรถ</div>
                    <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t bg-white dark:bg-slate-950 flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="h-7 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์เอกสาร
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 px-3 text-xs">
            ปิด (F3)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
