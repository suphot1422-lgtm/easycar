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
    const legalRef1 = isPnd3 ? "ตามมาตรา 59 แห่งประมวลรัษฎากร" : "ตามมาตรา 3 เตรส และมาตรา 69 ทวิ"
    const legalRef2 = isPnd3
      ? "สำหรับการหักภาษี ณ ที่จ่ายตามมาตรา 3 เตรส และมาตรา 50 (3) (4) (5)"
      : "และการเสียภาษีตามมาตรา 65 จัตวา แห่งประมวลรัษฎากร"
    const themeBorder = isPnd3 ? "border-[#546e7a]" : "border-[#00838f]"
    const themeHeaderBg = isPnd3 ? "bg-[#cfd8dc]" : "bg-[#b2ebf2]"
    const themeText = isPnd3 ? "text-[#263238]" : "text-[#006064]"
    const splitBahtSatang = (n: number) => {
      const fixed = (n || 0).toFixed(2)
      const [b, s] = fixed.split(".")
      return { baht: Number(b).toLocaleString("en-US"), satang: s }
    }
    const baseBS = splitBahtSatang(baseAmt)
    const whtBS = splitBahtSatang(whtAmt)
    const branchDigits = "00000".split("")
    const zipDigits = "21000".split("")

    return (
      <div id="apm270-print-wht" className={`bg-white ${themeText} p-6 mx-auto max-w-[780px] shadow-md border border-slate-300 text-xs space-y-3`}>
        {/* Official RD Top Banner */}
        <div className="flex items-stretch gap-2">
          <div className="w-14 h-14 rounded-full border-2 border-[#006064] flex items-center justify-center text-[8px] font-bold text-center leading-tight shrink-0 bg-slate-50">
            กรมสรรพากร<br />THE REVENUE<br />DEPARTMENT
          </div>
          <div className={`flex-1 rounded-xl ${themeHeaderBg} px-4 py-2 text-center flex flex-col justify-center`}>
            <div className="text-sm font-bold">แบบยื่นรายการภาษีเงินได้หัก ณ ที่จ่าย</div>
            <div className="text-[10px] leading-tight">{legalRef1}</div>
            <div className="text-[10px] leading-tight">{legalRef2}</div>
          </div>
          <div className={`w-36 rounded-xl border-2 ${themeBorder} bg-white flex items-center justify-center text-2xl font-extrabold tracking-wide shrink-0`}>
            {formTitle}
          </div>
        </div>

        {/* Main 2-Column Payer Info + Section & Filing Type */}
        <div className="grid grid-cols-12 gap-3 text-[11px] pt-1">
          {/* Left: Payer Info & Months */}
          <div className={`col-span-7 space-y-1.5 border-r ${themeBorder} pr-3`}>
            <div className="flex items-center justify-between gap-1">
              <div className="leading-tight">
                <div className="font-bold">เลขประจำตัวผู้เสียภาษีอากร</div>
                <div className="text-[9px] text-slate-500">(ของผู้มีหน้าที่หักภาษี ณ ที่จ่าย)</div>
              </div>
              <TaxIdBoxes taxId={COMPANY_TAX_ID} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex-1 border-b border-dotted border-slate-400 pb-0.5">
                <span className="font-bold">ชื่อผู้มีหน้าที่หักภาษี ณ ที่จ่าย (หน่วยงาน) : </span>
                <span className="text-black font-semibold">{COMPANY_NAME}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span>สาขาที่</span>
                <span className="inline-flex">
                  {branchDigits.map((d, i) => (
                    <span key={i} className={`w-3.5 h-4 border ${themeBorder} text-center font-mono text-[10px] font-bold text-black bg-white -ml-[1px] first:ml-0`}>{d}</span>
                  ))}
                </span>
              </div>
            </div>

            <div className="space-y-1 text-[10.5px] pt-0.5">
              <div className="border-b border-dotted border-slate-400 pb-0.5">
                <span className="font-bold">ที่อยู่ : </span>
                <span className="text-black">{COMPANY_ADDR}</span>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <span>รหัสไปรษณีย์</span>
                <span className="inline-flex">
                  {zipDigits.map((d, i) => (
                    <span key={i} className={`w-3.5 h-4 border ${themeBorder} text-center font-mono text-[10px] font-bold text-black bg-white -ml-[1px] first:ml-0`}>{d}</span>
                  ))}
                </span>
              </div>
            </div>

            {/* Months Grid (4 columns x 3 rows matching official RD PDF) */}
            <div className={`border-t ${themeBorder} pt-1.5 mt-1`}>
              <div className="text-[10.5px] mb-1">
                <span className="font-bold">เดือนที่จ่ายเงินได้พึงประเมิน</span>{" "}
                <span className="text-[9.5px]">(ให้ทำเครื่องหมาย &ldquo;✓&rdquo; ลงใน &ldquo;☐&rdquo; หน้าชื่อเดือน) พ.ศ. <strong className="text-black">{yearBE}</strong></span>
              </div>
              <div className="grid grid-cols-4 gap-x-1 gap-y-0.5 text-[10px]">
                {[0, 3, 6, 9, 1, 4, 7, 10, 2, 5, 8, 11].map((mIdx) => (
                  <div key={mIdx} className={mIdx + 1 === month ? "font-bold text-black" : ""}>
                    <span className="font-mono mr-0.5">{mIdx + 1 === month ? "☑" : "☐"}</span>({mIdx + 1}) {THAI_MONTHS[mIdx]}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: นำส่งภาษีตาม + ยื่นปกติ/เพิ่มเติม */}
          <div className="col-span-5 flex flex-col justify-between space-y-2">
            <div className="space-y-1.5">
              <div className={`rounded-md ${themeHeaderBg} py-1 text-center font-bold`}>นำส่งภาษีตาม</div>
              <div className="space-y-1 pl-1 text-[10.5px]">
                <div className="font-semibold text-black">☑ (1) มาตรา 3 เตรส แห่งประมวลรัษฎากร</div>
                <div>☐ (2) {isPnd3 ? "มาตรา 48 ทวิ แห่งประมวลรัษฎากร" : "มาตรา 65 จัตวา แห่งประมวลรัษฎากร"}</div>
                <div>☐ (3) {isPnd3 ? "มาตรา 50 (3) (4) (5) แห่งประมวลรัษฎากร" : "มาตรา 69 ทวิ แห่งประมวลรัษฎากร"}</div>
              </div>
              <div className={`border-t border-b ${themeBorder} py-1.5 flex items-center justify-around text-[10.5px]`}>
                <span className="font-bold text-black">☑ ยื่นปกติ</span>
                <span>☐ ยื่นเพิ่มเติมครั้งที่ <span className={`inline-block w-5 h-4 border ${themeBorder} align-middle`} /></span>
              </div>
            </div>
            <div className="text-[9px] text-slate-400 text-center border-t border-dotted border-slate-300 pt-1">
              สำหรับบันทึกข้อมูลจากระบบ TCL
            </div>
          </div>
        </div>

        {/* Attachment Section */}
        <div className="grid grid-cols-12 gap-3 border-t border-b border-slate-300 py-2 text-[10.5px] items-center">
          <div className="col-span-5 italic text-[10px] leading-snug">
            มีรายละเอียดการหักเป็นรายผู้มีเงินได้ ปรากฏตาม<br />
            (ให้แสดงรายละเอียดในใบแนบ {formTitle} หรือในสื่อบันทึกในระบบคอมพิวเตอร์อย่างใดอย่างหนึ่งเท่านั้น)
          </div>
          <div className="col-span-7 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-black">☑ ใบแนบ {formTitle} ที่แนบมาพร้อมนี้ :</span>
              <span className="font-mono text-black">จำนวน <strong>1</strong> ราย &nbsp;|&nbsp; จำนวน <strong>1</strong> แผ่น</span>
            </div>
            <div className="text-[10px] text-slate-700 pl-4">
              ผู้ถูกหัก: <strong className="text-black">{data.payee_name}</strong> ({data.vendor_code}) | เลขประจำตัวผู้เสียภาษี: <span className="font-mono text-black">{data.tax_id || "-"}</span>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>☐ สื่อบันทึกในระบบคอมพิวเตอร์ ที่แนบมาพร้อมนี้ :</span>
              <span>จำนวน ....... ราย &nbsp;|&nbsp; จำนวน ....... แผ่น</span>
            </div>
          </div>
        </div>

        {/* Summary Table with บาท | สต. split cells matching official RD PDF */}
        <div className="px-6 space-y-1">
          <div className="grid grid-cols-12 gap-1 items-center text-center font-bold text-[11px]">
            <div className={`col-span-8 rounded-md ${themeHeaderBg} py-1`}>สรุปรายการภาษีที่นำส่ง</div>
            <div className={`col-span-4 rounded-md border ${themeBorder} py-1 bg-white`}>จำนวนเงิน</div>
          </div>
          {[
            { label: `1. รวมยอดเงินได้ทั้งสิ้น (${data.wht_type_name})`, bs: baseBS, bold: false },
            { label: "2. รวมยอดภาษีที่นำส่งทั้งสิ้น", bs: whtBS, bold: false },
            { label: "3. เงินเพิ่ม (ถ้ามี)", bs: { baht: "0", satang: "00" }, bold: false },
            { label: "4. รวมยอดภาษีที่นำส่งทั้งสิ้น และเงินเพิ่ม (2. + 3.)", bs: whtBS, bold: true },
          ].map((row) => (
            <div key={row.label} className="grid grid-cols-12 gap-1 items-center text-[11px]">
              <div className={`col-span-8 border-b border-dotted border-slate-400 py-0.5 ${row.bold ? "font-bold text-black" : ""}`}>
                {row.label}
              </div>
              <div className={`col-span-4 grid grid-cols-12 border ${themeBorder} bg-white font-mono text-black ${row.bold ? "font-bold bg-slate-50" : ""}`}>
                <div className="col-span-9 px-2 py-0.5 text-right border-r border-dotted border-slate-400">{row.bs.baht}</div>
                <div className="col-span-3 px-1 py-0.5 text-center">{row.bs.satang}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Certification + Signature + Circular Stamp */}
        <div className="pt-2 space-y-2 text-[11px]">
          <div className="text-center">
            ข้าพเจ้าขอรับรองว่า รายการที่แจ้งไว้ข้างต้นนี้ เป็นรายการที่ถูกต้องและครบถ้วนทุกประการ
          </div>
          <div className="flex items-center justify-center gap-10 pt-2">
            <div className="space-y-1.5 text-[11px] w-72">
              <div className="flex items-end gap-1">
                <span>ลงชื่อ</span>
                <span className="flex-1 border-b border-dotted border-slate-500 h-4" />
                <span>ผู้จ่ายเงิน</span>
              </div>
              <div className="flex items-end gap-1 pl-6 pr-10">
                <span>(</span>
                <span className="flex-1 border-b border-dotted border-slate-500 h-4" />
                <span>)</span>
              </div>
              <div className="flex items-end gap-1">
                <span>ตำแหน่ง</span>
                <span className="flex-1 border-b border-dotted border-slate-500 h-4" />
              </div>
              <div className="flex items-end gap-1">
                <span>ยื่นวันที่</span>
                <span className="w-10 text-center border-b border-dotted border-slate-500 font-mono text-black">{(data.payment_date || "").split("/")[0] || ""}</span>
                <span>เดือน</span>
                <span className="flex-1 text-center border-b border-dotted border-slate-500 text-black">{THAI_MONTHS[month - 1] || ""}</span>
                <span>พ.ศ.</span>
                <span className="w-12 text-center border-b border-dotted border-slate-500 font-mono text-black">{yearBE}</span>
              </div>
            </div>
            <div className={`w-16 h-16 rounded-full border ${themeBorder} flex items-center justify-center text-[9px] text-center leading-tight`}>
              ประทับตรา<br />นิติบุคคล<br />(ถ้ามี)
            </div>
          </div>
          <div className="text-right text-[9.5px] italic text-slate-500">(ก่อนกรอกรายการ ดูคำชี้แจงด้านหลัง)</div>
        </div>

        {/* Official RD Footer */}
        <div className="pt-1 border-t border-slate-200 text-[9.5px] italic font-semibold">
          สอบถามข้อมูลเพิ่มเติมได้ที่ศูนย์สารนิเทศสรรพากร RD Intelligence Center โทร. 1161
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
