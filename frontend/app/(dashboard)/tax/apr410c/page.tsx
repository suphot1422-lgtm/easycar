"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  ArrowLeft,
  Printer,
  FileSpreadsheet,
  RefreshCw,
  Building2,
  Calendar,
  FileText,
  Scale,
  CheckCircle2,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function APR410CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("77")
  const [month, setMonth] = useState("01/26")
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/tax/pp30-summary?company_code=${companyCode}&month=${month}`)
      if (res.ok) {
        const json = await res.json()
        setData(json.form_pp30)
      }
    } catch {
      // error handling
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [companyCode, month])

  const handlePrint = () => {
    window.print()
  }

  const f = data || {}

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 overflow-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs print:hidden">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/tax")}
            className="h-8 w-8 p-0 text-slate-500"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-900 text-rose-100 shadow-xs">
              APR410C
            </span>
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              แบบแสดงรายการภาษีมูลค่าเพิ่ม (ภ.พ. 30) (VAT Return Form P.P.30)
            </h1>
            <Badge variant="outline" className="text-[10px] text-slate-400 border-slate-300">
              ISZLIB/PURSRC
            </Badge>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
            >
              <option value="77">77 — บจก. รวมถาวรพาณิชย์ (สำนักงานใหญ่)</option>
              <option value="99">99 — สำนักงานใหญ่ ระยอง</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded text-xs">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">เดือนภาษี:</span>
            <input
              type="text"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              maxLength={5}
              className="w-16 bg-white dark:bg-slate-900 border border-slate-300 rounded px-1.5 py-0.5 text-center font-mono font-bold text-xs"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-8 text-xs text-slate-600 hover:bg-slate-100 shadow-xs"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
            พิมพ์แบบ ภ.พ.30
          </Button>

          <Button variant="ghost" size="sm" onClick={fetchData} className="h-8 w-8 p-0 text-slate-500">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Main ภ.พ.30 Printable Document Container */}
      <div className="p-6 max-w-4xl mx-auto w-full">
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg p-6 shadow-sm space-y-6">
          {/* Official Document Header */}
          <div className="border-b-2 border-slate-800 pb-4 text-center relative">
            <div className="absolute left-0 top-0 text-left">
              <span className="font-bold text-lg font-mono text-rose-800 border-2 border-rose-800 px-2 py-0.5 rounded">
                ภ.พ. 30
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              แบบแสดงรายการภาษีมูลค่าเพิ่ม ตามประมวลรัษฎากร
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              สำหรับผู้ประกอบการจดทะเบียนภาษีมูลค่าเพิ่มที่คำนวณภาษีโดยหักภาษีขายด้วยภาษีซื้อ
            </p>
            <div className="mt-3 flex items-center justify-center gap-6 text-xs text-slate-700">
              <span>
                เดือนภาษี: <strong className="font-mono text-sm">{month}</strong>
              </span>
              <span>
                ปี พ.ศ.: <strong className="font-mono text-sm">2569</strong>
              </span>
              <span>
                สถานะ: <Badge className="bg-emerald-600 text-white text-[11px]">ยื่นปกติ</Badge>
              </span>
            </div>
          </div>

          {/* Taxpayer Information */}
          <div className="bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded border border-slate-200 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span>
                ชื่อผู้ประกอบการ:{" "}
                <strong className="text-slate-900 font-bold">
                  {companyCode === "77" ? "บริษัท รวมถาวรพาณิชย์ จำกัด" : "บริษัท สำนักงานใหญ่ ระยอง จำกัด"}
                </strong>
              </span>
              <span>
                เลขประจำตัวผู้เสียภาษี:{" "}
                <strong className="font-mono text-sm text-red-700 font-bold">
                  {companyCode === "77" ? "0105530004281" : "0994000164904"}
                </strong>
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>สถานประกอบการ: สำนักงานใหญ่ (รหัสสาขา 00000)</span>
              <span>โทรศัพท์: 02-392-1088</span>
            </div>
          </div>

          {/* Form Rows 1 to 11 */}
          <div className="border border-slate-300 dark:border-slate-700 rounded overflow-hidden text-xs">
            <table className="w-full">
              <thead className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 text-slate-800 font-bold">
                <tr>
                  <th className="py-2 px-3 text-left w-2/3">รายการคำนวณภาษี (ภ.พ. 30)</th>
                  <th className="py-2 px-3 text-right w-1/3">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                {/* Part 1: Sales */}
                <tr className="bg-slate-50/50">
                  <td colSpan={2} className="py-1 px-3 font-sans font-bold text-slate-700">
                    ส่วนที่ 1: การคำนวณภาษีขาย
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans">1. ยอดขายเดือนนี้ทั้งสิ้น (Total Sales)</td>
                  <td className="py-2 px-3 text-right">฿{formatCurrency(f.line_1_total_sales || 0)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans text-slate-600 pl-6">
                    2. หัก ยอดขายที่เสียภาษีในอัตราร้อยละ 0 (ถ้ามี)
                  </td>
                  <td className="py-2 px-3 text-right text-slate-500">฿0.00</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans text-slate-600 pl-6">
                    3. หัก ยอดขายที่ได้รับยกเว้นภาษีมูลค่าเพิ่ม (ถ้ามี)
                  </td>
                  <td className="py-2 px-3 text-right text-slate-500">฿0.00</td>
                </tr>
                <tr className="bg-amber-50/30">
                  <td className="py-2 px-3 font-sans font-semibold">
                    4. ยอดขายที่ต้องเสียภาษี (ข้อ 1. - ข้อ 2. - ข้อ 3.)
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-slate-900">
                    ฿{formatCurrency(f.line_4_taxable_sales || 0)}
                  </td>
                </tr>
                <tr className="bg-rose-50/40">
                  <td className="py-2 px-3 font-sans font-bold text-rose-900">
                    5. ภาษีขายเดือนนี้ (ร้อยละ 7 ของข้อ 4.)
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-rose-700 text-sm">
                    ฿{formatCurrency(f.line_5_output_tax || 0)}
                  </td>
                </tr>

                {/* Part 2: Purchases */}
                <tr className="bg-slate-50/50">
                  <td colSpan={2} className="py-1 px-3 font-sans font-bold text-slate-700">
                    ส่วนที่ 2: การคำนวณภาษีซื้อ
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans">
                    6. ยอดซื้อที่มีสิทธินำภาษีซื้อมาหักในการคำนวณภาษี
                  </td>
                  <td className="py-2 px-3 text-right">฿{formatCurrency(f.line_6_taxable_purchases || 0)}</td>
                </tr>
                <tr className="bg-emerald-50/40">
                  <td className="py-2 px-3 font-sans font-bold text-emerald-900">
                    7. ภาษีซื้อเดือนนี้ที่มีสิทธินำมาหัก (ตามรายงานภาษีซื้อ)
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-emerald-700 text-sm">
                    ฿{formatCurrency(f.line_7_input_tax || 0)}
                  </td>
                </tr>

                {/* Part 3: Net Tax */}
                <tr className="bg-slate-50/50">
                  <td colSpan={2} className="py-1 px-3 font-sans font-bold text-slate-700">
                    ส่วนที่ 3: สรุปยอดภาษีที่ต้องชำระหรือชำระเกิน
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans">8. ภาษีมูลค่าเพิ่ม (ข้อ 5. - ข้อ 7.)</td>
                  <td className="py-2 px-3 text-right font-semibold">
                    ฿{formatCurrency(f.line_8_net_tax || 0)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-sans text-slate-600 pl-6">
                    9. ภาษีชำระเกินยกมาจากเดือนก่อน (ถ้ามี)
                  </td>
                  <td className="py-2 px-3 text-right text-slate-500">
                    ฿{formatCurrency(f.line_9_credit_brought_forward || 0)}
                  </td>
                </tr>
                <tr className="bg-rose-100/50">
                  <td className="py-2.5 px-3 font-sans font-bold text-rose-900">
                    10. ภาษีที่ต้องชำระเดือนนี้ (ถ้าข้อ 8. มากกว่า ข้อ 9.)
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-rose-700 text-base">
                    ฿{formatCurrency(f.line_10_tax_payable || 0)}
                  </td>
                </tr>
                <tr className="bg-emerald-100/50">
                  <td className="py-2.5 px-3 font-sans font-bold text-emerald-900">
                    11. ภาษีชำระเกินเดือนนี้ (ถ้าข้อ 9. มากกว่า ข้อ 8.) — เป็นเครดิตยกไป
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700 text-base">
                    ฿{formatCurrency(f.line_11_tax_refundable || 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Certification signature block */}
          <div className="pt-6 border-t border-slate-200 text-xs flex justify-between items-end">
            <div className="text-slate-500">
              <p>ข้าพเจ้าขอรับรองว่า รายการที่แสดงไว้ข้างต้นนี้ถูกต้องครบถ้วนตามความเป็นจริงทุกประการ</p>
              <p className="mt-2 text-[10px]">บันทึกข้อมูลและคำนวณโดยระบบ OpSoft ERP (ISZLIB/PURSRC - APR410)</p>
            </div>
            <div className="text-center w-64">
              <div className="border-b border-dotted border-slate-400 pb-1 mb-1" />
              <p className="font-semibold text-slate-700">(กรรมการผู้จัดการ / ผู้มีอำนาจลงนาม)</p>
              <p className="text-[11px] text-slate-500">วันที่ยื่นแบบ: 15 กุมภาพันธ์ 2569</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
