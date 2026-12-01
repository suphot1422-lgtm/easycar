"use client"

import React from "react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { Apm270PrintPayload } from "./Apm270VoucherForm"

const COMPANY_TAX_ID = "0215532000181"
const COMPANY_NAME = "บริษัท ระยองอีซูซุเซลส์ จำกัด"
const COMPANY_ADDR = "54/3 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000"

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
]

function CertTaxIdBoxes({ taxId }: { taxId?: string }) {
  const digits = (taxId || "").replace(/\D/g, "").padEnd(13, " ").slice(0, 13).split("")
  const groups = [[0], [1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11], [12]]
  return (
    <span className="inline-flex items-center gap-[1px] font-mono text-[9.5px] font-bold">
      {groups.map((g, gi) => (
        <React.Fragment key={gi}>
          {gi > 0 && <span className="px-[1px] text-slate-600">-</span>}
          {g.map((idx) => (
            <span
              key={idx}
              className="inline-flex items-center justify-center w-[14px] h-[16px] border border-black bg-white leading-none"
            >
              {digits[idx]?.trim() || ""}
            </span>
          ))}
        </React.Fragment>
      ))}
    </span>
  )
}

function parseDmy(dmy: string): { day: string; month: number; yearBE: number; year2: string } {
  const parts = (dmy || "").split("/")
  const d = parts[0] || ""
  const m = parseInt(parts[1] || "1", 10) || 1
  const y2 = parseInt(parts[2] || "26", 10) || 26
  const yCE = y2 < 100 ? 2000 + y2 : y2
  return { day: d, month: m, yearBE: yCE + 543, year2: String(y2).padStart(2, "0") }
}

type IncomeRowKey = "1" | "2" | "3" | "4a" | "4b" | "5" | "6"

function resolveIncomeRow(whtTypeName: string, taxModel: string): IncomeRowKey {
  const name = (whtTypeName || "").trim()
  if (taxModel === "C" || /เงินเดือน|โบนัส|เบี้ยเลี้ยง|40\s*\(1\)/.test(name)) return "1"
  if (/ค่าธรรมเนียม|นายหน้า|40\s*\(2\)/.test(name)) return "2"
  if (/ลิขสิทธิ์|40\s*\(3\)/.test(name)) return "3"
  if (/ดอกเบี้ย|40\s*\(4\)\s*\(ก\)/.test(name)) return "4a"
  if (/ปันผล|ส่วนแบ่งกำไร|40\s*\(4\)\s*\(ข\)/.test(name)) return "4b"
  if (/ค่าจ้าง|บริการ|ขนส่ง|โฆษณา|เช่า|รางวัล|ประกัน|ประกวด|แข่งขัน|ชิงโชค|แสดง|ส่วนลด|3\s*เตรส/.test(name)) {
    return "5"
  }
  return "6"
}

