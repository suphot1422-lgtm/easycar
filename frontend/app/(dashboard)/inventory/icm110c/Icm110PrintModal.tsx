"use client"

import React, { useMemo } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo, thaiBahtText } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { Icm110HeaderInfo, Icm110LineItem, LookupOption } from "./types"

interface Icm110PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  header: Icm110HeaderInfo | null
  items: Icm110LineItem[]
  warehouses: LookupOption[]
  onMarkedPrinted: () => void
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
  const beYear = adYear + 543
  return { day: dd, monthYear: `${mName} พ.ศ. ${beYear}` }
}

export function Icm110PrintModal(p: Icm110PrintModalProps) {
  const h = p.header
  const isTransfer = h?.doc_code === "221" || h?.doc_code === "222"

  const activeItems = useMemo(
    () => p.items.filter((it) => it.item_code.trim() && it.status !== "I"),
    [p.items]
  )

  const totalAmount = useMemo(
    () => activeItems.reduce((sum, it) => sum + (Number(it.total_amount) || 0), 0),
    [activeItems]
  )

  const whName = (code: string) => {
    if (!code) return "-"
    const f = p.warehouses.find((w) => w.code === code)
    return f ? `${f.code} ${f.name}` : code
  }

  const firstItem = activeItems[0]
  const activeWhCode = firstItem ? (firstItem.from_whs || firstItem.to_whs) : ""
  const fromWhCode = firstItem?.from_whs || ""
  const toWhCode = firstItem?.to_whs || ""
  const dateParts = formatThaiMonthYear(h?.doc_date_formatted || "")
  const docNo6 = h ? formatDocNo(h.doc_no) : ""
  const printTitle = h ? `${isTransfer ? "ใบโอนย้ายสินค้า" : h.doc_code_name} เลขที่ ${docNo6}` : "พิมพ์เอกสาร"

  const handlePrint = async () => {
    if (h && h.doc_no > 0) {
      try {
        const qs = new URLSearchParams({
          company_code: h.company_code || "99",
          branch_code: h.branch_code || "00",
        })
        await fetch(
          `/api/v1/inv/icm110/${encodeURIComponent(h.doc_code)}/${h.doc_no}/reprint?${qs.toString()}`,
          { method: "POST" }
        )
        p.onMarkedPrinted()
      } catch {
        // ดำเนินการพิมพ์ต่อได้
      }
    }
    printElement("printable-area", printTitle)
  }

  if (!h) return null

  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900">
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              <span>ตัวอย่างก่อนพิมพ์{isTransfer ? "ใบโอนย้ายสินค้า" : h.doc_code_name}</span>
              {h.is_printed && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำ
                </span>
              )}
              {h.status === "I" && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                  เอกสารยกเลิก
                </span>
              )}
            </DialogTitle>
            <div className="flex items-center gap-2 shrink-0">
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
                onClick={() => p.onOpenChange(false)}
                className="h-7 px-3 text-xs"
              >
                ปิด (F3)
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4">
          <div
            id="printable-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4"
          >
            {!isTransfer ? (
              /* ── แบบฟอร์มเอกสารรับ / เบิก / ผลิต / ปรับปรุงต้นทุน (211–214) ── */
              <>
                <div className="text-center space-y-1 border-b border-black pb-3">
                  <div className="text-base font-bold">{h.company_name}</div>
                  <div className="text-sm font-bold">{h.doc_code_name}</div>
                  <div className="text-[11px] text-slate-700">สาขา: {h.branch_code} — {h.branch_name}</div>
                </div>

                <div className="grid grid-cols-12 gap-2 text-xs">
                  <div className="col-span-8 space-y-1">
                    <div>
                      <span className="font-bold">ประเภท/เคลื่อนไหว:</span>{" "}
                      <span>{firstItem ? `${firstItem.movement_code} ${firstItem.movement_name || ""}` : "-"}</span>
                    </div>
                    <div>
                      <span className="font-bold">คำอธิบาย:</span> <span>{h.description || "-"}</span>
                    </div>
                    <div>
                      <span className="font-bold">คลังสินค้า:</span> <span>{whName(activeWhCode)}</span>
                    </div>
                  </div>
                  <div className="col-span-4 space-y-1 text-right">
                    <div>
                      <span className="font-bold">เลขที่เอกสาร:</span>{" "}
                      <span className="font-mono font-bold text-sm">{docNo6}</span>
                    </div>
                    <div>
                      <span className="font-bold">วันที่เอกสาร:</span>{" "}
                      <span className="font-mono">{h.doc_date_formatted}</span>
                    </div>
                    <div>
                      <span className="font-bold">งวดบัญชี:</span> <span className="font-mono">{h.period}</span>
                    </div>
                  </div>
                </div>

                {firstItem && (firstItem.serial_no || firstItem.color_code) && (
                  <div className="border border-slate-400 px-3 py-1.5 flex flex-wrap gap-6 bg-slate-50">
                    <div>
                      <span className="font-bold">เลขตัวถัง:</span>{" "}
                      <span className="font-mono">{firstItem.serial_no || "-"}</span>
                    </div>
                    <div>
                      <span className="font-bold">เลขเครื่อง:</span>{" "}
                      <span className="font-mono">{firstItem.engine_no || "-"}</span>
                    </div>
                    <div>
                      <span className="font-bold">สี:</span>{" "}
                      <span>{firstItem.color_code ? `${firstItem.color_code} ${firstItem.color_name}` : "-"}</span>
                    </div>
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
                    {activeItems.map((ln, idx) => (
                      <tr key={`${ln.id}-${idx}`}>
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
                          {ln.qty2 > 0 ? `${ln.qty2.toLocaleString("th-TH")} ${ln.unit2}` : "-"}
                        </td>
                        <td className="border border-black px-2 py-1.5 text-right font-mono">
                          {formatCurrency(ln.total_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="summary-container font-bold bg-slate-50">
                      <td colSpan={4} className="border border-black px-2 py-1.5 text-right">
                        รวมเป็นเงินทั้งสิ้น ({thaiBahtText(totalAmount)})
                      </td>
                      <td className="border border-black px-2 py-1.5 text-right font-mono">
                        {formatCurrency(totalAmount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {(h.remarks_1 || h.remarks_2) && (
                  <div className="text-[11px] space-y-0.5">
                    <span className="font-bold">หมายเหตุ:</span>{" "}
                    <span>{[h.remarks_1, h.remarks_2].filter(Boolean).join(" / ")}</span>
                  </div>
                )}

                <div className="signature-container grid grid-cols-4 gap-4 pt-8 text-center text-[11px]">
                  <div className="space-y-6">
                    <div className="border-b border-black mx-2" />
                    <div>ผู้รับ / จัดทำ</div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-black mx-2" />
                    <div>ผู้จ่ายของ</div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-black mx-2" />
                    <div>ผู้ตรวจสอบ</div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-black mx-2" />
                    <div>ผู้อนุมัติ</div>
                  </div>
                </div>
              </>
            ) : (
              /* ── แบบฟอร์มใบโอนย้ายสินค้า (221, 222) ── */
              <>
                <div className="flex items-start justify-between border-b border-black pb-3">
                  <div className="flex-1 text-center space-y-1 pl-24">
                    <div className="text-base font-bold">{h.company_name}</div>
                    <div className="text-sm font-bold">ใบโอนย้ายสินค้า</div>
                    <div className="text-xs font-semibold">สาขา: {h.branch_code} — {h.branch_name}</div>
                    <div className="text-xs">
                      วันที่ <span className="font-mono font-bold">{dateParts.day}</span>{" "}
                      <span>{dateParts.monthYear}</span>
                    </div>
                  </div>
                  <div className="text-right space-y-1 shrink-0">
                    <div>
                      <span className="font-bold">เลขที่:</span>{" "}
                      <span className="font-mono font-bold text-sm">{docNo6}</span>
                    </div>
                    <div className="text-[11px] text-slate-600">{h.doc_code_name}</div>
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2 text-xs">
                  <div className="col-span-6 space-y-1">
                    <div>
                      <span className="font-bold">จากคลัง:</span> <span>{whName(fromWhCode)}</span>
                    </div>
                    <div>
                      <span className="font-bold">ไปคลัง:</span> <span>{whName(toWhCode)}</span>
                    </div>
                  </div>
                  <div className="col-span-6 space-y-1 text-right">
                    <div>
                      <span className="font-bold">เลขที่เอกสารอ้างอิง:</span>{" "}
                      <span className="font-mono">{h.ref_doc_no || "-"}</span>{" "}
                      <span className="font-bold ml-2">วันที่:</span>{" "}
                      <span className="font-mono">{h.ref_doc_date_formatted || "-"}</span>
                    </div>
                    <div>
                      <span className="font-bold">ค่าขนส่ง:</span>{" "}
                      <span className="font-mono">{formatCurrency(h.transport_cost || 0)}</span> บาท
                    </div>
                  </div>
                </div>

                <table className="w-full border-collapse border border-black text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-black px-2 py-1.5 text-left w-28">รหัสสินค้า</th>
                      <th className="border border-black px-2 py-1.5 text-left">ชื่อสินค้า</th>
                      <th className="border border-black px-2 py-1.5 text-left w-32">เลขเครื่อง</th>
                      <th className="border border-black px-2 py-1.5 text-left w-36">เลขคัสซี</th>
                      <th className="border border-black px-2 py-1.5 text-center w-16">สี</th>
                      <th className="border border-black px-2 py-1.5 text-right w-16">จำนวน</th>
                      <th className="border border-black px-2 py-1.5 text-center w-16">หน่วย</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeItems.map((ln, idx) => (
                      <tr key={`${ln.id}-${idx}`}>
                        <td className="border border-black px-2 py-1.5 font-mono">{ln.item_code}</td>
                        <td className="border border-black px-2 py-1.5">{ln.item_name || ln.item_code}</td>
                        <td className="border border-black px-2 py-1.5 font-mono">
                          {h.doc_code === "222" && ln.engine_no_to
                            ? `${ln.engine_no || "-"} -> ${ln.engine_no_to}`
                            : ln.engine_no || "-"}
                        </td>
                        <td className="border border-black px-2 py-1.5 font-mono">
                          {h.doc_code === "222" && ln.serial_no_to
                            ? `${ln.serial_no} -> ${ln.serial_no_to}`
                            : ln.serial_no || "-"}
                        </td>
                        <td className="border border-black px-2 py-1.5 text-center font-mono">{ln.color_code || "-"}</td>
                        <td className="border border-black px-2 py-1.5 text-right font-mono">
                          {ln.qty.toLocaleString("th-TH")}
                        </td>
                        <td className="border border-black px-2 py-1.5 text-center">{ln.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="summary-container border border-black p-2.5 space-y-1 text-xs">
                  <div>
                    ข้าพเจ้าได้รับมอบสินค้าตามรายการข้างต้นไว้ครบถ้วนเรียบร้อยแล้ว
                  </div>
                  <div>
                    <span className="font-bold">หมายเหตุ:</span>{" "}
                    <span>{[h.description, h.remarks_1, h.remarks_2].filter(Boolean).join(" / ") || "-"}</span>
                  </div>
                </div>

                <div className="signature-container grid grid-cols-3 gap-6 pt-10 text-center text-[11px]">
                  <div className="space-y-6">
                    <div className="border-b border-black mx-4" />
                    <div>ผู้ส่งของ</div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-black mx-4" />
                    <div>ผู้ตรวจสอบ</div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-black mx-4" />
                    <div>ผู้รับมอบสินค้า</div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
