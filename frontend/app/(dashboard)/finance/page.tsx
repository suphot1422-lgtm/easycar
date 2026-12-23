"use client"

import { useState, useEffect, useCallback } from "react"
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
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

interface FinanceCompany {
  code: string
  name: string
  branch?: string
  is_default?: boolean
}

export default function FinanceHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 15)
  const [companies, setCompanies] = useState<FinanceCompany[]>([])
  const [kpis, setKpis] = useState<any>(null)
  const [balanceSheet, setBalanceSheet] = useState<any>(null)
  const [incomeStatement, setIncomeStatement] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [period, setPeriod] = useState<number>(1)
  const [companyCode, setCompanyCode] = useState<string>("99")

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const res = await fetch("/api/v1/finance/companies")
        if (res.ok) {
          const list: FinanceCompany[] = await res.json()
          if (Array.isArray(list) && list.length > 0) {
            setCompanies(list)
            const def = list.find((c) => c.is_default) || list[0]
            if (def?.code) setCompanyCode(def.code)
          }
        }
      } catch {
        // Ignore transient company list error; handled in main fetch
      }
    }
    loadCompanies()
  }, [])

  const fetchFinanceData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [kpiRes, bsRes, isRes] = await Promise.all([
        fetch(`/api/v1/finance/kpis?company_code=${encodeURIComponent(companyCode)}&period=${period}`),
        fetch(`/api/v1/finance/balance-sheet?company_code=${encodeURIComponent(companyCode)}&period=${period}`),
        fetch(`/api/v1/finance/income-statement?company_code=${encodeURIComponent(companyCode)}&period=${period}`),
      ])

      if (!kpiRes.ok || !bsRes.ok || !isRes.ok) {
        throw new Error("ไม่สามารถโหลดข้อมูลสรุปฐานะการเงินได้ กรุณาลองใหม่อีกครั้ง")
      }

      setKpis(await kpiRes.json())
      setBalanceSheet(await bsRes.json())
      setIncomeStatement(await isRes.json())
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูลระบบรายงานการเงิน")
    } finally {
      setLoading(false)
    }
  }, [period, companyCode])

  useEffect(() => {
    fetchFinanceData()
  }, [fetchFinanceData])

  const totalPrograms = system?.categories.reduce((acc, c) => acc + c.items.length, 0) || 28

  return (
    <div className="p-5 space-y-4 max-w-7xl mx-auto">
      {/* Header Bar (Zero Action Buttons) */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-base shadow-sm">
            15
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {system?.name || "ระบบรายงานการเงิน"}
              </h1>
              {kpis?.is_balanced && (
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px] flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="h-3 w-3" /> งบดุลสมดุล 100%
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้างรายงานงบการเงินและการปิดบัญชี รวม 5 หมวดหมู่ ({totalPrograms} โปรแกรม)
            </p>
          </div>
        </div>
      </div>

      {/* Inline Horizontal Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {companies.length === 0 ? (
                <option value={companyCode}>บริษัท {companyCode}</option>
              ) : (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                    {c.branch ? ` (${c.branch})` : ""}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              งวดบัญชี
            </label>
            <select
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-mono font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  งวดที่ {m}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchFinanceData}
              disabled={loading}
              className="h-7 px-3 text-xs text-slate-700 border-slate-300 w-full md:w-auto"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรชข้อมูล
            </Button>
          </div>
        </div>

        {error && (
          <div className="mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* 4 Live Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-3.5 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">สินทรัพย์รวม</span>
            <Scale className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent className="px-4 pb-3.5">
            <div className="text-xl font-bold font-mono text-slate-900">
              {loading ? "..." : formatCurrency(kpis?.total_assets || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>หมวด 0, 2, 4</span>
              <span className="text-blue-600 font-semibold">ยอดเดบิต</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-3.5 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">หนี้สินและส่วนของผู้ถือหุ้น</span>
            <PieChart className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent className="px-4 pb-3.5">
            <div className="text-xl font-bold font-mono text-slate-900">
              {loading ? "..." : formatCurrency(kpis?.total_liabilities_and_equity || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>หนี้สิน: {loading ? "..." : formatCurrency(kpis?.total_liabilities || 0)}</span>
              <span className="text-purple-600 font-semibold">ยอดเครดิต</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-3.5 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">รายได้รวม</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="px-4 pb-3.5">
            <div className="text-xl font-bold font-mono text-emerald-700">
              {loading ? "..." : formatCurrency(kpis?.total_revenue || 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>หมวด 8 (รายได้)</span>
              <span className="text-emerald-600 font-semibold">100.00%</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
          <CardHeader className="pb-1 pt-3.5 px-4 flex flex-row items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">กำไรสุทธิ</span>
            <TrendingUp className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent className="px-4 pb-3.5">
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
            รายการโปรแกรมระบบรายงานการเงิน ({totalPrograms} โปรแกรม)
          </TabsTrigger>
          <TabsTrigger value="balance-sheet" className="text-xs font-semibold">
            งบแสดงฐานะการเงิน
          </TabsTrigger>
          <TabsTrigger value="income-statement" className="text-xs font-semibold">
            งบกำไรขาดทุน
          </TabsTrigger>
        </TabsList>

        <TabsContent value="programs" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {system?.categories.map((cat) => {
              const hasGroups = cat.items.some((i) => i.group)
              const groupNames: string[] = []
              if (hasGroups) {
                for (const item of cat.items) {
                  const g = item.group || "อื่นๆ"
                  if (!groupNames.includes(g)) groupNames.push(g)
                }
              }

              const renderItemLink = (item: (typeof cat.items)[number]) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="py-2 flex items-center justify-between text-xs text-slate-700 hover:text-rose-600 group transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-500 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                  <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </Link>
              )

              return (
                <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                  {cat.items.length === 1 ? (
                    <Link href={cat.items[0].href} className="block group">
                      <CardHeader className="pb-2.5 bg-slate-50/50 border-b border-slate-100 group-hover:bg-rose-50/60 transition-colors">
                        <CardTitle className="text-sm font-semibold text-slate-800 group-hover:text-rose-600 flex items-center justify-between gap-2 transition-colors">
                          <span className="flex items-center gap-2">
                            <Folder className="h-4 w-4 text-rose-500" />
                            {cat.name}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-rose-500 transition-colors shrink-0" />
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                          จำนวน {cat.items.length} โปรแกรม
                        </CardDescription>
                      </CardHeader>
                    </Link>
                  ) : (
                    <CardHeader className="pb-2.5 bg-slate-50/50 border-b border-slate-100">
                      <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                        <Folder className="h-4 w-4 text-rose-500" />
                        {cat.name}
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500">
                        จำนวน {cat.items.length} โปรแกรม
                      </CardDescription>
                    </CardHeader>
                  )}
                  <CardContent className="pt-2">
                    {hasGroups ? (
                      <div className="space-y-3">
                        {groupNames.map((grpName) => {
                          const grpItems = cat.items.filter(
                            (i) => (i.group || "อื่นๆ") === grpName
                          )
                          return (
                            <div key={grpName} className="space-y-0.5">
                              <div className="flex items-center justify-between pb-1 mb-0.5 border-b border-slate-200">
                                <span className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                                  <Folder className="h-3.5 w-3.5 text-rose-500" />
                                  {grpName}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {grpItems.length} โปรแกรม
                                </span>
                              </div>
                              <div className="divide-y divide-slate-100">
                                {grpItems.map(renderItemLink)}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {cat.items.map(renderItemLink)}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>

        <TabsContent value="balance-sheet">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-200 bg-slate-50/70 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-slate-900">
                  งบแสดงฐานะการเงิน
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  ณ สิ้นงวดที่ {period} บริษัท {companyCode} (เปรียบเทียบงวดก่อนหน้า)
                </CardDescription>
              </div>
              <Link href="/finance/fnr310c">
                <Button size="sm" variant="outline" className="h-7 text-xs border-slate-300">
                  ดูแบบเต็มจอ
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
                      <th className="py-2 px-3 text-right">ผลต่าง</th>
                      <th className="py-2 px-3 text-right">% เปลี่ยนแปลง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-slate-50 font-bold text-slate-900">
                      <td colSpan={5} className="py-1.5 px-3">
                        1. สินทรัพย์หมุนเวียน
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
                        <td className="py-1 px-3 text-right font-mono">{(i.percent_change || 0).toFixed(2)}%</td>
                      </tr>
                    ))}
                    <tr className="bg-blue-50/50 font-bold text-blue-900">
                      <td className="py-1.5 px-3 pl-6">รวมสินทรัพย์หมุนเวียน</td>
                      <td className="py-1.5 px-3 text-right font-mono">{formatCurrency(balanceSheet?.sections?.current_assets?.subtotal || 0)}</td>
                      <td colSpan={3}></td>
                    </tr>
                    <tr className="bg-blue-100/70 font-bold text-blue-950 border-t-2 border-b-2 border-blue-300">
                      <td className="py-2 px-3">รวมสินทรัพย์ทั้งสิ้น</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">{formatCurrency(balanceSheet?.sections?.total_assets || 0)}</td>
                      <td colSpan={3}></td>
                    </tr>
                    <tr className="bg-purple-100/70 font-bold text-purple-950 border-t-2 border-b-2 border-purple-300">
                      <td className="py-2 px-3">รวมหนี้สินและส่วนของผู้ถือหุ้นทั้งสิ้น</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">{formatCurrency(balanceSheet?.sections?.total_liabilities_and_equity || 0)}</td>
                      <td colSpan={3}></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="income-statement">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-200 bg-slate-50/70 pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-slate-900">
                  งบกำไรขาดทุน
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  สำหรับงวดสิ้นสุดงวดที่ {period} บริษัท {companyCode}
                </CardDescription>
              </div>
              <Link href="/finance/fnr320c">
                <Button size="sm" variant="outline" className="h-7 text-xs border-slate-300">
                  ดูแบบเต็มจอ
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
                      <td className="py-1.5 px-3">1. รายได้จากการขายและบริการ</td>
                      <td className="py-1.5 px-3 text-right font-mono text-emerald-700">
                        {formatCurrency(incomeStatement?.revenues?.total || 0)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono">100.00%</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 pl-6">2. ต้นทุนขายและบริการ</td>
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
                      <td className="py-2 px-3">กำไรขั้นต้น</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">
                        {formatCurrency(incomeStatement?.gross_profit || 0)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {incomeStatement?.gross_margin_percent?.toFixed(2) || "0.00"}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 pl-6">3. ค่าใช้จ่ายในการดำเนินงาน</td>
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
                      <td className="py-2 px-3">กำไรสุทธิสำหรับงวด</td>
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