export function Apm270Cert50Form({ data }: { data: Apm270PrintPayload }) {
  const mdl = (data.tax_model || "B").toUpperCase()
  const { day, month, yearBE, year2 } = parseDmy(data.payment_date)
  const docNo6 = String(data.payment_no || 0).padStart(6, "0")
  const baseAmt = data.wht_base_amount > 0 ? data.wht_base_amount : data.gross_amount
  const whtAmt = data.wht_amount || 0
  const activeRow = resolveIncomeRow(data.wht_type_name, mdl)
  const isIndividual = mdl === "A" || mdl === "C"
  const thaiDateFull = day ? `${parseInt(day, 10) || day} ${THAI_MONTHS[month - 1] || ""} ${yearBE}` : data.payment_date
  const whtDetailNote = `${data.wht_type_name || ""}${data.wht_rate > 0 ? ` (อัตรา ${data.wht_rate}%)` : ""}`.trim()

  const renderAmountCells = (rowKey: IncomeRowKey) => {
    if (activeRow !== rowKey) {
      return (
        <>
          <td className="border-r border-black px-1.5 py-[2px] text-center" />
          <td className="border-r border-black px-1.5 py-[2px] text-right" />
          <td className="px-1.5 py-[2px] text-right" />
        </>
      )
    }
    return (
      <>
        <td className="border-r border-black px-1.5 py-[2px] text-center font-mono align-bottom font-semibold">
          {data.payment_date}
        </td>
        <td className="border-r border-black px-1.5 py-[2px] text-right font-mono align-bottom font-semibold">
          {formatCurrency(baseAmt)}
        </td>
        <td className="px-1.5 py-[2px] text-right font-mono align-bottom font-bold">
          {formatCurrency(whtAmt)}
        </td>
      </>
    )
  }

  return (
    <div
      id="apm270-print-wht"
      className="bg-white text-black px-5 py-4 mx-auto max-w-[780px] shadow-md border border-slate-300 text-[10px] leading-[1.32] space-y-1.5"
    >
      {/* หัวเอกสาร */}
      <div className="border border-black px-3 py-1.5">
        <div className="text-center">
          <div className="text-[14px] font-bold tracking-wide">หนังสือรับรองการหักภาษี ณ ที่จ่าย</div>
          <div className="text-[10.5px] font-semibold">ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร</div>
        </div>
        <div className="flex items-center justify-between pt-1 text-[10px]">
          <div>
            <span className="font-semibold">เลขที่ </span>
            <span className="inline-block border-b border-dotted border-black min-w-[110px] px-1.5 font-mono font-bold">
              {year2}-{docNo6}
            </span>
          </div>
          <div>
            <span className="font-semibold">วัน เดือน ปี ที่ออกหนังสือรับรอง วันที่ </span>
            <span className="inline-block border-b border-dotted border-black min-w-[130px] px-1.5 text-center font-semibold">
              {thaiDateFull}
            </span>
          </div>
        </div>
      </div>

      {/* กล่อง 1: ผู้มีหน้าที่หักภาษี ณ ที่จ่าย */}
      <div className="border border-black px-2.5 py-1.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย :</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[9.5px]">เลขที่ประจำตัวผู้เสียภาษีอากร</span>
            <CertTaxIdBoxes taxId={COMPANY_TAX_ID} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 flex items-baseline gap-1 min-w-0">
            <span className="font-semibold shrink-0">ชื่อ</span>
            <span className="flex-1 border-b border-dotted border-black px-1 font-semibold truncate">
              {COMPANY_NAME}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[9.5px]">เลขประจำตัวประชาชน</span>
            <CertTaxIdBoxes taxId="" />
          </div>
        </div>
        <div className="text-[8.5px] text-slate-600 pl-5 -mt-0.5">
          (ให้ระบุว่าเป็น บุคคล นิติบุคคล บริษัท สมาคม หรือคณะบุคคล)
        </div>
        <div className="flex items-baseline gap-1">
          <span className="font-semibold shrink-0">ที่อยู่</span>
          <span className="flex-1 border-b border-dotted border-black px-1">{COMPANY_ADDR}</span>
        </div>
        <div className="text-[8.5px] text-slate-600 pl-5 -mt-0.5">
          (ให้ระบุชื่ออาคาร / หมู่บ้าน ห้องเลขที่ ชั้นที่ เลขที่ ตรอก/ซอย หมู่ที่ ถนน ตำบล / อำเภอ / เขต จังหวัด)
        </div>
      </div>

      {/* กล่อง 2: กระทำการแทน */}
      <div className="border border-black px-2.5 py-1.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">กระทำการแทน</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[9.5px]">เลขที่ประจำตัวผู้เสียภาษีอากร</span>
            <CertTaxIdBoxes taxId="" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 flex items-baseline gap-1 min-w-0">
            <span className="font-semibold shrink-0">ชื่อ</span>
            <span className="flex-1 border-b border-dotted border-black h-3.5" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[9.5px]">เลขประจำตัวประชาชน</span>
            <CertTaxIdBoxes taxId="" />
          </div>
        </div>
        <div className="text-[8.5px] text-slate-600 pl-5 -mt-0.5">
          (ให้ระบุว่าเป็น บุคคล นิติบุคคล บริษัท สมาคม หรือคณะบุคคล)
        </div>
        <div className="flex items-baseline gap-1">
          <span className="font-semibold shrink-0">ที่อยู่</span>
          <span className="flex-1 border-b border-dotted border-black h-3.5" />
        </div>
        <div className="text-[8.5px] text-slate-600 pl-5 -mt-0.5">
          (ให้ระบุชื่ออาคาร / หมู่บ้าน ห้องเลขที่ ชั้นที่ เลขที่ ตรอก/ซอย หมู่ที่ ถนน ตำบล / อำเภอ / เขต จังหวัด)
        </div>
      </div>

      {/* กล่อง 3: ผู้ถูกหักภาษี ณ ที่จ่าย */}
      <div className="border border-black px-2.5 py-1.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">ผู้ถูกหักภาษี ณ ที่จ่าย</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[9.5px]">เลขที่ประจำตัวผู้เสียภาษีอากร</span>
            <CertTaxIdBoxes taxId={!isIndividual ? data.tax_id : ""} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 flex items-baseline gap-1 min-w-0">
            <span className="font-semibold shrink-0">ชื่อ</span>
            <span className="flex-1 border-b border-dotted border-black px-1 font-bold truncate">
              {data.payee_name}
              {data.vendor_code ? ` (${data.vendor_code})` : ""}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[9.5px]">เลขประจำตัวประชาชน</span>
            <CertTaxIdBoxes taxId={isIndividual ? data.tax_id : ""} />
          </div>
        </div>
        <div className="text-[8.5px] text-slate-600 pl-5 -mt-0.5">
          (ให้ระบุว่าเป็น บุคคล นิติบุคคล บริษัท สมาคม หรือคณะบุคคล)
        </div>
        <div className="flex items-baseline gap-1">
          <span className="font-semibold shrink-0">ที่อยู่</span>
          <span className="flex-1 border-b border-dotted border-black px-1">{data.address || "-"}</span>
        </div>
        <div className="text-[8.5px] text-slate-600 pl-5 -mt-0.5">
          (ให้ระบุชื่ออาคาร / หมู่บ้าน ห้องเลขที่ ชั้นที่ เลขที่ ตรอก/ซอย หมู่ที่ ถนน ตำบล / อำเภอ / เขต จังหวัด)
        </div>

        {/* ลำดับที่ + 7 แบบยื่นรายการ */}
        <div className="pt-1 border-t border-slate-300 flex items-start gap-3">
          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            <span className="font-semibold">ลำดับที่</span>
            <span className="inline-block border border-black px-2 py-[1px] min-w-[68px] text-center font-mono font-bold">
              {docNo6}
            </span>
            <span className="text-[9px]">ในแบบ</span>
          </div>
          <div className="flex-1 grid grid-cols-4 gap-x-2 gap-y-0.5 text-[9.5px]">
            <span className={mdl === "C" ? "font-bold" : ""}>{mdl === "C" ? "☑" : "☐"} (1) ภ.ง.ด.1ก.</span>
            <span>☐ (2) ภ.ง.ด. 1ก. พิเศษ</span>
            <span className={mdl === "D" ? "font-bold" : ""}>{mdl === "D" ? "☑" : "☐"} (3) ภ.ง.ด. 2</span>
            <span className={mdl === "A" ? "font-bold" : ""}>{mdl === "A" ? "☑" : "☐"} (4) ภ.ง.ด. 3</span>
            <span>☐ (5) ภ.ง.ด. 2ก.</span>
            <span>☐ (6) ภ.ง.ด. 3ก.</span>
            <span className={mdl === "B" ? "font-bold" : ""}>{mdl === "B" ? "☑" : "☐"} (7) ภ.ง.ด. 53</span>
          </div>
        </div>
      </div>

      {/* ตารางประเภทเงินได้พึงประเมินที่จ่าย */}
      <table className="w-full border-collapse border border-black text-[9.5px]">
        <thead>
          <tr className="bg-slate-100 border-b border-black">
            <th className="border-r border-black px-2 py-1 text-center font-bold">
              ประเภทเงินได้พึงประเมินที่จ่าย
            </th>
            <th className="border-r border-black px-1.5 py-1 w-[88px] text-center font-bold leading-tight">
              วัน เดือน ปี<br />หรือปีภาษีที่จ่าย
            </th>
            <th className="border-r border-black px-1.5 py-1 w-[94px] text-center font-bold">
              จำนวนเงินที่จ่าย
            </th>
            <th className="px-1.5 py-1 w-[94px] text-center font-bold leading-tight">
              ภาษีที่หัก<br />และนำส่ง
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-300">
            <td className="border-r border-black px-2 py-[2px]">
              1. เงินเดือน ค่าจ้าง เบี้ยเลี้ยง โบนัส ฯลฯ ตามมาตรา 40(1)
            </td>
            {renderAmountCells("1")}
          </tr>
          <tr className="border-b border-slate-300">
            <td className="border-r border-black px-2 py-[2px]">
              2. ค่าธรรมเนียม ค่านายหน้า ฯลฯ ตามมาตรา 40 (2)
            </td>
            {renderAmountCells("2")}
          </tr>
          <tr className="border-b border-slate-300">
            <td className="border-r border-black px-2 py-[2px]">
              3. ค่าแห่งลิขสิทธิ์ ฯลฯ ตามมาตรา 40 (3)
            </td>
            {renderAmountCells("3")}
          </tr>
          <tr className="border-b border-slate-300">
            <td className="border-r border-black px-2 py-[2px]">
              4. (ก) ค่าดอกเบี้ย ฯลฯ ตามมาตรา 40 (4) (ก)
            </td>
            {renderAmountCells("4a")}
          </tr>
          <tr className="border-b border-slate-300">
            <td className="border-r border-black px-2 py-[2px] leading-[1.28]">
              <div>&nbsp;&nbsp;&nbsp;&nbsp;(ข) เงินปันผล เงินส่วนแบ่งกำไร ฯลฯ ตามมาตรา 40 (4) (ข) ที่จ่ายจาก</div>
              <div className="pl-6">(1) กิจการที่ต้องเสียภาษีเงินได้นิติบุคคลในอัตราดังนี้</div>
              <div className="pl-11">(1.1) อัตราร้อยละ 30 ของกำไรสุทธิ</div>
              <div className="pl-11">(1.2) อัตราร้อยละ 25 ของกำไรสุทธิ</div>
              <div className="pl-11">(1.3) อัตราร้อยละ 20 ของกำไรสุทธิ</div>
              <div className="pl-11">(1.4) อัตราอื่น ๆ (ระบุ) …………………. ของกำไรสุทธิ</div>
              <div className="pl-6">(2) กิจการที่ได้รับยกเว้นภาษีเงินได้นิติบุคคล ซึ่งผู้รับเงินปันผลไม่ได้รับเครดิตภาษี</div>
              <div className="pl-6">
                (3) กำไรเฉพาะส่วนที่ได้รับยกเว้นไม่ต้องนำมารวมคำนวณภาษีเงินได้นิติบุคคล ซึ่งผู้รับเงินปันผลไม่ได้รับเครดิตภาษี
              </div>
            </td>
            {renderAmountCells("4b")}
          </tr>
          <tr className="border-b border-slate-300">
            <td className="border-r border-black px-2 py-[2.5px] leading-[1.3]">
              <div>
                5. การจ่ายเงินได้ที่ต้องหักภาษี ณ ที่จ่าย ตามคำสั่งกรมสรรพากร ที่ออกตามมาตรา 3 เตรส เช่น รางวัล
                ส่วนลดหรือประโยชน์ใด ๆ เนื่องจากการส่งเสริมการขาย รางวัลในการประกวด การแข่งขัน การชิงโชค
                ค่าแสดงของนักแสดงสาธารณะ ค่าบริการ ค่าขนส่ง ค่าเบี้ยประกันวินาศภัย ค่าจ้างทำของ ค่าโฆษณา ค่าเช่า
              </div>
              {activeRow === "5" && whtDetailNote && (
                <div className="pl-3 pt-0.5 font-semibold text-black">
                  ระบุรายการ: {whtDetailNote}
                </div>
              )}
            </td>
            {renderAmountCells("5")}
          </tr>
          <tr className="border-b border-black">
            <td className="border-r border-black px-2 py-[3px]">
              <span>6. อื่น ๆ (ระบุ) </span>
              <span className="inline-block border-b border-dotted border-black min-w-[220px] px-1 font-semibold">
                {activeRow === "6" ? whtDetailNote : ""}
              </span>
            </td>
            {renderAmountCells("6")}
          </tr>
        </tbody>
        <tfoot>
          <tr className="border-b border-black bg-slate-50 font-bold">
            <td colSpan={2} className="border-r border-black px-2 py-1 text-right">
              รวมเงินที่จ่าย และภาษีที่หักนำส่ง
            </td>
            <td className="border-r border-black px-1.5 py-1 text-right font-mono">
              {formatCurrency(baseAmt)}
            </td>
            <td className="px-1.5 py-1 text-right font-mono">
              {formatCurrency(whtAmt)}
            </td>
          </tr>
          <tr className="bg-slate-100 font-bold">
            <td colSpan={4} className="px-2 py-1">
              <span>รวมเงินภาษีที่หักนำส่ง (ตัวอักษร) </span>
              <span className="inline-block border-b border-dotted border-black min-w-[360px] px-2 text-center">
                {thaiBahtText(whtAmt)}
              </span>
            </td>
          </tr>
        </tfoot>
      </table>

      {/* กล่องผู้จ่ายเงิน */}
      <div className="border border-black px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[9.5px]">
        <span className="font-bold">ผู้จ่ายเงิน</span>
        <span>☐ (1) ออกภาษีให้ครั้งเดียว</span>
        <span>☐ (2) ออกภาษีให้ตลอดไป</span>
        <span className="font-bold">☑ (3) หักภาษี ณ ที่จ่าย</span>
        <span>☐ อื่น ๆ (ระบุ) ………………….</span>
      </div>

      {/* เงินสะสมจ่ายเข้ากองทุนสำรองเลี้ยงชีพ / เงินสมทบกองทุนประกันสังคม */}
      <div className="border border-black px-2.5 py-1 space-y-0.5 text-[9.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>เงินสะสมจ่ายเข้ากองทุนสำรองเลี้ยงชีพ ใบอนุญาตเลขที่</span>
          <span className="inline-block border-b border-dotted border-black w-32 h-3" />
          <span>จำนวนเงิน</span>
          <span className="inline-block border-b border-dotted border-black w-28 h-3" />
          <span>บาท</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span>เงินสมทบจ่ายเข้ากองทุนประกันสังคม จำนวน</span>
          <span className="inline-block border-b border-dotted border-black w-32 h-3" />
          <span>บาท</span>
        </div>
      </div>

      {/* รับรองข้อความ + ลงชื่อ + ประทับตรานิติบุคคล */}
      <div className="border border-black px-3 py-1.5 flex items-center justify-between gap-4">
        <div className="flex-1 text-center space-y-1.5 text-[9.5px]">
          <div className="font-semibold">ขอรับรองว่าข้อความและตัวเลขดังกล่าวข้างต้นถูกต้อง</div>
          <div className="flex items-end justify-center gap-1.5 pt-2">
            <span>ลงชื่อ</span>
            <span className="inline-block border-b border-dotted border-black w-52 h-4" />
            <span>ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</span>
          </div>
          <div className="flex items-end justify-center gap-1.5">
            <span>(</span>
            <span className="inline-block border-b border-dotted border-black w-44 h-3.5" />
            <span>)</span>
          </div>
          <div className="text-[9px]">
            วันที่ <span className="font-mono font-semibold">{day || "...."}</span> เดือน{" "}
            <span className="font-semibold">{THAI_MONTHS[month - 1] || "............"}</span> พ.ศ.{" "}
            <span className="font-mono font-semibold">{yearBE}</span>
          </div>
        </div>
        <div className="w-16 h-16 rounded-full border border-dashed border-slate-600 flex items-center justify-center text-[8.5px] text-center text-slate-600 leading-tight shrink-0">
          ประทับตรา<br />นิติบุคคล<br />(ถ้ามี)
        </div>
      </div>

      {/* หมายเหตุ และ คำเตือน */}
      <div className="px-1 pt-0.5 space-y-0.5 text-[8.5px] leading-snug text-slate-800">
        <div className="flex gap-2">
          <span className="font-bold shrink-0 w-14">หมายเหตุ *</span>
          <span>
            ให้สามารถอ้างอิง หรือสอบยันกันได้ ระหว่างลำดับที่ ตามหนังสือรับรองฯ กับแบบยื่นรายการภาษีหัก ณ ที่จ่าย
          </span>
        </div>
        <div className="flex gap-2">
          <span className="font-bold shrink-0 w-14">คำเตือน</span>
          <span>
            ผู้มีหน้าที่ออกหนังสือรับรองการหักภาษี ณ ที่จ่ายฝ่าฝืนไม่ปฏิบัติตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร
            ต้องรับโทษทางอาญาตามมาตรา 35 แห่งประมวลรัษฎากร
          </span>
        </div>
      </div>
    </div>
  )
}
