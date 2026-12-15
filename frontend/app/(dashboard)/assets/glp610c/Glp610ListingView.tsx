"use client"

import { useRef, Fragment } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Printer } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElementContent } from "@/lib/print-utils"
import { Glp610Result } from "./types"

interface Glp610ListingViewProps {
  result: Glp610Result
  reportLang: "1" | "2" | "3"
}

export function Glp610ListingView({ result, reportLang }: Glp610ListingViewProps) {
  const printRef = useRef<HTMLDivElement>(null)

  const renderAccName = (th: string, en: string) => {
    if (reportLang === "2") return en || th
    if (reportLang === "3") return [th, en].filter(Boolean).join(" / ")
    return th || en
  }

  const handlePrint = () => {
    if (printRef.current) {
      printElementContent(printRef.current, `รายงานค่าเสื่อมราคาเข้าบัญชี_${result.period.replace("/", "")}`)
    }
  }

  return (
    <Card className="flex-1 min-h-0 flex flex-col overflow-hidden border-slate-200 dark:border-slate-800 shadow-xs">
      <CardHeader className="shrink-0 bg-slate-100/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 py-3 px-4 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {result.is_preview ? "รายงานตรวจสอบการผ่านรายการค่าเสื่อมราคาเข้าบัญชีแยกประเภท" : "ผลลัพธ์การผ่านรายการค่าเสื่อมราคาเข้าบัญชีแยกประเภท"}
          </CardTitle>
          <p className="text-[11px] text-slate-500 mt-0.5">
            ประจำงวด {result.period} | วันที่ผ่านรายการ {result.doc_date_display} | ทรัพย์สินที่คำนวณ {result.asset_count} รายการ ({result.documents_count} ใบสำคัญ)
          </p>
        </div>
        <Button type="button" size="sm" onClick={handlePrint} className="h-8 text-xs bg-slate-800 hover:bg-slate-900 text-white">
          <Printer className="h-3.5 w-3.5 mr-1.5" />
          พิมพ์รายงาน
        </Button>
      </CardHeader>

      <CardContent className="flex-1 min-h-0 overflow-auto p-4">
        <div ref={printRef} className="space-y-5 text-xs text-slate-800 dark:text-slate-200">
          <div className="border-b border-slate-300 pb-2 flex justify-between items-end">
            <div>
              <div className="text-sm font-bold">{result.company_name_th || result.company_name_en}</div>
              <div className="text-slate-600">
                รายงานสรุปรายการโอนค่าเสื่อมราคาทรัพย์สินเข้าบัญชีแยกประเภท ประจำเดือน {result.period}
              </div>
            </div>
            <div className="text-right font-mono">
              <div>ประเภทเอกสาร: {result.doc_code}</div>
              <div>วันที่เอกสาร: {result.doc_date_display}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded border border-slate-200 p-2.5 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-slate-500">จำนวนใบสำคัญ</div>
              <div className="text-sm font-bold font-mono">{result.documents_count} ฉบับ</div>
            </div>
            <div className="rounded border border-slate-200 p-2.5 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-slate-500">รายการทรัพย์สินที่มีค่าเสื่อม</div>
              <div className="text-sm font-bold font-mono">{result.asset_count} รายการ</div>
            </div>
            <div className="rounded border border-slate-200 p-2.5 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-slate-500">ยอดเดบิตรวม</div>
              <div className="text-sm font-bold font-mono text-emerald-700">{formatCurrency(result.total_debit)}</div>
            </div>
            <div className="rounded border border-slate-200 p-2.5 bg-slate-50 dark:bg-slate-800/40">
              <div className="text-slate-500">ยอดเครดิตรวม</div>
              <div className="text-sm font-bold font-mono text-rose-700">{formatCurrency(result.total_credit)}</div>
            </div>
          </div>

          {result.documents.length === 0 ? (
            <div className="p-8 text-center text-slate-400 border border-dashed rounded">
              ไม่พบยอดค่าเสื่อมราคาทรัพย์สินในงวดที่เลือก
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-300 rounded">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 font-bold text-[11px]">
                    <th className="p-2 text-left w-24">เลขที่เอกสาร</th>
                    <th className="p-2 text-center w-20">วันที่</th>
                    <th className="p-2 text-left">คำอธิบายรายการ</th>
                    <th className="p-2 text-center w-12">ลำดับ</th>
                    <th className="p-2 text-center w-16">หน่วยงาน</th>
                    <th className="p-2 text-center w-24">รหัสบัญชี</th>
                    <th className="p-2 text-left">ชื่อบัญชี</th>
                    <th className="p-2 text-right w-28">เดบิต (บาท)</th>
                    <th className="p-2 text-right w-28">เครดิต (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.documents.map((doc) => (
                    <Fragment key={doc.doc_no}>
                      {doc.lines.map((line, i) => (
                        <tr key={`${doc.doc_no}-${line.seq}`} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/60">
                          <td className="p-1.5 font-mono font-bold text-rose-700">{i === 0 ? doc.doc_no : ""}</td>
                          <td className="p-1.5 text-center font-mono">{i === 0 ? line.doc_date : ""}</td>
                          <td className="p-1.5 font-mono text-[11px]">{i % 2 === 0 ? line.narration : ""}</td>
                          <td className="p-1.5 text-center font-mono">{line.seq}</td>
                          <td className="p-1.5 text-center font-mono">{line.prefix_display}</td>
                          <td className="p-1.5 text-center font-mono">{line.account_code}</td>
                          <td className="p-1.5">{renderAccName(line.account_name_th, line.account_name_en)}</td>
                          <td className="p-1.5 text-right font-mono">{line.debit > 0 ? formatCurrency(line.debit) : "-"}</td>
                          <td className="p-1.5 text-right font-mono">{line.credit > 0 ? formatCurrency(line.credit) : "-"}</td>
                        </tr>
                      ))}
                      <tr key={`sub-${doc.doc_no}`} className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-300 font-bold">
                        <td colSpan={7} className="p-1.5 text-right">
                          รวมใบสำคัญเลขที่ {doc.doc_no} ({doc.asset_group_name}):
                        </td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(doc.total_debit)}</td>
                        <td className="p-1.5 text-right font-mono">{formatCurrency(doc.total_credit)}</td>
                      </tr>
                    </Fragment>
                  ))}
                  <tr className="bg-slate-100 dark:bg-slate-800 font-bold text-xs">
                    <td colSpan={7} className="p-2 text-right">รวมทั้งสิ้น ({result.total_lines} บรรทัด):</td>
                    <td className="p-2 text-right font-mono text-emerald-700">{formatCurrency(result.total_debit)}</td>
                    <td className="p-2 text-right font-mono text-rose-700">{formatCurrency(result.total_credit)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
