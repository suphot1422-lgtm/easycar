"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  ArrowLeft,
  Printer,
  RefreshCw,
  Building2,
  Calendar,
  LogOut,
  FileCheck,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

function printElementContent(elementId: string, title: string) {
  const content = document.getElementById(elementId)
  if (!content) return

  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.right = "0"
  iframe.style.bottom = "0"
  iframe.style.width = "0"
  iframe.style.height = "0"
  iframe.style.border = "0"
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) return

  doc.open()
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${title}</title>
        <meta charset="utf-8" />
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Sarabun:wght@300;400;500;600;700&display=swap" rel="stylesheet">
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm 10mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            margin: 0;
            padding: 4px;
            font-family: 'Sarabun', 'JetBrains Mono', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 11px;
            color: #0f172a;
            background: #ffffff;
            line-height: 1.35;
          }
          .font-mono { font-family: 'JetBrains Mono', monospace; }
          table { border-collapse: collapse; width: 100%; margin-top: 6px; margin-bottom: 6px; font-size: 11px; }
          th, td { border: 1px solid #cbd5e1; padding: 5px 8px; }
          th { background-color: #f8fafc; font-weight: 600; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .text-left { text-align: left; }
          .font-bold { font-weight: bold; }
          .border { border: 1px solid #cbd5e1; }
          .p-4 { padding: 16px; }
          .bg-slate-50 { background-color: #f8fafc; }
          @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        ${content.innerHTML}
      </body>
    </html>
  `)
  doc.close()

  setTimeout(() => {
    iframe.contentWindow?.focus()
    iframe.contentWindow?.print()
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe)
      }
    }, 2000)
  }, 400)
}

export default function APR410CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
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

  // AS/400 Keyboard Shortcuts: F3 Exit, F5 Refresh
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, companyCode, month])

  const f = data || {}

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Header มาตรฐานกลาง (ภาษาไทยสะอาด ไม่มีปุ่มบนหัวหน้าจอ) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <FileCheck className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              แบบฟอร์มยื่นภาษีซื้อ (ภ.พ. 30)
            </h1>
            <p className="text-[11px] text-slate-500">
              เดือนภาษี {month} · ยอดภาษีขาย {formatCurrency(f.sales_vat || 0)} บาท · ยอดภาษีซื้อ {formatCurrency(f.purchase_vat || 0)} บาท
            </p>
          </div>
        </div>
      </div>

      {/* Inline Criteria Bar */}
      <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-4 py-2 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-3.5 w-3.5 text-slate-400" />
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">บริษัท</label>
          <select
            value={companyCode}
            onChange={(e) => setCompanyCode(e.target.value)}
            className="h-7 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
          >
            <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
            <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">เดือนภาษี</label>
          <input
            type="text"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            maxLength={5}
            className="h-7 w-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 text-center font-mono font-bold text-xs"
          />
        </div>
      </div>

      {/* Main ภ.พ.30 Printable Document Container */}
      <div className="flex-1 overflow-auto p-4 md:p-6 flex justify-center bg-slate-200/60 dark:bg-slate-950">
        <div
          id="printable-pp30-form"
          className="bg-white text-slate-900 border border-slate-300 rounded-lg p-6 shadow-md max-w-4xl w-full space-y-5 text-xs"
        >
          {/* Official Document Header */}
          <div className="border-b-2 border-slate-800 pb-3 text-center relative">
            <div className="absolute left-0 top-0 text-left">
              <span className="font-bold text-lg font-mono text-rose-800 border-2 border-rose-800 px-2.5 py-0.5 rounded">
                ภ.พ. 30
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              แบบแสดงรายการภาษีมูลค่าเพิ่ม ตามประมวลรัษฎากร
            </h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              สำหรับผู้ประกอบการจดทะเบียนภาษีมูลค่าเพิ่มที่คำนวณภาษีโดยหักภาษีขายด้วยภาษีซื้อ
            </p>
            <div className="mt-2.5 flex items-center justify-center gap-6 text-xs text-slate-700">
              <span>
                เดือนภาษี: <strong className="font-mono text-sm">{month}</strong>
              </span>
              <span>
                ปี พ.ศ.: <strong className="font-mono text-sm">2569</strong>
              </span>
              <span>
                สถานะ: <Badge className="bg-emerald-600 text-white text-[10px]">ยื่นปกติ</Badge>
              </span>
            </div>
          </div>

          {/* Taxpayer Information */}
          <div className="bg-slate-50 p-3 rounded border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between">
              <span>
                ชื่อผู้ประกอบการ:{" "}
                <strong className="text-slate-900 font-bold">
                  {companyCode === "99" ? "บริษัท ระยองอีซูซุเซลส์ จำกัด" : "บริษัท รวมถาวรพาณิชย์ จำกัด"}
                </strong>
              </span>
              <span>
                เลขประจำตัวผู้เสียภาษี:{" "}
                <strong className="font-mono text-xs text-red-700 font-bold">
                  {companyCode === "99" ? "0215536000155" : "0105530004281"}
                </strong>
              </span>
            </div>
            <div className="flex justify-between text-slate-600 text-[11px]">
              <span>สถานประกอบการ: 99 หมู่ 1 ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง (สาขา 00000 สำนักงานใหญ่)</span>
              <span>โทรศัพท์: 038-611-199</span>
            </div>
          </div>

          {/* Form Rows 1 to 11 */}
          <div className="border border-slate-300 rounded overflow-hidden text-xs">
            <table className="w-full">
              <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold">
                <tr>
                  <th className="py-1.5 px-3 text-left w-2/3">รายการคำนวณภาษี (ภ.พ. 30)</th>
                  <th className="py-1.5 px-3 text-right w-1/3">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                {/* Part 1: Sales */}
                <tr className="bg-slate-50">
                  <td colSpan={2} className="py-1 px-3 font-sans font-bold text-slate-700">
                    ส่วนที่ 1: การคำนวณภาษีขาย
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans">1. ยอดขายเดือนนี้ทั้งสิ้น (Total Sales)</td>
                  <td className="py-1.5 px-3 text-right">฿{formatCurrency(f.line_1_total_sales || 0)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans text-slate-600 pl-6">
                    2. หัก ยอดขายที่เสียภาษีในอัตราร้อยละ 0 (ถ้ามี)
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-500">฿0.00</td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans text-slate-600 pl-6">
                    3. หัก ยอดขายที่ได้รับการยกเว้นภาษีมูลค่าเพิ่ม (ถ้ามี)
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-500">฿0.00</td>
                </tr>
                <tr className="bg-slate-50/40 font-semibold">
                  <td className="py-1.5 px-3 font-sans">4. ยอดขายที่ต้องเสียภาษี (ข้อ 1. หัก ข้อ 2. และ ข้อ 3.)</td>
                  <td className="py-1.5 px-3 text-right text-slate-900">฿{formatCurrency(f.line_4_taxable_sales || 0)}</td>
                </tr>
                <tr className="bg-rose-50/50 font-bold">
                  <td className="py-1.5 px-3 font-sans text-rose-800">5. ภาษีขายเดือนนี้ (ร้อยละ 7 ของข้อ 4.)</td>
                  <td className="py-1.5 px-3 text-right text-rose-700">฿{formatCurrency(f.line_5_output_tax || 0)}</td>
                </tr>

                {/* Part 2: Purchases */}
                <tr className="bg-slate-50">
                  <td colSpan={2} className="py-1 px-3 font-sans font-bold text-slate-700">
                    ส่วนที่ 2: การคำนวณภาษีซื้อ
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans">6. ยอดซื้อที่มีสิทธินำภาษีซื้อมาหัก (Taxable Purchases)</td>
                  <td className="py-1.5 px-3 text-right">฿{formatCurrency(f.line_6_taxable_purchases || 0)}</td>
                </tr>
                <tr className="bg-amber-50/50 font-bold">
                  <td className="py-1.5 px-3 font-sans text-amber-900">7. ภาษีซื้อเดือนนี้ที่มีสิทธินำมาหัก (Input Tax)</td>
                  <td className="py-1.5 px-3 text-right text-amber-700">฿{formatCurrency(f.line_7_input_tax || 0)}</td>
                </tr>

                {/* Part 3: Net Tax */}
                <tr className="bg-slate-50">
                  <td colSpan={2} className="py-1 px-3 font-sans font-bold text-slate-700">
                    ส่วนที่ 3: สรุปภาษีที่ต้องชำระหรือภาษีชำระเกิน
                  </td>
                </tr>
                <tr className={cn(f.line_8_net_tax > 0 ? "bg-rose-100/40" : "bg-emerald-100/40")}>
                  <td className="py-1.5 px-3 font-sans font-bold">
                    8. ภาษีมูลค่าเพิ่มสุทธิ (ข้อ 5. หัก ข้อ 7.)
                  </td>
                  <td className="py-1.5 px-3 text-right font-bold text-sm">
                    <span className={f.line_8_net_tax > 0 ? "text-rose-700" : "text-emerald-700"}>
                      ฿{formatCurrency(f.line_8_net_tax || 0)}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 px-3 font-sans text-slate-600 pl-6">
                    9. ภาษีชำระเกินยกมาจากเดือนก่อน (Credit Brought Forward)
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-500">
                    ฿{formatCurrency(f.line_9_credit_brought_forward || 0)}
                  </td>
                </tr>
                <tr className="bg-slate-100 font-bold">
                  <td className="py-2 px-3 font-sans text-slate-900">
                    10. ภาษีที่ต้องชำระเดือนนี้ (ถ้าข้อ 8. มากกว่า ข้อ 9.)
                  </td>
                  <td className="py-2 px-3 text-right text-rose-700 text-sm">
                    ฿{formatCurrency(f.line_10_tax_payable || 0)}
                  </td>
                </tr>
                <tr className="bg-emerald-50 font-bold">
                  <td className="py-2 px-3 font-sans text-emerald-900">
                    11. ภาษีชำระเกิน/ขอคืน (ถ้าข้อ 9. มากกว่า ข้อ 8.)
                  </td>
                  <td className="py-2 px-3 text-right text-emerald-800 text-sm">
                    ฿{formatCurrency(f.line_11_tax_refundable || 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 text-center pt-3 border-t border-slate-300 text-[11px] text-slate-600">
            <div>
              <div className="h-10 border-b border-dashed border-slate-400 mx-8 mb-1"></div>
              <p>ลงชื่อ ................................................................ ผู้มีอำนาจลงนาม</p>
              <p className="text-[10px] text-slate-400">วันที่ {new Date().toLocaleDateString("th-TH")}</p>
            </div>
            <div>
              <div className="h-10 border-b border-dashed border-slate-400 mx-8 mb-1"></div>
              <p>ลงชื่อ ................................................................ สมุห์บัญชี / เจ้าหน้าที่</p>
              <p className="text-[10px] text-slate-400">ตราประทับนิติบุคคล (ถ้ามี)</p>
            </div>
          </div>
        </div>
      </div>

      {/* APM120 Gold Standard Single-Line Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0 text-xs select-none">
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-400">
          <span>
            บริษัท: <strong className="text-slate-900 dark:text-slate-100 font-medium">99 — บ.ระยองอีซูซุเซลส์ จก.</strong>
          </span>
          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
          <span>
            ยอดภาษีสุทธิ:{" "}
            <strong className={cn("font-mono font-bold", f.line_8_net_tax > 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400")}>
              ฿{formatCurrency(f.line_8_net_tax || 0)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300"
            onClick={() => printElementContent("printable-pp30-form", `PP30_Return_${month.replace("/", "_")}`)}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์แบบ ภ.พ.30
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/tax")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
