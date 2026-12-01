"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Folder,
  FileText,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Receipt,
  FileCheck,
  Scale,
  RefreshCw,
  Search,
  ExternalLink,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function System17TaxHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 17)
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [kpis, setKpis] = useState<any>(null)
  const [loadingKpis, setLoadingKpis] = useState(true)
  const [previewTab, setPreviewTab] = useState<"input" | "output" | "wht">("input")
  const [previewData, setPreviewData] = useState<any[]>([])
  const [loadingPreview, setLoadingPreview] = useState(false)

  // Fetch KPIs
  const fetchKpis = async () => {
    setLoadingKpis(true)
    try {
      const res = await fetch(`/api/v1/tax/kpis?company_code=${companyCode}`)
      if (res.ok) {
        const json = await res.json()
        setKpis(json.kpis)
      }
    } catch {
      // fallback
    } finally {
      setLoadingKpis(false)
    }
  }

  // Fetch Preview Data
  const fetchPreview = async () => {
    setLoadingPreview(true)
    try {
      let endpoint = "/api/v1/tax/input-tax"
      if (previewTab === "output") endpoint = "/api/v1/tax/output-tax"
      if (previewTab === "wht") endpoint = "/api/v1/tax/withholding"

      const res = await fetch(`${endpoint}?company_code=${companyCode}&limit=8`)
      if (res.ok) {
        const json = await res.json()
        setPreviewData(json.items || [])
      }
    } catch {
      setPreviewData([])
    } finally {
      setLoadingPreview(false)
    }
  }

  useEffect(() => {
    fetchKpis()
  }, [companyCode])

  useEffect(() => {
    fetchPreview()
  }, [companyCode, previewTab])

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400">
        ไม่พบข้อมูลระบบที่ 17
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-base shadow-sm">
            17
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {system.name} (Tax Accounting)
              </h1>
              <Badge variant="outline" className="text-xs text-rose-600 border-rose-300 bg-rose-50/50">
                AS/400 PURSRC / CUSSRC / DAYSRC
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบภาษีมูลค่าเพิ่ม (ภ.พ.30, ภาษีซื้อ, ภาษีขาย) และภาษีเงินได้หัก ณ ที่จ่าย (ภ.ง.ด. 1, 3, 53)
            </p>
          </div>
        </div>

        {/* Company Filter Selector */}
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1.5 rounded-lg shadow-xs">
          <span className="text-xs text-slate-500 font-medium px-2">บริษัท:</span>
          <select
            value={companyCode}
            onChange={(e) => setCompanyCode(e.target.value)}
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1 text-slate-800 dark:text-slate-200 focus:outline-hidden cursor-pointer"
          >
            <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
            <option value="77">77 — บจก. รวมถาวรพาณิชย์</option>
            <option value="ALL">ทุกบริษัท (ALL)</option>
          </select>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              fetchKpis()
              fetchPreview()
            }}
            className="h-7 w-7 p-0 text-slate-400 hover:text-slate-700"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", (loadingKpis || loadingPreview) && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Input Tax */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              ภาษีซื้อรวม (Input VAT)
            </CardTitle>
            <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50">
              <TrendingDown className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
              {loadingKpis ? "..." : `฿${formatCurrency(kpis?.input_tax?.vat_amount || 0)}`}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
              <span>จำนวน {kpis?.input_tax?.count || 0} ใบ</span>
              <span className="text-slate-400 font-mono">BIKPV1</span>
            </div>
          </CardContent>
        </Card>

        {/* Output Tax */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              ภาษีขายรวม (Output VAT)
            </CardTitle>
            <span className="p-2 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/50">
              <TrendingUp className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
              {loadingKpis ? "..." : `฿${formatCurrency(kpis?.output_tax?.vat_amount || 0)}`}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
              <span>จำนวน {kpis?.output_tax?.count || 0} ใบ</span>
              <span className="text-slate-400 font-mono">BIKRT9</span>
            </div>
          </CardContent>
        </Card>

        {/* Net VAT (PP.30) */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              ภาษีสุทธิ (Net VAT ภ.พ.30)
            </CardTitle>
            <span className="p-2 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50">
              <Scale className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className={cn(
              "text-xl font-bold font-mono",
              (kpis?.net_tax?.net_amount || 0) > 0 ? "text-rose-600" : "text-emerald-600"
            )}>
              {loadingKpis ? "..." : `฿${formatCurrency(Math.abs(kpis?.net_tax?.net_amount || 0))}`}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
              <span>{kpis?.net_tax?.status === "PAYABLE" ? "ต้องชำระเพิ่ม" : "ชำระเกิน (เครดิตยกไป)"}</span>
              <Badge variant="outline" className="text-[10px] py-0 px-1 border-blue-200 text-blue-700 bg-blue-50/50">
                APR410C
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Withholding Tax */}
        <Card className="border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              ภาษีหัก ณ ที่จ่าย (WHT)
            </CardTitle>
            <span className="p-2 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50">
              <Receipt className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100">
              {loadingKpis ? "..." : `฿${formatCurrency(kpis?.withholding_tax?.wht_amount || 0)}`}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
              <span>จำนวน {kpis?.withholding_tax?.count || 0} รายการ</span>
              <span className="text-slate-400 font-mono">BIKPV2</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Program Categories (13 Programs) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {system.categories.map((cat) => (
          <Card key={cat.id} className="border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/60 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Folder className="h-4 w-4 text-rose-500" />
                  {cat.name}
                </span>
                <Badge variant="secondary" className="text-[10px] font-mono">
                  {cat.items.length} โปรแกรม
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                ฟังก์ชันงานภาษีตามมาตรฐาน AS/400
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3">
              {cat.items.some((i) => i.group) ? (
                <div className="space-y-3">
                  {Array.from(new Set(cat.items.map((i) => i.group || "อื่นๆ"))).map((grpName) => {
                    const grpItems = cat.items.filter((i) => (i.group || "อื่นๆ") === grpName)
                    return (
                      <div key={grpName}>
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wide mb-1 pb-1 border-b border-slate-100 dark:border-slate-800">
                          <Folder className="h-3 w-3" />
                          <span>{grpName}</span>
                          <span className="text-[10px] font-normal text-slate-400">({grpItems.length})</span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/60 pl-1">
                          {grpItems.map((item) => (
                            <Link
                              key={item.id}
                              href={item.href}
                              className="py-2 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 group transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0 pr-2">
                                <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-500 shrink-0" />
                                <span className="truncate font-medium">{item.label}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.code && (
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 group-hover:border-rose-300 group-hover:bg-rose-50 group-hover:text-rose-700">
                                    {item.code}
                                  </span>
                                )}
                                <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {cat.items.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="py-2.5 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 group transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-500 shrink-0" />
                        <span className="truncate font-medium">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.code && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 group-hover:border-rose-300 group-hover:bg-rose-50 group-hover:text-rose-700">
                            {item.code}
                          </span>
                        )}
                        <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Live Preview Table */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
        <CardHeader className="p-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
          <div className="flex items-center gap-3">
            <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-200">
              ตัวอย่างข้อมูลภาษีล่าสุด (Live Database iszdta)
            </CardTitle>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setPreviewTab("input")}
                className={cn(
                  "px-2.5 py-1 rounded font-medium transition-colors",
                  previewTab === "input"
                    ? "bg-white dark:bg-slate-900 text-rose-600 shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                ภาษีซื้อ (BIKPV1)
              </button>
              <button
                onClick={() => setPreviewTab("output")}
                className={cn(
                  "px-2.5 py-1 rounded font-medium transition-colors",
                  previewTab === "output"
                    ? "bg-white dark:bg-slate-900 text-rose-600 shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                ภาษีขาย (BIKRT9)
              </button>
              <button
                onClick={() => setPreviewTab("wht")}
                className={cn(
                  "px-2.5 py-1 rounded font-medium transition-colors",
                  previewTab === "wht"
                    ? "bg-white dark:bg-slate-900 text-rose-600 shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                หัก ณ ที่จ่าย (BIKPV2)
              </button>
            </div>
          </div>

          <Link
            href={
              previewTab === "input"
                ? "/tax/apr420c"
                : previewTab === "output"
                ? "/tax/arr420c"
                : "/tax/apr450c"
            }
            className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 font-medium"
          >
            เปิดดูรายงานฉบับเต็ม <ExternalLink className="h-3 w-3" />
          </Link>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
              <tr>
                <th className="py-2 px-3 text-left">เลขที่ใบกำกับ/เอกสาร</th>
                <th className="py-2 px-3 text-left">วันที่</th>
                <th className="py-2 px-3 text-left">ชื่อคู่ค้า / ลูกค้า</th>
                <th className="py-2 px-3 text-left">เลขประจำตัวผู้เสียภาษี</th>
                <th className="py-2 px-3 text-right">มูลค่าฐานภาษี</th>
                <th className="py-2 px-3 text-right">จำนวนภาษี</th>
                <th className="py-2 px-3 text-center">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
              {loadingPreview ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-rose-500" />
                    กำลังดึงข้อมูล...
                  </td>
                </tr>
              ) : previewData.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    ไม่พบข้อมูล
                  </td>
                </tr>
              ) : (
                previewData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 text-red-700 dark:text-red-400 font-bold">
                      {row.tax_invoice_no || row.cert_no || "-"}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.tax_date || row.cert_date || "-"}</td>
                    <td className="py-2 px-3 font-sans text-slate-800 dark:text-slate-200">
                      {row.vendor_name || row.customer_name || "-"}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.tax_id || "-"}</td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      ฿{formatCurrency(row.base_amount || 0)}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-rose-600">
                      ฿{formatCurrency(row.vat_amount || row.wht_amount || 0)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <Badge variant="outline" className="text-[10px] py-0 px-1 border-emerald-300 text-emerald-700 bg-emerald-50">
                        {row.status || "ACTIVE"}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
