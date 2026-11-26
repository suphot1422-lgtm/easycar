"use client"

import React, { useMemo, useState } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn, formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { Icr110VoucherDetail, PRINT_FORM_LABELS, PrintFormType } from "./types"

interface Icr110PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  vouchers: Icr110VoucherDetail[]
  onPrintedDone: () => void
}

export function Icr110PrintModal({
  open,
  onOpenChange,
  vouchers,
  onPrintedDone,
}: Icr110PrintModalProps) {
  const [overrideForm, setOverrideForm] = useState<PrintFormType | "AUTO">("AUTO")

  const firstVoucher = vouchers[0]
  const isBatch = vouchers.length > 1
  const nowStr = useMemo(() => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear()).slice(-2)
    return `${dd}/${mm}/${yy} ${d.toTimeString().slice(0, 8)}`
  }, [open])

  if (!firstVoucher) return null

  const activeFormForSingle: PrintFormType =
    overrideForm === "AUTO"
      ? ((firstVoucher.header.print_form as PrintFormType) || "ICM111P")
      : overrideForm

  const handlePrint = async () => {
    for (const v of vouchers) {
      const h = v.header
      if (h.doc_no > 0) {
        try {
          const qs = new URLSearchParams({
            company_code: h.company_code || "99",
            branch_code: h.branch_code || "00",
          })
          await fetch(
            `/api/v1/inv/icr110/${encodeURIComponent(h.doc_code)}/${h.doc_no}/reprint?${qs.toString()}`,
            { method: "POST" }
          )
        } catch {
          // ดำเนินการพิมพ์ต่อได้
        }
      }
    }
    onPrintedDone()
    const title = isBatch
      ? `แบบฟอร์มเอกสารคลังสินค้า จำนวน ${vouchers.length} ฉบับ`
      : `${PRINT_FORM_LABELS[activeFormForSingle]} เลขที่ ${formatDocNo(firstVoucher.header.doc_no)}`
    printElement("printable-area", title)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900"
      >
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              <span>
                {isBatch
                  ? `ตัวอย่างก่อนพิมพ์แบบฟอร์ม (${vouchers.length} ฉบับ)`
                  : `ตัวอย่างก่อนพิมพ์${PRINT_FORM_LABELS[activeFormForSingle]}`}
              </span>
              {!isBatch && firstVoucher.header.is_printed && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำ
                </span>
              )}
              {!isBatch && firstVoucher.header.status === "I" && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                  เอกสารยกเลิก
                </span>
              )}
            </DialogTitle>

            <div className="flex flex-wrap items-center gap-1.5">
              {!isBatch && (
                <div className="flex items-center gap-1 mr-2">
                  {(["AUTO", "ICM111P", "ICM112P", "ICM113P", "ICM115P"] as const).map((ft) => (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setOverrideForm(ft)}
                      className={cn(
                        "px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer",
                        overrideForm === ft
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                      )}
                    >
                      {ft === "AUTO" ? "อัตโนมัติ" : PRINT_FORM_LABELS[ft]}
                    </button>
                  ))}
                </div>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handlePrint}
                className="h-7 px-3.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                สั่งพิมพ์เอกสาร
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-7 px-3 text-xs"
              >
                ปิด (F3)
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4">
          <div id="printable-area" className="space-y-6">
            {vouchers.map((v, vIdx) => {
              const formToRender: PrintFormType =
                !isBatch && overrideForm !== "AUTO"
                  ? overrideForm
                  : ((v.header.print_form as PrintFormType) || "ICM111P")
              return (
                <div
                  key={`${v.header.company_code}-${v.header.branch_code}-${v.header.doc_code}-${v.header.doc_no}-${vIdx}`}
                  className={cn(
                    "mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4",
                    vIdx > 0 && "print-page-break"
                  )}
                  style={vIdx > 0 ? { pageBreakBefore: "always" } : undefined}
                >
                  <VoucherFormBody detail={v} formType={formToRender} nowStr={nowStr} />
                </div>
              )
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
]

function formatThaiMonthYear(dmy: string): { day: string; monthYear: string } {
  const pts = (dmy || "").split("/")
  if (pts.length !== 3) return { day: "-", monthYear: "-" }
  const dd = pts[0]
  const mm = parseInt(pts[1], 10)
  const yy = parseInt(pts[2], 10)
  const mName = THAI_MONTHS_FULL[mm - 1] || pts[1]
  const adYear = yy < 100 ? 2000 + yy : yy
  return { day: dd, monthYear: `${mName} พ.ศ. ${adYear + 543}` }
}

function VoucherFormBody({
  detail,
  formType,
  nowStr,
}: {
  detail: Icr110VoucherDetail
  formType: PrintFormType
  nowStr: string
}) {
  const h = detail.header
  const items = detail.items || []
  const firstItem = items[0]
  const docNo6 = formatDocNo(h.doc_no)
  const dateParts = formatThaiMonthYear(h.doc_date_formatted)
  const dayStr = h.doc_day || dateParts.day
  const monthYearStr = h.doc_thai_month_year || dateParts.monthYear

  if (formType === "ICM111P") {
    const activeWh = firstItem ? firstItem.from_whs_name || firstItem.from_whs || firstItem.to_whs_name || firstItem.to_whs : "-"
    const totalAmt = items.reduce((s, it) => s + (Number(it.total_amount) || 0), 0)
    return (
      <>
        <div className="text-center space-y-1 border-b border-black pb-3">
          <div className="text-base font-bold">{h.company_name}</div>
          <div className="text-sm font-bold">{h.doc_code_name}</div>
          <div className="text-[11px] text-slate-700">สาขา: {h.branch_code} — {h.branch_name}</div>
        </div>
        <div className="grid grid-cols-12 gap-2 text-xs">
          <div className="col-span-8 space-y-1">
            <div><span className="font-bold">ประเภท/เคลื่อนไหว:</span> {firstItem ? `${firstItem.movement_code} ${firstItem.movement_name || ""}` : "-"}</div>
            <div><span className="font-bold">คำอธิบาย:</span> {h.description || "-"}</div>
            <div><span className="font-bold">คลังสินค้า:</span> {activeWh}</div>
          </div>
          <div className="col-span-4 space-y-1 text-right">
            <div><span className="font-bold">เลขที่เอกสาร:</span> <span className="font-mono font-bold text-sm">{docNo6}</span></div>
            <div><span className="font-bold">วันที่เอกสาร:</span> <span className="font-mono">{h.doc_date_formatted}</span></div>
            <div><span className="font-bold">งวดบัญชี:</span> <span className="font-mono">{h.period}</span></div>
          </div>
        </div>
        {firstItem && (firstItem.serial_no || firstItem.color_code) && (
          <div className="border border-slate-400 px-3 py-1.5 flex flex-wrap gap-6 bg-slate-50">
            <div><span className="font-bold">เลขตัวถัง:</span> <span className="font-mono">{firstItem.serial_no || "-"}</span></div>
            <div><span className="font-bold">เลขเครื่อง:</span> <span className="font-mono">{firstItem.engine_no || "-"}</span></div>
            <div><span className="font-bold">สี:</span> {firstItem.color_code ? `${firstItem.color_code} ${firstItem.color_name}` : "-"}</div>
          </div>
        )}
        <table className="w-full border-collapse border border-black text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black px-2 py-1.5 text-left w-32">รหัสสินค้า</th>
              <th className="border border-black px-2 py-1.5 text-left">รายละเอียดสินค้า</th>
              <th className="border border-black px-2 py-1.5 text-right w-28">ปริมาณ หน่วย 1</th>
              <th className="border border-black px-2 py-1.5 text-right w-24">ปริมาณ หน่วย 2</th>
              <th className="border border-black px-2 py-1.5 text-right w-28">จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>
            {items.map((ln, idx) => (
              <tr key={`${ln.seq_no}-${idx}`}>
                <td className="border border-black px-2 py-1.5 font-mono">{ln.item_code}</td>
                <td className="border border-black px-2 py-1.5">
                  <div>{ln.item_name || ln.item_code}</div>
                  {ln.serial_no && (
                    <div className="text-[10px] text-slate-600 font-mono">
                      เลขตัวถัง: {ln.serial_no} {ln.engine_no ? `| เครื่อง: ${ln.engine_no}` : ""}
                    </div>
                  )}
                </td>
                <td className="border border-black px-2 py-1.5 text-right font-mono">
                  {ln.qty.toLocaleString("th-TH")} {ln.unit}
                </td>
                <td className="border border-black px-2 py-1.5 text-right font-mono">
                  {ln.qty2 > 0 ? `${ln.qty2.toLocaleString("th-TH")} ${ln.unit2 || ""}` : "-"}
                </td>
                <td className="border border-black px-2 py-1.5 text-right font-mono">{formatCurrency(ln.total_amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="summary-container font-bold bg-slate-50">
              <td colSpan={4} className="border border-black px-2 py-1.5 text-right">
                รวมเป็นเงินทั้งสิ้น ({thaiBahtText(totalAmt)})
              </td>
              <td className="border border-black px-2 py-1.5 text-right font-mono">{formatCurrency(totalAmt)}</td>
            </tr>
          </tfoot>
        </table>
        {(h.remarks_1 || h.remarks_2) && (
          <div className="text-[11px]"><span className="font-bold">หมายเหตุ:</span> {[h.remarks_1, h.remarks_2].filter(Boolean).join(" / ")}</div>
        )}
        <div className="signature-container grid grid-cols-4 gap-4 pt-8 text-center text-[11px]">
          {["ผู้รับ / จัดทำ", "ผู้จ่ายของ", "ผู้ตรวจสอบ", "ผู้อนุมัติ"].map((role) => (
            <div key={role} className="space-y-6">
              <div className="border-b border-black mx-2" />
              <div>{role}</div>
            </div>
          ))}
        </div>
      </>
    )
  }

  const isRustproof = formType === "ICM115P"
  const isReceiveCar = formType === "ICM113P" || isRustproof
  const formHeading = isRustproof
    ? "ใบอนุมัติพ่นกันสนิมรถใหม่"
    : isReceiveCar
    ? "ใบรับโอนรถยนต์"
    : "ใบโอนย้ายสินค้า"

  return (
    <>
      <div className="space-y-1 border-b border-black pb-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold">{h.is_printed ? "** พิมพ์ซ้ำ **" : ""}</span>
          <span className="font-mono">พิมพ์เมื่อ: {nowStr}</span>
        </div>
        <div className="grid grid-cols-12 items-start">
          <div className="col-span-3 text-[11px] text-slate-700">สาขา: {h.branch_code} — {h.branch_name}</div>
          <div className="col-span-6 text-center space-y-0.5">
            <div className="text-base font-bold">{h.company_name}</div>
            <div className="text-sm font-bold">{formHeading}</div>
            {isReceiveCar && (
              <div>สาขา <span className="font-semibold">{h.to_whs_display || h.to_whs_name || h.branch_name}</span></div>
            )}
            <div>วันที่ <span className="font-mono font-semibold">{dayStr}</span> {monthYearStr}</div>
          </div>
          <div className="col-span-3 text-right">
            <div>เลขที่ <span className="font-mono font-bold text-sm">{docNo6}</span></div>
          </div>
        </div>
        {!isRustproof && (
          <div className="grid grid-cols-12 gap-2 pt-2 text-xs">
            <div className="col-span-5">
              <span className="font-bold">{isReceiveCar ? "ต้นทาง:" : "จากคลัง:"}</span>{" "}
              {h.from_whs_display || h.from_whs_name || "-"}
              {!isReceiveCar && (
                <> · <span className="font-bold">ไปคลัง:</span> {h.to_whs_display || h.to_whs_name || "-"}</>
              )}
            </div>
            <div className="col-span-3">
              <span className="font-bold">ค่าขนส่ง:</span>{" "}
              <span className="font-mono">{formatCurrency(h.transfer_amount || 0)}</span> บาท
            </div>
            <div className="col-span-4 text-right">
              <span className="font-bold">อ้างอิง:</span> <span className="font-mono">{h.ref_doc_no || "-"}</span>{" "}
              <span className="font-bold ml-1">วันที่:</span> <span className="font-mono">{h.ref_doc_date_formatted || "-"}</span>
            </div>
          </div>
        )}
      </div>

      <table className="w-full border-collapse border border-black text-xs">
        <thead>
          <tr className="border-b border-black bg-slate-100">
            <th className="border-r border-black px-2 py-1.5 text-left">รหัสสินค้า</th>
            <th className="border-r border-black px-2 py-1.5 text-left">รุ่นรถ / ชื่อสินค้า</th>
            <th className="border-r border-black px-2 py-1.5 text-left">เลขเครื่องยนต์</th>
            <th className="border-r border-black px-2 py-1.5 text-left">เลขตัวถัง / คัสซี</th>
            <th className="border-r border-black px-2 py-1.5 text-center w-14">สี</th>
            <th className="border-r border-black px-2 py-1.5 text-right w-14">จำนวน</th>
            <th className="px-2 py-1.5 text-center w-14">หน่วย</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, idx) => (
            <tr key={`${it.seq_no}-${idx}`} className="border-b border-slate-300">
              <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.item_code}</td>
              <td className="border-r border-black px-2 py-1.5">{it.item_name || it.item_code}</td>
              <td className="border-r border-black px-2 py-1.5 font-mono">{it.engine_no || "-"}</td>
              <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{it.serial_no || "-"}</td>
              <td className="border-r border-black px-2 py-1.5 text-center font-mono">{it.color_code || "-"}</td>
              <td className="border-r border-black px-2 py-1.5 text-right font-mono">{it.qty.toLocaleString("th-TH")}</td>
              <td className="px-2 py-1.5 text-center">{it.unit || "คัน"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {isRustproof ? (
        <div className="space-y-3 pt-2">
          <div><span className="font-bold">สถานที่พ่นกันสนิม :</span> ศูนย์ป้องกันสนิมรถยนต์คาร์การ์ด</div>
          <div className="leading-relaxed">
            <span className="font-bold">หมายเหตุ :</span>{" "}
            ผู้เบิกรถกรุณาตรวจสอบสภาพรถยนต์และอุปกรณ์ให้เรียบร้อยก่อนนำรถออกและส่งมอบรถคืนบริษัท
            หากทางบริษัทตรวจพบความบกพร่องหรือความเสียหายเกี่ยวกับตัวรถ ทางผู้ขอเบิกต้องรับผิดชอบในความเสียหายนั้น
          </div>
          <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
            {["ผู้ขอเบิกรถใหม่", "สต๊อกรถ", "ผู้อนุมัติปล่อยรถ"].map((role) => (
              <div key={role}>
                <div className="border-b border-black h-7 mb-1" />
                <div className="font-semibold">{role}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3 pt-2">
          <div className="space-y-1">
            {(h.remarks_1 || h.remarks_2) && (
              <div><span className="font-bold">อุปกรณ์ติดรถยนต์ / หมายเหตุ :</span> {[h.remarks_1, h.remarks_2].filter(Boolean).join(" / ")}</div>
            )}
            <div>ได้รับ{isReceiveCar ? "รถยนต์" : "สินค้า"}ตามรายการข้างต้นไว้ในสภาพเรียบร้อย ครบถ้วนถูกต้องทุกประการ</div>
            <div><span className="font-bold">หมายเหตุ :</span> {h.description || "-"}</div>
          </div>
          <div className="signature-container grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
            {(isReceiveCar ? ["ผู้จัดทำ", "ผู้รับรถ", "ผู้อนุมัติ"] : ["ผู้จัดทำ", "ผู้ส่งของ", "ผู้รับสินค้า"]).map((role) => (
              <div key={role}>
                <div className="border-b border-black h-7 mb-1" />
                <div className="font-semibold">{role}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
