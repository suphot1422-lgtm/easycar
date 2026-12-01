"use client"

import React, { useEffect, useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Icm230DocumentDetail, formatThaiLongDate, getTodayDmy } from "./types"

interface Icm230PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: Icm230DocumentDetail | null
}

export function Icm230PrintModal({ open, onOpenChange, detail }: Icm230PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "F12") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  if (!detail) return null

  const docNoStr = formatDocNo(detail.doc_no)
  const nowTime = new Date().toLocaleTimeString("th-TH", { hour12: false })
  const printDateStr = getTodayDmy()

  const handlePrint = async () => {
    if (printTab === "gl") {
      printElement("icm230-print-gl", `รายการลงบัญชี เลขที่ ${docNoStr}`)
      return
    }
    try {
      const qs = new URLSearchParams({
        company: detail.company_code || "99",
        branch: detail.branch_code || "00",
      })
      await fetch(`/api/v1/inv/icm230/${encodeURIComponent(detail.doc_code)}/${detail.doc_no}/reprint?${qs.toString()}`, {
        method: "POST",
      })
    } catch {
      // ดำเนินการสั่งพิมพ์ต่อได้ทันที
    }
    printElement("printable-area", `ใบรับโอนรถยนต์ เลขที่ ${docNoStr}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์ใบรับโอนรถยนต์
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={printTab === "doc" ? "default" : "outline"}
                onClick={() => setPrintTab("doc")}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                ใบรับโอนรถยนต์
              </Button>
              <Button
                type="button"
                size="sm"
                variant={printTab === "gl" ? "default" : "outline"}
                onClick={() => setPrintTab("gl")}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                รายการลงบัญชี
              </Button>
              <Button type="button" size="sm" onClick={handlePrint} className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5">
                <Printer className="w-3.5 h-3.5" />
                พิมพ์เอกสาร
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 px-3 text-xs">
                ปิด (F3)
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {printTab === "gl" ? (
            <StandardGlPrintView
              id="icm230-print-gl"
              companyName={detail.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={detail.to_whs_name || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญรับโอนรถยนต์ และรายการลงบัญชีแยกประเภท"
              docNo={docNoStr}
              docDate={detail.doc_date_formatted}
              metaLines={[
                { label: "ต้นทาง → ปลายทาง", value: `${detail.print_from_whs_name || detail.from_whs_name} → ${detail.to_whs_name || detail.to_whs}` },
                { label: "เอกสารอ้างอิง", value: detail.ref_doc },
              ]}
              lines={detail.gl_entries || []}
            />
          ) : (
          <div
            id="printable-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4"
          >
            {/* ส่วนหัวใบรับโอนรถยนต์ตามแบบฟอร์ม ICM113P */}
            <div className="border-b-2 border-black pb-3 space-y-1.5">
              <div className="flex items-start justify-between">
                <div className="w-36 text-[11px] text-slate-600" />
                <div className="text-center flex-1">
                  <div className="text-base font-bold">{detail.company_name}</div>
                  <div className="text-sm font-bold mt-0.5">ใบรับโอนรถยนต์</div>
                  <div className="text-xs font-semibold">สาขา {detail.to_whs_name || detail.to_whs}</div>
                  <div className="text-xs">วันที่ {formatThaiLongDate(detail.doc_date_formatted)}</div>
                </div>
                <div className="w-40 text-right text-[11px] space-y-0.5">
                  <div>วันที่พิมพ์: <span className="font-mono">{printDateStr}</span></div>
                  <div>เวลา: <span className="font-mono">{nowTime}</span></div>
                  <div className="pt-1 font-bold text-xs">
                    เลขที่ <span className="font-mono text-sm">{docNoStr}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 pt-2 text-xs">
                <div className="col-span-4">
                  <span className="font-bold">ต้นทาง:</span> {detail.print_from_whs_name || detail.from_whs_name}
                </div>
                <div className="col-span-3">
                  <span className="font-bold">ค่าขนส่ง:</span>{" "}
                  <span className="font-mono font-semibold">{formatCurrency(detail.transfer_amount)}</span> บาท
                </div>
                <div className="col-span-3">
                  <span className="font-bold">เลขที่เอกสารอ้างอิง:</span>{" "}
                  <span className="font-mono">{detail.ref_doc || "-"}</span>
                </div>
                <div className="col-span-2 text-right">
                  <span className="font-bold">วันที่:</span>{" "}
                  <span className="font-mono">{detail.ref_date_formatted || "-"}</span>
                </div>
              </div>
            </div>

            {/* ตารางรายการรถยนต์ตามแบบฟอร์ม ICM113P */}
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b border-black bg-slate-100">
                  <th className="border-r border-black px-2 py-1.5 text-left w-28">รหัสสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">รุ่นรถยนต์</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-32">เลขเครื่อง</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-36">เลขคัสซี</th>
                  <th className="border-r border-black px-2 py-1.5 text-center w-16">สี</th>
                  <th className="border-r border-black px-2 py-1.5 text-right w-14">จำนวน</th>
                  <th className="px-2 py-1.5 text-center w-16">หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((it, idx) => (
                  <tr key={`${it.seq_no}-${idx}`} className="border-b border-slate-300">
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.item_code}</td>
                    <td className="border-r border-black px-2 py-1.5">{it.item_name}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono">{it.engine_no || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.frame_no}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center font-mono">{it.color_code}</td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">{(it.qty || 0).toLocaleString("th-TH")}</td>
                    <td className="px-2 py-1.5 text-center">{it.unit_name || "คัน"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* ส่วนท้าย อุปกรณ์ติดรถยนต์ ข้อความรับรอง หมายเหตุ และช่องลงนาม 3 ช่อง */}
            <div className="summary-container space-y-3 pt-2">
              <div className="border border-black p-2.5 space-y-1">
                <div className="font-bold">อุปกรณ์ติดรถยนต์:</div>
                <div className="pl-4">{detail.remarks_1 || "-"}</div>
                {detail.remarks_2 && <div className="pl-4">{detail.remarks_2}</div>}
              </div>

              <div className="text-xs leading-relaxed">
                ได้รับรถยนต์คันดังกล่าวข้างต้นไว้ในสภาพที่เรียบร้อย พร้อมอุปกรณ์ ที่ได้ตรวจรับไว้ดังกล่าวข้างต้นทุกประการ
              </div>

              <div className="flex items-center justify-between text-xs border-t border-slate-300 pt-2">
                <div>
                  <span className="font-bold">หมายเหตุ:</span> {detail.description || "-"}
                </div>
                <div>
                  <span className="font-bold">ค่าขนส่ง:</span>{" "}
                  <span className="font-mono font-semibold">{formatCurrency(detail.transfer_amount)}</span> บาท
                </div>
              </div>
            </div>

            <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
              <div>
                <div className="border-b border-dotted border-black h-7 mb-1" />
                <div>ผู้จัดทำ</div>
                <div className="text-slate-500 mt-1">( ........................................ )</div>
              </div>
              <div>
                <div className="border-b border-dotted border-black h-7 mb-1" />
                <div>ผู้รับรถ</div>
                <div className="text-slate-500 mt-1">( ........................................ )</div>
              </div>
              <div>
                <div className="border-b border-dotted border-black h-7 mb-1" />
                <div>ผู้อนุมัติ</div>
                <div className="text-slate-500 mt-1">( ........................................ )</div>
              </div>
            </div>
          </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
