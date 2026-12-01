"use client"

import React, { useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlLine, StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Icm250PrintData } from "./types"

interface Icm250PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Icm250PrintData | null
  glEntries?: StandardGlLine[]
  onMarkedPrinted?: () => void
}

export function Icm250PrintModal({ open, onOpenChange, data, glEntries = [], onMarkedPrinted }: Icm250PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  if (!data) return null

  const docNoStr = formatDocNo(data.doc_no)
  const isCancelled = data.status === "I"

  const handlePrint = async () => {
    if (printTab === "gl") {
      printElement("icm250-print-gl", `รายการลงบัญชี เลขที่ ${docNoStr}`)
      return
    }
    if (data.doc_no > 0) {
      try {
        const qs = new URLSearchParams({
          company_code: data.company_code || "99",
          branch_code: data.branch_code || "00",
        })
        await fetch(
          `/api/v1/inv/icm250/${encodeURIComponent(data.doc_code || "221")}/${data.doc_no}/reprint?${qs.toString()}`,
          { method: "POST" }
        )
        onMarkedPrinted?.()
      } catch {
        // ดำเนินการสั่งพิมพ์ต่อได้
      }
    }
    printElement("printable-area", `ใบโอนย้ายสินค้า เลขที่ ${docNoStr}`)
  }

  const remarksJoined = [data.remarks_1, data.remarks_2, data.description]
    .filter((x) => (x || "").trim().length > 0)
    .join(" · ")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์ใบโอนย้ายสินค้า
              {data.is_printed && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำสำเนา
                </span>
              )}
              {isCancelled && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                  เอกสารถูกยกเลิก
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
                ใบโอนย้ายสินค้า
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
              id="icm250-print-gl"
              companyName={data.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={data.from_whs_name || data.branch_name || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญโอนย้ายสินค้า และรายการลงบัญชีแยกประเภท"
              docNo={docNoStr}
              docDate={data.doc_date_formatted || `${data.print_day} ${data.print_month_year_thai}`}
              metaLines={[
                { label: "จากคลัง → เข้าคลัง", value: `${data.from_whs} ${data.from_whs_name} → ${data.dest_branch} ${data.dest_branch_name}` },
                { label: "เอกสารอ้างอิง", value: data.ref_doc_no },
                { label: "หมายเหตุ", value: remarksJoined },
              ]}
              lines={glEntries}
            />
          ) : (
          <div
            id="printable-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4 relative"
          >
            {isCancelled && (
              <div className="text-center text-rose-700 font-bold border border-rose-400 bg-rose-50 py-1">
                *** เอกสารฉบับนี้ถูกยกเลิกแล้ว ***
              </div>
            )}

            {/* ส่วนหัวเอกสารตามแบบฟอร์มใบโอนย้ายสินค้า */}
            <div className="space-y-1 border-b border-black pb-3">
              <div className="text-center text-base font-bold">
                {data.company_name || "บ.ระยองอีซูซุเซลส์ จก."}
              </div>
              <div className="grid grid-cols-12 items-center">
                <div className="col-span-3" />
                <div className="col-span-6 text-center text-sm font-bold">ใบโอนย้ายสินค้า</div>
                <div className="col-span-3 text-right font-mono font-bold">
                  เลขที่ {docNoStr}
                </div>
              </div>
              <div className="text-center font-semibold">
                สาขา {data.from_whs_name || data.branch_name}
              </div>
              <div className="text-center">
                วันที่ <span className="font-mono font-semibold">{data.print_day}</span>{" "}
                <span>{data.print_month_year_thai}</span>
              </div>
            </div>

            {/* ข้อมูลคลังต้นทาง / คลังปลายทาง / ค่าขนย้าย */}
            <div className="grid grid-cols-12 gap-y-1.5 border border-black p-3 text-xs">
              <div className="col-span-6">
                <span className="font-bold">จากคลัง:</span>{" "}
                <span>{data.from_whs} — {data.from_whs_name}</span>
              </div>
              <div className="col-span-6 text-right">
                <span className="font-bold">เลขที่เอกสารอ้างอิง:</span>{" "}
                <span className="font-mono">{data.ref_doc_no || "-"}</span>{" "}
                <span className="font-bold ml-3">วันที่:</span>{" "}
                <span className="font-mono">{data.ref_doc_date_formatted || "-"}</span>
              </div>
              <div className="col-span-6">
                <span className="font-bold">เข้าคลัง:</span>{" "}
                <span>{data.dest_branch} — {data.dest_branch_name}</span>
              </div>
              <div className="col-span-6 text-right">
                <span className="font-bold">ค่าขนย้าย:</span>{" "}
                <span className="font-mono font-semibold">{formatCurrency(data.total_freight_amount)}</span>{" "}
                <span>บาท</span>
              </div>
            </div>

            {/* ตารางรายการสินค้า 7 คอลัมน์ */}
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b border-black bg-slate-100">
                  <th className="border-r border-black px-2 py-1.5 text-left w-24">รหัสสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">ชื่อสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-28">เลขเครื่องยนต์</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-40">เลขคัสซี/ตัวถัง</th>
                  <th className="border-r border-black px-2 py-1.5 text-center w-16">สี</th>
                  <th className="border-r border-black px-2 py-1.5 text-right w-14">จำนวน</th>
                  <th className="px-2 py-1.5 text-center w-16">หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((it, idx) => (
                  <tr key={`${it.frame_no}-${idx}`} className="border-b border-slate-300 align-top">
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.item_code}</td>
                    <td className="border-r border-black px-2 py-1.5">{it.item_name}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono">{it.engine_no || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.frame_no}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center font-mono">{it.color_code}</td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">
                      {Number(it.qty || 0).toLocaleString("en-US")}
                    </td>
                    <td className="px-2 py-1.5 text-center">{it.unit_name || "คัน"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* ข้อความรับรองและหมายเหตุ */}
            <div className="summary-container border border-black p-3 space-y-2">
              <div className="text-[11px] leading-relaxed">
                ได้รับสินค้าย้ายคลังตามรายการข้างต้นนี้ไว้ถูกต้องเรียบร้อยแล้ว และหากมีหมายเหตุ ข้างต้นได้แจ้งเหตุและลงนามรับรองให้ทราบแล้ว
              </div>
              <div className="pt-1 border-t border-slate-300 flex items-baseline justify-between gap-4">
                <div>
                  <span className="font-bold">หมายเหตุ:</span>{" "}
                  <span>{remarksJoined || "-"}</span>
                </div>
                <div className="shrink-0">
                  <span className="font-bold">มูลค่าสินค้ารวม:</span>{" "}
                  <span className="font-mono font-bold">{formatCurrency(data.total_goods_cost)}</span>{" "}
                  <span>บาท</span>
                </div>
              </div>
            </div>

            {/* ช่องลงนาม 3 ช่องแนวนอน */}
            <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
              <div className="space-y-1">
                <div className="border-b border-dotted border-black h-7" />
                <div className="font-semibold">ลงชื่อผู้จัดทำ</div>
                <div className="text-slate-600">( ................................................ )</div>
              </div>
              <div className="space-y-1">
                <div className="border-b border-dotted border-black h-7" />
                <div className="font-semibold">ลงชื่อผู้ส่งของ</div>
                <div className="text-slate-600">( ................................................ )</div>
              </div>
              <div className="space-y-1">
                <div className="border-b border-dotted border-black h-7" />
                <div className="font-semibold">ลงชื่อผู้รับสินค้า</div>
                <div className="text-slate-600">( ................................................ )</div>
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t bg-white dark:bg-slate-950 flex items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 px-3 text-xs">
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
