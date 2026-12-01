"use client"

import React from "react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Apm270PrintPayload } from "./Apm270VoucherForm"

const COMPANY_TAX_ID = "0215532000181"
const COMPANY_NAME = "บริษัท ระยองอีซูซุเซลส์ จำกัด"
const COMPANY_ADDR = "สำนักงานใหญ่ จ.ระยอง"

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
]

function TaxIdBoxes({ taxId }: { taxId: string }) {
  const digits = (taxId || "").replace(/\D/g, "").padEnd(13, " ").slice(0, 13).split("")
  const groups = [[0], [1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11], [12]]
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold">
      {groups.map((g, gi) => (
        <React.Fragment key={gi}>
          {gi > 0 && <span className="px-0.5 text-slate-500">-</span>}
          {g.map((idx) => (
            <span key={idx} className="inline-flex items-center justify-center w-4 h-5 border border-black bg-white">
              {digits[idx]?.trim() || ""}
            </span>
          ))}
        </React.Fragment>
      ))}
    </span>
  )
}

function parseDmyMonthYear(dmy: string): { month: number; yearBE: number; year2: string } {
  const parts = (dmy || "").split("/")
  const m = parseInt(parts[1] || "1", 10) || 1
  const y2 = parseInt(parts[2] || "26", 10) || 26
  const yCE = y2 < 100 ? 2000 + y2 : y2
  return { month: m, yearBE: yCE + 543, year2: String(y2).padStart(2, "0") }
}

