"use client"

import React, { useMemo, useState } from "react"
import { FileText, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { StandardGlLine, StandardGlPrintView } from "@/components/StandardGlPrintView"
import { Icm220LineItem } from "./types"

const THAI_MONTHS = [
  "",
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
]

function formatThaiFullDate(dmy: string): string {
  const parts = (dmy || "").split("/")
  if (parts.length !== 3) return dmy || "-"
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  const yy = parseInt(parts[2], 10)
  if (!dd || !mm || isNaN(yy)) return dmy || "-"
  const fullYear = yy < 100 ? 2000 + yy : yy
  return `${dd} ${THAI_MONTHS[mm] || ""} ค.ศ. ${fullYear}`
}

interface Icm220PrintModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode: string
  companyName: string
  branchCode: string
  branchName: string
  docCode: string
  docNo: number | string
  docDate: string
  fromWhs: string
  fromWhsName: string
  toWhs: string
  toWhsName: string
  destWhs: string
  destWhsName: string
  transferAmount: number
  refDoc: string
  refDate: string
  remarks1: string
  remarks2: string
  description: string
  items: Icm220LineItem[]
  glEntries?: StandardGlLine[]
  isPrinted: boolean
  onMarkedPrinted: () => void
}

export function Icm220PrintModal(p: Icm220PrintModalProps) {
  const [printTab, setPrintTab] = useState<"doc" | "gl">("doc")
  const printedDocNo = formatDocNo(p.docNo)
  const activeRows = useMemo(
    () => p.items.filter((x) => x.frame_no.trim().length > 0),
    [p.items]
  )
  const totalTransfer = useMemo(() => {
    const rowSum = activeRows.reduce((s, r) => s + (Number(r.transfer_amount) || 0), 0)
    return rowSum > 0 ? rowSum : Number(p.transferAmount) || 0
  }, [activeRows, p.transferAmount])

  const nowStr = useMemo(() => {
    const d = new Date()
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yy = String(d.getFullYear()).slice(-2)
    const hh = String(d.getHours()).padStart(2, "0")
    const mi = String(d.getMinutes()).padStart(2, "0")
    const ss = String(d.getSeconds()).padStart(2, "0")
    return `${dd}/${mm}/${yy} ${hh}:${mi}:${ss}`
  }, [p.open])

  const handlePrint = async () => {
    if (printTab === "gl") {
      printElement("icm220-print-gl", `รายการลงบัญชี เลขที่ ${printedDocNo}`)
      return
    }
    const numDoc = Number(p.docNo)
    if (numDoc > 0) {
      try {
        const qs = new URLSearchParams({
          company: p.companyCode || "99",
          branch: p.branchCode || "00",
        })
        await fetch(
          `/api/v1/inv/icm220/${encodeURIComponent(p.docCode || "221")}/${numDoc}/reprint?${qs.toString()}`,
          { method: "POST" }
        )
        p.onMarkedPrinted()
      } catch {
        // ดำเนินการพิมพ์ต่อได้ตามปกติ
      }
    }
    printElement("printable-area", `ใบโอนรถออกจากอู่ต่อเติม เลขที่ ${printedDocNo}`)
  }

  const destDisplay = p.destWhs
    ? `${p.destWhs} ${p.destWhsName || ""}`.trim()
    : `${p.toWhs} ${p.toWhsName || ""}`.trim()

  const fromDisplay = `${p.fromWhs} ${p.fromWhsName || ""}`.trim()

  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent
        showClose={false}
        className="sm:max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 dark:bg-slate-900"
      >
        <DialogHeader className="px-4 py-2.5 border-b bg-white dark:bg-slate-950 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Printer className="w-4 h-4 text-blue-600" />
              ตัวอย่างก่อนพิมพ์ใบโอนรถออกจากอู่ต่อเติม
              {p.isPrinted && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                  พิมพ์ซ้ำสำเนา
                </span>
              )}
            </DialogTitle>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant={printTab === "doc" ? "default" : "outline"}
                onClick={() => setPrintTab("doc")}
                className="h-7 px-2.5 text-xs gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                ใบโอนรถออกอู่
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
              <Button
                type="button"
                size="sm"
                onClick={handlePrint}
                className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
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
          {printTab === "gl" ? (
            <StandardGlPrintView
              id="icm220-print-gl"
              companyName={p.companyName || "บ.ระยองอีซูซุเซลส์ จก."}
              branchName={p.branchName || "สำนักงานใหญ่"}
              voucherTitle="ใบสำคัญโอนรถออกจากอู่ต่อเติม และรายการลงบัญชีแยกประเภท"
              docNo={printedDocNo}
              docDate={p.docDate}
              metaLines={[
                { label: "คลังต้นทาง → ปลายทาง", value: `${fromDisplay} → ${destDisplay}` },
                { label: "เอกสารอ้างอิง", value: p.refDoc },
                { label: "คำอธิบาย", value: p.description || p.remarks1 },
              ]}
              lines={p.glEntries || []}
            />
          ) : (
          <div
            id="printable-area"
            className="mx-auto max-w-[790px] bg-white text-black p-6 shadow-sm border border-slate-300 text-xs space-y-4"
          >
            {/* ส่วนหัวแบบฟอร์มตามโครงสร้างเอกสารต้นฉบับ */}
            <div className="border-b border-black pb-3 space-y-1.5">
              <div className="flex items-start justify-between">
                <div className="text-[11px] text-slate-700">
                  สาขา: {p.branchCode} — {p.branchName || "-"}
                </div>
                <div className="text-[11px] font-mono text-slate-700">พิมพ์เมื่อ: {nowStr}</div>
              </div>
              <div className="text-center space-y-0.5">
                <div className="text-base font-bold">{p.companyName || "บริษัท ระยองอีซูซุเซลส์ จำกัด"}</div>
                <div className="text-sm font-bold">ใบโอนรถออกจากอู่ต่อเติม</div>
                <div className="text-xs font-semibold">สาขาปลายทาง: {destDisplay || "-"}</div>
                <div className="text-xs">วันที่ {formatThaiFullDate(p.docDate)}</div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                <div>
                  <span className="font-bold">โอนจากคลัง:</span> {fromDisplay || "-"}
                  <span className="ml-3 font-bold">ผ่านคลังอู่ต่อเติม:</span> {p.toWhs} {p.toWhsName || ""}
                </div>
                <div className="font-mono font-bold">เลขที่: {printedDocNo}</div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold">ค่าขนย้าย / ค่าต่อเติม:</span>{" "}
                  <span className="font-mono font-semibold">{formatCurrency(totalTransfer)}</span> บาท
                </div>
                <div>
                  <span className="font-bold">เลขที่เอกสารอ้างอิง:</span>{" "}
                  <span className="font-mono">{p.refDoc || "-"}</span>
                  <span className="ml-3 font-bold">วันที่:</span>{" "}
                  <span className="font-mono">{p.refDate || "-"}</span>
                </div>
              </div>
            </div>

            {/* ตารางรายการ 7 คอลัมน์ */}
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b border-black bg-slate-100">
                  <th className="border-r border-black px-2 py-1.5 text-left w-32">รหัสสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left">รุ่นรถ / ชื่อสินค้า</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-36">เลขเครื่องยนต์</th>
                  <th className="border-r border-black px-2 py-1.5 text-left w-40">เลขตัวถัง / คัสซี</th>
                  <th className="border-r border-black px-2 py-1.5 text-center w-16">สี</th>
                  <th className="border-r border-black px-2 py-1.5 text-right w-14">จำนวน</th>
                  <th className="px-2 py-1.5 text-center w-16">หน่วยนับ</th>
                </tr>
              </thead>
              <tbody>
                {activeRows.map((r, i) => (
                  <tr key={`${r.frame_no}-${r.item_code}-${i}`} className="border-b border-slate-300">
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{r.item_code}</td>
                    <td className="border-r border-black px-2 py-1.5">{r.item_name || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono">{r.engine_no || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 font-mono font-semibold">{r.frame_no}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center font-mono">{r.color_code || "-"}</td>
                    <td className="border-r border-black px-2 py-1.5 text-right font-mono">{r.qty || 1}</td>
                    <td className="px-2 py-1.5 text-center">{r.unit_name || "คัน"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* ส่วนท้ายแบบฟอร์มและช่องลงลายมือชื่อ 3 ช่อง */}
            <div className="space-y-2 pt-2">
              <div className="border border-black p-2.5 space-y-1 text-xs">
                <div>
                  <span className="font-bold">หมายเหตุ:</span> {p.remarks1 || "-"}
                </div>
                {p.remarks2 && <div className="pl-12">{p.remarks2}</div>}
                <div>
                  <span className="font-bold">รายละเอียดเพิ่มเติม:</span> {p.description || "-"}{" "}
                  <span className="ml-4 font-bold">ค่าใช้จ่ายต่อเติม:</span>{" "}
                  <span className="font-mono font-semibold">{formatCurrency(totalTransfer)}</span> บาท
                </div>
              </div>

              <div className="text-center font-semibold py-1">
                ได้รับรถตามรายการข้างต้นไว้ในสภาพเรียบร้อย ครบถ้วนถูกต้องตามเอกสารทุกประการ
              </div>

              <div className="signature-container grid grid-cols-3 gap-6 pt-6 text-center text-[11px]">
                <div>
                  <div className="border-b border-dotted border-black h-7 mb-1" />
                  <div>ผู้จัดทำ</div>
                  <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-black h-7 mb-1" />
                  <div>ผู้รับรถ / ผู้ตรวจสภาพ</div>
                  <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                </div>
                <div>
                  <div className="border-b border-dotted border-black h-7 mb-1" />
                  <div>ผู้อนุมัติ</div>
                  <div className="pt-1 text-slate-600">( &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; )</div>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
