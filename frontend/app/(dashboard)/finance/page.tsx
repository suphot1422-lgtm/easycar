"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Folder,
  FileText,
  ArrowRight,
  TrendingUp,
  DollarSign,
  PieChart,
  Scale,
  CheckCircle2,
  RefreshCw,
  FileSpreadsheet,
  Calculator,
  Calendar,
  Lock,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export default function FinanceHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 15)
  const [kpis, setKpis] = useState<any>(null)
  const [balanceSheet, setBalanceSheet] = useState<any>(null)
  const [incomeStatement, setIncomeStatement] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<number>(1)
  const [companyCode, setCompanyCode] = useState<string>("99")

  const fetchFinanceData = async () => {
    setLoading(true)
    try {
      const [kpiRes, bsRes, isRes] = await Promise.all([
        fetch(`/api/v1/finance/kpis?company_code=${companyCode}&period=${period}`),
        fetch(`/api/v1/finance/balance-sheet?company_code=${companyCode}&period=${period}`),
        fetch(`/api/v1/finance/income-statement?company_code=${companyCode}&period=${period}`),
      ])

      if (kpiRes.ok) setKpis(await kpiRes.json())
      if (bsRes.ok) setBalanceSheet(await bsRes.json())
      if (isRes.ok) setIncomeStatement(await isRes.json())
    } catch (err) {
      console.error("Failed to load finance data:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchFinanceData()
  }, [period, companyCode])

  const totalPrograms = system?.categories.reduce((acc, c) => acc + c.items.length, 0) || 28

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Bar */}
      <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-lg shadow-sm">
            15
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 leading-tight">
                {system?.name || "ระบบการเงินและรายงานงบการเงิน"}
              </h1>
              <Badge className="bg-rose-100 text-rose-800 border-rose-300 font-mono text-[11px]">
                FNSRC / GLSRC
              </Badge>
              {kpis?.is_balanced && (
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px] flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="h-3 w-3" /> งบดุลสมดุล 100%
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้างรายงานงบการเงินและการปิดบัญชี AS/400 (รวม 5 หมวดหมู่, {totalPrograms} โปรแกรม) • แหล่งข้อมูล: GSKTYY, GSKAC1, GSKORG
            </p>
          </div>
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-500 font-medium">บริษัท:</span>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded px-2.5 bg-white font-medium shadow-sm"
            >
              <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</option>
              <option value="77">77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก.</option>
              <option value="88">88 — บัญชีผู้บริหาร</option>
              <option value="11">11 — บริษัท เอ.ที.พร็อพเพอตี้ แลนด์ จำกัด</option>
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-xs text-slate-500 font-medium">งวด:</span>
            <select
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="h-8 text-xs border border-slate-300 rounded px-2 bg-white font-mono font-semibold shadow-sm"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  งวดที่ {m}
                </option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchFinanceData}
            disabled={loading}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-600", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>
      </div>

      {/* 4 Live Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Assets */}
        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-4 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">สินทรัพย์รวม (Total Assets)</span>
            <Scale className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono text-slate-900">
              {loading ? "..." : formatCurrency(kpis?.total_assets || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>กลุ่ม 0, 2, 4 (GSKTYY)</span>
              <span className="text-blue-600 font-semibold font-mono">DR</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Total Liabilities & Equity */}
        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-4 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">หนี้สิน + ทุน (Liab. & Equity)</span>
            <PieChart className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono text-slate-900">
              {loading ? "..." : formatCurrency(kpis?.total_liabilities_and_equity || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>หนี้: {loading ? "..." : formatCurrency(kpis?.total_liabilities || 0)}</span>
              <span className="text-purple-600 font-semibold font-mono">CR</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Total Revenues */}
        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-4 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">รายได้รวม (Total Revenues)</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono text-emerald-700">
              {loading ? "..." : formatCurrency(kpis?.total_revenue || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>กลุ่ม 8 (Revenues)</span>
              <span className="text-emerald-600 font-semibold">100.00%</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Net Profit */}
        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-4 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">กำไรสุทธิ (Net Profit)</span>
            <TrendingUp className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-xl font-bold font-mono text-rose-700">
              {loading ? "..." : formatCurrency(kpis?.net_profit || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>อัตรากำไรสุทธิ</span>
              <span className="text-rose-600 font-semibold font-mono">
                {kpis?.total_revenue ? ((kpis.net_profit / kpis.total_revenue) * 100).toFixed(2) : "0.00"}%
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs Area */}
      <Tabs defaultValue="programs" className="space-y-4">
        <TabsList className="bg-slate-100 p-1 border border-slate-200">
          <TabsTrigger value="programs" className="text-xs font-semibold">
            รายการโปรแกรม AS/400 ({totalPrograms} โปรแกรม)
          </TabsTrigger>
          <TabsTrigger value="balance-sheet" className="text-xs font-semibold">
            งบแสดงฐานะการเงิน (Balance Sheet)
          </TabsTrigger>
          <TabsTrigger value="income-statement" className="text-xs font-semibold">
            งบกำไรขาดทุน (Income Statement)
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: All 5 Program Categories */}
        <TabsContent value="programs" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {system?.categories.map((cat) => (
              <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
                  <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <Folder className="h-4 w-4 text-rose-500" />
                    {cat.name}
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    จำนวน {cat.items.length} โปรแกรม
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-3 divide-y divide-slate-100">
                  {cat.items.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="py-2 flex items-center justify-between text-xs text-slate-700 hover:text-rose-600 group transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-500 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.code && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 group-hover:border-rose-300 group-hover:bg-rose-50 group-hover:text-rose-700">
                            {item.code}
                          </span>
                        )}
                        <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 2: Balance Sheet Preview */}
        <TabsContent value="balance-sheet">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-200 bg-slate-50/70 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-slate-900">
                  งบแสดงฐานะการเงิน (Balance Sheet Statement)
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  ณ สิ้นงวดที่ {period} บริษัท {companyCode} (เปรียบเทียบงวดก่อนหน้า)
                </CardDescription>
              </div>
              <Link href="/finance/fnr310c">
                <Button size="sm" variant="outline" className="h-7 text-xs border-slate-300">
                  ดูแบบเต็มจอ (FNR310C)
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-left">รายการ / รหัสบัญชี</th>
                      <th className="py-2 px-3 text-right">งวดปัจจุบัน</th>
                      <th className="py-2 px-3 text-right">งวดก่อนหน้า</th>
                      <th className="py-2 px-3 text-right">ผลต่าง (Variance)</th>
                      <th className="py-2 px-3 text-right">% เปลี่ยนแปลง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {/* Section 1: Current Assets */}
                    <tr className="bg-slate-50 font-bold text-slate-900">
                      <td colSpan={5} className="py-1.5 px-3">
                        1. สินทรัพย์หมุนเวียน (Current Assets)
                      </td>
                    </tr>
                    {balanceSheet?.sections?.current_assets?.items?.slice(0, 5).map((i: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-1 px-3 pl-6 font-mono text-slate-700">
                          <span className="font-bold text-red-700 mr-2">{i.account_code}</span>
                          {i.account_name}
                        </td>
                        <td className="py-1 px-3 text-right font-mono font-medium">{formatCurrency(i.current_amount)}</td>
                        <td className="py-1 px-3 text-right font-mono text-slate-500">{formatCurrency(i.previous_amount)}</td>
                        <td className="py-1 px-3 text-right font-mono">{formatCurrency(i.variance)}</td>
                        <td className="py-1 px-3 text-right font-mono">{i.percent_change.toFixed(2)}%</td>
                      </tr>
                    ))}
                    <tr className="bg-blue-50/50 font-bold text-blue-900">
                      <td className="py-1.5 px-3 pl-6">รวมสินทรัพย์หมุนเวียน</td>
                      <td className="py-1.5 px-3 text-right font-mono">{formatCurrency(balanceSheet?.sections?.current_assets?.subtotal || 0)}</td>
                      <td colSpan={3}></td>
                    </tr>

                    {/* Total Assets */}
                    <tr className="bg-blue-100/70 font-bold text-blue-950 border-t-2 border-b-2 border-blue-300">
                      <td className="py-2 px-3">รวมสินทรัพย์ทั้งสิ้น (TOTAL ASSETS)</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">{formatCurrency(balanceSheet?.sections?.total_assets || 0)}</td>
                      <td colSpan={3}></td>
                    </tr>

                    {/* Total Liab & Equity */}
                    <tr className="bg-purple-100/70 font-bold text-purple-950 border-t-2 border-b-2 border-purple-300">
                      <td className="py-2 px-3">รวมหนี้สินและส่วนของผู้ถือหุ้น (TOTAL LIAB. & EQUITY)</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">{formatCurrency(balanceSheet?.sections?.total_liabilities_and_equity || 0)}</td>
                      <td colSpan={3}></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Income Statement Preview */}
        <TabsContent value="income-statement">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-200 bg-slate-50/70 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-slate-900">
                  งบกำไรขาดทุน (Income Statement)
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  สำหรับงวดสิ้นสุดงวดที่ {period} บริษัท {companyCode}
                </CardDescription>
              </div>
              <Link href="/finance/fnr320c">
                <Button size="sm" variant="outline" className="h-7 text-xs border-slate-300">
                  ดูแบบเต็มจอ (FNR320C)
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-left">รายการ</th>
                      <th className="py-2 px-3 text-right">งวดปัจจุบัน</th>
                      <th className="py-2 px-3 text-right">% รายได้</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    <tr className="bg-slate-50 font-bold">
                      <td className="py-1.5 px-3">1. รายได้จากการขายและบริการ (Total Revenues)</td>
                      <td className="py-1.5 px-3 text-right font-mono text-emerald-700">
                        {formatCurrency(incomeStatement?.revenues?.total || 0)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono">100.00%</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 pl-6">2. ต้นทุนขายและบริการ (Cost of Goods Sold)</td>
                      <td className="py-1.5 px-3 text-right font-mono text-slate-700">
                        {formatCurrency(incomeStatement?.cost_of_sales?.total || 0)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono">
                        {incomeStatement?.revenues?.total
                          ? ((incomeStatement.cost_of_sales.total / incomeStatement.revenues.total) * 100).toFixed(2)
                          : "0.00"}%
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/70 font-bold text-emerald-950 border-t border-b border-emerald-200">
                      <td className="py-2 px-3">กำไรขั้นต้น (GROSS PROFIT)</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">
                        {formatCurrency(incomeStatement?.gross_profit || 0)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {incomeStatement?.gross_margin_percent?.toFixed(2) || "0.00"}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 pl-6">3. ค่าใช้จ่ายในการดำเนินงาน (Operating Expenses)</td>
                      <td className="py-1.5 px-3 text-right font-mono text-slate-700">
                        {formatCurrency(incomeStatement?.operating_expenses?.total || 0)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono">
                        {incomeStatement?.revenues?.total
                          ? ((incomeStatement.operating_expenses.total / incomeStatement.revenues.total) * 100).toFixed(2)
                          : "0.00"}%
                      </td>
                    </tr>
                    <tr className="bg-rose-100/70 font-bold text-rose-950 border-t-2 border-b-2 border-rose-300">
                      <td className="py-2 px-3">กำไรสุทธิสำหรับงวด (NET PROFIT)</td>
                      <td className="py-2 px-3 text-right font-mono text-base text-rose-700">
                        {formatCurrency(incomeStatement?.net_profit || 0)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-sm">
                        {incomeStatement?.net_profit_margin_percent?.toFixed(2) || "0.00"}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
