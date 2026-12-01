"use client"

import React, { useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlLine, StandardGlPrintView } from "@/components/StandardGlPrintView"
import { PendingGd2ItemLine } from "./types"

interface Icm260PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  docCode: string
  docNo: string
  companyCode: string
  companyName: string
  branchCode: string
  branchName: string
  docDateFormatted: string
  docDateThai: string
  fromWhs: string
  fromWhsName: string
  toWhs: string
  toWhsName: string
  refDocNo: string
  refDocDateFormatted: string
  freightAmount: number
  remarks1: string
  remarks2: string
  description: string
  items: PendingGd2ItemLine[]
  glEntries?: StandardGlLine[]
  isPrinted: boolean
  onMarkedPrinted: () => void
}

export function Icm260PrintModal(p: Icm260PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const now = new Date()
  const printDate = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getFullYear()).slice(-2)}`
  const printTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`
  const docNoStr = formatDocNo(p.docNo)

  const handlePrint = async () => {
    if (printTab === "gl") {
      printElement("icm260-print-gl", `รายการลงบัญชี เลขที่ ${docNoStr}`)
      return
    }
    if (p.docNo && Number(p.docNo) > 0) {
      try {
        const qs = new URLSearchParams({
          company_code: p.companyCode || "99",
          branch_code: p.branchCode || "00",
        })
        await fetch(
          `/api/v1/inv/icm260/${encodeURIComponent(p.docCode || "221")}/${encodeURIComponent(p.docNo)}/reprint?${qs.toString()}`,
          { method: "POST" }
        )
        p.onMarkedPrinted()
      } catch {
        // ดำเนินการพิมพ์ต่อได้แม้บันทึกสถานะพิมพ์ซ้ำไม่สำเร็จ
      }
    }
    printElement("printable-area", `ใบรับโอนรถยนต์ เลขที่ ${docNoStr}`)
  }

  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์ใบรับโอนรถยนต์
              {p.isPrinted && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำ
                </span>
              )}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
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
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {printTab === "gl" ? (
            <StandardGlPrintView
              id="icm260-print-gl"
              companyName={p.companyName || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={p.toWhsName || p.branchName || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญรับโอนรถยนต์ระหว่างสาขา และรายการลงบัญชีแยกประเภท"
              docNo={docNoStr}
              docDate={p.docDateFormatted}
              metaLines={[
                { label: "มาจาก → เข้าคลัง", value: `${p.fromWhs} ${p.fromWhsName} → ${p.toWhs} ${p.toWhsName}` },
                { label: "เอกสารอ้างอิง", value: p.refDocNo },
                { label: "คำอธิบาย", value: p.description || p.remarks1 },
              ]}
              lines={p.glEntries || []}
            />
          ) : (
          <div
            id="printable-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4"
          >
            {/* ส่วนหัวใบรับโอนรถยนต์ */}
            <div className="border-b border-black pb-3 space-y-1.5">
              <div className="flex items-start justify-between">
                <div className="text-base font-bold">{p.companyName || "บ.ระยองอีซูซุเซลส์ จก."}</div>
                <div className="text-right text-[11px] space-y-0.5">
                  <div>
                    วันที่พิมพ์: <span className="font-mono">{printDate}</span> เวลา <span className="font-mono">{printTime}</span>
                  </div>
                  {p.isPrinted && <div className="font-bold">** พิมพ์ซ้ำ **</div>}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="text-base font-bold">ใบรับโอนรถยนต์</div>
                <div className="font-bold">
                  เลขที่ <span className="font-mono text-sm">{docNoStr}</span>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2 pt-1 text-xs">
                <div className="col-span-6">
                  <span className="font-bold">สาขา:</span> {p.toWhsName || p.branchName || p.toWhs}
                </div>
                <div className="col-span-6 text-right">
                  <span className="font-bold">วันที่:</span> {p.docDateThai || p.docDateFormatted}
                </div>
                <div className="col-span-4">
                  <span className="font-bold">มาจาก:</span> {p.fromWhsName || p.fromWhs}
                </div>
                <div className="col-span-3">
                  <span className="font-bold">ค่าขนส่ง:</span>{" "}
                  <span className="font-mono">{formatCurrency(p.freightAmount)}</span> บาท
                </div>
                <div className="col-span-3">
                  <span className="font-bold">เลขที่ใบอ้างอิง:</span>{" "}
                  <span className="font-mono">{p.refDocNo ? formatDocNo(p.refDocNo) : "-"}</span>
                </div>
                <div className="col-span-2 text-right">
                  <span className="font-bold">วันที่:</span>{" "}
                  <span className="font-mono">{p.refDocDateFormatted || "-"}</span>
                </div>
              </div>
            </div>

            {/* ตารางรายการสินค้า 7 คอลัมน์ */}
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b border-black bg-slate-100">
                  <th className="border-r border-black px-2 py-1.5 text-left w-24">รหัสสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">ชื่อรถยนต์ / รุ่น</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-28">เลขเครื่อง</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-36">เลขคัสซี</th>
                  <th className="border-r border-black px-2 py-1.5 text-center w-16">สี</th>
                  <th className="border-r border-black px-2 py-1.5 text-right w-14">จำนวน</th>
                  <th className="px-2 py-1.5 text-center w-14">หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {p.items.map((it, idx) => (
                  <tr key={`${it.item_code}-${idx}`} className="border-b border-slate-300 align-top">
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.item_code}</td>
                    <td className="border-r border-black px-2 py-1.5">{it.item_name || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono">{it.engine_no || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono">{it.frame_no}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center font-mono">
                      {it.color_code}
                    </td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">
                      {(it.qty1 || 1).toLocaleString("en-US")}
                    </td>
                    <td className="px-2 py-1.5 text-center">{it.unit_name || "คัน"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* ส่วนท้าย อุปกรณ์ติดรถยนต์ ข้อความรับรอง หมายเหตุ และ 3 ช่องลายเซ็น */}
            <div className="signature-container space-y-3 pt-2">
              <div className="border border-black p-2.5 space-y-1 text-xs">
                <div>
                  <span className="font-bold">อุปกรณ์ติดรถยนต์:</span>{" "}
                  {[p.remarks1, p.remarks2].filter((x) => (x || "").trim()).join(" / ") || "-"}
                </div>
                <div className="font-semibold pt-1">
                  ได้รับรถยนต์ไว้ตามรายการที่ระบุข้างต้นครบถ้วน สมบูรณ์อุปกรณ์ และได้ตรวจเช็คสภาพเรียบร้อยแล้ว
                </div>
                <div className="pt-1 flex flex-wrap justify-between gap-2">
                  <span>
                    <span className="font-bold">หมายเหตุ:</span> {p.description || "-"}
                  </span>
                  <span>
                    <span className="font-bold">ค่าขนส่ง:</span>{" "}
                    <span className="font-mono">{formatCurrency(p.freightAmount)}</span> บาท
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs">
                <div>
                  <div className="border-b border-dotted border-black h-7 mb-1" />
                  <div className="font-semibold">ผู้ส่งของ</div>
                  <div className="text-[11px] text-slate-600 mt-1">( ........................................ )</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-black h-7 mb-1" />
                  <div className="font-semibold">ผู้รับรถ</div>
                  <div className="text-[11px] text-slate-600 mt-1">( ........................................ )</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-black h-7 mb-1" />
                  <div className="font-semibold">ผู้อนุมัติ</div>
                  <div className="text-[11px] text-slate-600 mt-1">( ........................................ )</div>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t bg-white dark:bg-slate-950 flex items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => p.onOpenChange(false)} className="h-7 px-3 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="h-7 px-4 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            สั่งพิมพ์เอกสาร
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