export function Apm270WhtForm({
  data,
  whtSubMode,
}: {
  data: Apm270PrintPayload
  whtSubMode: "cert50" | "pnd"
}) {
  const mdl = (data.tax_model || "B").toUpperCase()
  const pndLabel = mdl === "A" ? "ภ.ง.ด.3" : mdl === "C" ? "ภ.ง.ด.1" : mdl === "D" ? "ภ.ง.ด.2" : "ภ.ง.ด.53"
  const { month, yearBE, year2 } = parseDmyMonthYear(data.payment_date)
  const docNo6 = String(data.payment_no || 0).padStart(6, "0")
  const baseAmt = data.wht_base_amount > 0 ? data.wht_base_amount : data.gross_amount
  const whtAmt = data.wht_amount || 0

  if (whtSubMode === "pnd") {
    const isPnd3 = mdl === "A"
    const formTitle = isPnd3 ? "ภ.ง.ด.3" : "ภ.ง.ด.53"
    const legalRef = isPnd3
      ? "ตามมาตรา 59 แห่งประมวลรัษฎากร (กรณีการจ่ายเงินได้พึงประเมินตามมาตรา 40 (5) (6) (7) (8))"
      : "ตามมาตรา 3 เตรส และมาตรา 69 ทวิ และการเสียภาษีตามมาตรา 65 จัตวา แห่งประมวลรัษฎากร"

    return (
      <div id="apm270-print-wht" className="bg-white text-black p-7 mx-auto max-w-[780px] shadow-md border border-slate-300 text-xs space-y-3.5">
        <div className="flex justify-between items-center border-2 border-black p-2.5 bg-slate-50">
          <div className="space-y-0.5">
            <div className="text-sm font-bold">แบบยื่นรายการภาษีเงินได้หัก ณ ที่จ่าย</div>
            <div className="text-[10px] text-slate-700">{legalRef}</div>
          </div>
          <div className="border-2 border-black px-4 py-1.5 bg-white text-xl font-extrabold tracking-wide">
            {formTitle}
          </div>
        </div>

        <div className="grid grid-cols-12 gap-3 border border-black p-2.5 text-[11px]">
          <div className="col-span-7 space-y-1.5 border-r border-slate-300 pr-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">เลขประจำตัวผู้เสียภาษีอากร:</span>
              <TaxIdBoxes taxId={COMPANY_TAX_ID} />
            </div>
            <div><span className="font-bold">ชื่อผู้มีหน้าที่หักภาษี ณ ที่จ่าย: </span>{COMPANY_NAME} (สาขา 00000)</div>
            <div><span className="font-bold">ที่อยู่: </span>{COMPANY_ADDR}</div>
            <div className="flex items-center gap-4 pt-1">
              <span>☑ (1) ยื่นปกติ</span>
              <span>☐ (2) ยื่นเพิ่มเติมครั้งที่ ____</span>
            </div>
            <div className="flex items-center gap-3 pt-0.5">
              <span className="font-bold">นำส่งภาษีตาม:</span>
              <span>☑ (1) มาตรา 3 เตรส</span>
              <span>☐ (2) {isPnd3 ? "มาตรา 48 ทวิ" : "มาตรา 65 จัตวา"}</span>
            </div>
          </div>
          <div className="col-span-5 space-y-1">
            <div className="font-bold">เดือนที่จ่ายเงินได้พึงประเมิน พ.ศ. {yearBE}</div>
            <div className="grid grid-cols-3 gap-x-1 gap-y-0.5 text-[10px]">
              {THAI_MONTHS.map((mName, idx) => (
                <div key={mName} className={idx + 1 === month ? "font-bold text-black" : "text-slate-600"}>
                  {idx + 1 === month ? "☑" : "☐"} ({idx + 1}) {mName}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="border border-black p-2.5 text-[11px] flex justify-between items-center bg-slate-50/50">
          <div>☑ ใบแนบ {formTitle} ที่แนบมาพร้อมนี้ (ผู้ถูกหัก: <strong>{data.payee_name}</strong> | เลขผู้เสียภาษี: <span className="font-mono">{data.tax_id || "-"}</span>)</div>
          <div className="font-mono shrink-0">จำนวน <strong>1</strong> ราย / <strong>1</strong> แผ่น</div>
        </div>

        <table className="w-full border-collapse border border-black text-xs">
          <thead>
            <tr className="bg-slate-100 border-b border-black">
              <th className="border-r border-black px-3 py-1.5 text-left font-bold">สรุปรายการภาษีที่นำส่ง</th>
              <th className="px-3 py-1.5 w-40 text-right font-bold">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-300">
              <td className="border-r border-black px-3 py-1.5">1. รวมยอดเงินได้ทั้งสิ้น ({data.wht_type_name})</td>
              <td className="px-3 py-1.5 text-right font-mono font-semibold">{formatCurrency(baseAmt)}</td>
            </tr>
            <tr className="border-b border-slate-300">
              <td className="border-r border-black px-3 py-1.5">2. รวมยอดภาษีที่นำส่งทั้งสิ้น</td>
              <td className="px-3 py-1.5 text-right font-mono font-semibold">{formatCurrency(whtAmt)}</td>
            </tr>
            <tr className="border-b border-slate-300">
              <td className="border-r border-black px-3 py-1.5">3. เงินเพิ่ม (ถ้ามี)</td>
              <td className="px-3 py-1.5 text-right font-mono">0.00</td>
            </tr>
            <tr className="bg-slate-100 font-bold">
              <td className="border-r border-black px-3 py-2">4. รวมยอดภาษีที่นำส่งทั้งสิ้น และเงินเพิ่ม (2. + 3.)</td>
              <td className="px-3 py-2 text-right font-mono text-sm">{formatCurrency(whtAmt)}</td>
            </tr>
          </tbody>
        </table>

        <div className="pt-4 flex justify-between items-end text-[11px]">
          <div className="space-y-1 text-slate-700">
            <div>ข้าพเจ้าขอรับรองว่า รายการที่แจ้งไว้ข้างต้นนี้ เป็นรายการที่ถูกต้องและครบถ้วนทุกประการ</div>
            <div>รวมเงินภาษี (ตัวอักษร): <strong>({thaiBahtText(whtAmt)})</strong></div>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-center space-y-1">
              <div className="border-b border-dotted border-black w-48 h-6" />
              <div>ลงชื่อผู้จ่ายเงิน</div>
              <div>ยื่นวันที่ {data.payment_date}</div>
            </div>
            <div className="w-16 h-16 rounded-full border border-dashed border-slate-500 flex items-center justify-center text-[9px] text-center text-slate-500 leading-tight">
              ประทับตรา<br />นิติบุคคล<br />(ถ้ามี)
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Default: หนังสือรับรองการหักภาษี ณ ที่จ่าย 50 ทวิ (matching AS/400 APR272PT Image 2)
  return (
    <div id="apm270-print-wht" className="bg-white text-black p-7 mx-auto max-w-[780px] shadow-md border border-slate-300 text-xs space-y-3.5">
      <div className="flex justify-between items-start border-b-2 border-black pb-2">
        <div>
          <div className="text-base font-bold">หนังสือรับรองการหักภาษี ณ ที่จ่าย</div>
          <div className="text-[11px]">ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร (APR272)</div>
        </div>
        <div className="text-right text-[11px] space-y-0.5">
          <div className="font-bold">({pndLabel}) เลขที่: <span className="font-mono">{year2}-{docNo6}</span></div>
          <div>เล่มที่: <span className="font-mono">{year2}</span> | อ้างอิงใบจ่าย: <span className="font-mono">{data.doc_no}</span></div>
        </div>
      </div>

      {/* ผู้มีหน้าที่หักภาษี */}
      <div className="border border-black p-2.5 space-y-1 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-bold underline">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</span>
          <div className="flex items-center gap-1.5">
            <span>เลขประจำตัวผู้เสียภาษีอากร:</span>
            <TaxIdBoxes taxId={COMPANY_TAX_ID} />
          </div>
        </div>
        <div><span className="font-bold">ชื่อ: </span>{COMPANY_NAME}</div>
        <div><span className="font-bold">ที่อยู่: </span>{COMPANY_ADDR}</div>
      </div>

      {/* ผู้ถูกหักภาษี */}
      <div className="border border-black p-2.5 space-y-1 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-bold underline">ผู้ถูกหักภาษี ณ ที่จ่าย</span>
          <div className="flex items-center gap-1.5">
            <span>เลขประจำตัวผู้เสียภาษีอากร:</span>
            <TaxIdBoxes taxId={data.tax_id} />
          </div>
        </div>
        <div><span className="font-bold">ชื่อ: </span><strong>{data.payee_name}</strong> ({data.vendor_code})</div>
        <div><span className="font-bold">ที่อยู่: </span>{data.address || "-"}</div>
        <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-200 mt-1">
          <span className="font-bold">แบบยื่นรายการ:</span>
          <span className={mdl === "C" ? "font-bold" : "text-slate-500"}>{mdl === "C" ? "☑" : "☐"} (1) ภ.ง.ด.1ก</span>
          <span className={mdl === "D" ? "font-bold" : "text-slate-500"}>{mdl === "D" ? "☑" : "☐"} (2) ภ.ง.ด.2</span>
          <span className={mdl === "A" ? "font-bold" : "text-slate-500"}>{mdl === "A" ? "☑" : "☐"} (4) ภ.ง.ด.3</span>
          <span className={mdl === "B" ? "font-bold" : "text-slate-500"}>{mdl === "B" ? "☑" : "☐"} (7) ภ.ง.ด.53</span>
        </div>
      </div>

      {/* ตารางรายการเงินได้ */}
      <table className="w-full border-collapse border border-black text-xs">
        <thead>
          <tr className="bg-slate-100 border-b border-black text-[11px]">
            <th className="border-r border-black px-2 py-1.5 text-left font-bold">ประเภทเงินได้พึงประเมินที่จ่าย</th>
            <th className="border-r border-black px-2 py-1.5 w-28 text-center font-bold">วัน เดือน ปี ที่จ่าย</th>
            <th className="border-r border-black px-2 py-1.5 w-32 text-right font-bold">จำนวนเงินที่จ่าย</th>
            <th className="px-2 py-1.5 w-32 text-right font-bold">ภาษีที่หักและนำส่งไว้</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-black">
            <td className="border-r border-black px-2 py-2.5">
              {data.wht_type_name}{data.wht_rate > 0 ? ` (อัตรา ${data.wht_rate}%)` : ""}
            </td>
            <td className="border-r border-black px-2 py-2.5 text-center font-mono">{data.payment_date}</td>
            <td className="border-r border-black px-2 py-2.5 text-right font-mono">{formatCurrency(baseAmt)}</td>
            <td className="px-2 py-2.5 text-right font-mono font-bold">{formatCurrency(whtAmt)}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr className="border-b border-black bg-slate-50 font-bold">
            <td colSpan={2} className="border-r border-black px-2 py-1.5 text-right">รวมเงินที่จ่ายและภาษีที่หักนำส่ง</td>
            <td className="border-r border-black px-2 py-1.5 text-right font-mono">{formatCurrency(baseAmt)}</td>
            <td className="px-2 py-1.5 text-right font-mono">{formatCurrency(whtAmt)}</td>
          </tr>
          <tr className="bg-slate-100 font-bold">
            <td colSpan={4} className="px-2 py-1.5">
              รวมเงินภาษีที่หักนำส่ง (ตัวอักษร): ({thaiBahtText(whtAmt)})
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="flex items-center justify-between border border-black p-2.5 text-[11px]">
        <div className="flex items-center gap-4">
          <span className="font-bold">ผู้จ่ายเงิน:</span>
          <span className="font-bold">☑ (1) หัก ณ ที่จ่าย</span>
          <span className="text-slate-500">☐ (2) ออกให้ตลอดไป</span>
          <span className="text-slate-500">☐ (3) ออกให้ครั้งเดียว</span>
        </div>
      </div>

      <div className="flex justify-end items-center gap-6 pt-4 text-[11px]">
        <div className="text-center space-y-1">
          <div className="border-b border-dotted border-black w-56 h-6" />
          <div>ลงชื่อผู้จ่ายเงิน / ผู้มีอำนาจลงนาม</div>
          <div>วันที่ {data.payment_date}</div>
        </div>
        <div className="w-16 h-16 rounded-full border border-dashed border-slate-500 flex items-center justify-center text-[9px] text-center text-slate-500 leading-tight">
          ประทับตรา<br />นิติบุคคล<br />(ถ้ามี)
        </div>
      </div>
    </div>
  )
}
