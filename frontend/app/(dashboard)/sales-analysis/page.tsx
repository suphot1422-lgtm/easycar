"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight, DollarSign, BarChart3, Building2, Package, RefreshCw, TrendingUp } from "lucide-react"

export default function System13SalesAnalysisPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 13)

  const [kpis, setKpis] = useState({
    total_revenue: 62246803.84,
    total_deals: 351,
    total_customers: 110,
    total_products: 42,
  })
  const [loadingKpis, setLoadingKpis] = useState(false)

  const fetchKpis = async () => {
    setLoadingKpis(true)
    try {
      const res = await fetch("/api/v1/sal/kpis")
      if (res.ok) {
        const data = await res.json()
        setKpis(data)
      }
    } catch (e) {
      console.error("Error fetching Sales KPIs:", e)
    } finally {
      setLoadingKpis(false)
    }
  }

  useEffect(() => {
    fetchKpis()
  }, [])

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400">
        ไม่พบข้อมูลระบบที่ 13 (ระบบวิเคราะห์ขาย)
      </div>
    )
  }

  const allItems = system.categories.find((c) => c.id === "sales_analysis-cat-1")?.items || []

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-indigo-950 text-indigo-300 font-mono font-bold flex items-center justify-center text-sm shadow-sm border border-indigo-800">
              13
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 leading-tight">
                  {system.name} (Sales Analysis System)
                </h1>
                <span className="text-xs px-2 py-0.5 rounded font-mono font-semibold bg-slate-100 text-slate-800 border border-slate-300 hidden sm:inline-flex">
                  99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                โครงสร้างระบบงาน AS/400 (ISZLIB/SALSRC - รวม 11 โปรแกรมวิเคราะห์การขายและสถิติ)
              </p>
            </div>
          </div>
          <button
            onClick={fetchKpis}
            disabled={loadingKpis}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingKpis ? "animate-spin" : ""}`} />
            <span>รีเฟรชข้อมูล</span>
          </button>
        </div>
      </div>

      {/* KPI / Live DB Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">ยอดขายรวมสุทธิ (BIKSV1)</div>
            <div className="text-base font-bold font-mono text-blue-700">
              ฿{kpis.total_revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">จำนวนการขายทั้งหมด (BIKSV1)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.total_deals.toLocaleString()} ใบ
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">จำนวนลูกค้าที่ซื้อ (BIKCM1)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.total_customers.toLocaleString()} ราย
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">จำนวนรุ่นสินค้าที่ขายได้ (BIKPM1)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.total_products.toLocaleString()} รุ่น
            </div>
          </div>
        </div>
      </div>

      {/* Program Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Reports Category */}
        <Card className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
            <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Folder className="h-4 w-4 text-indigo-600" />
              รายงานวิเคราะห์การขาย (Sales Reports)
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              จำนวน 10 โปรแกรมรายงาน
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3 divide-y divide-slate-100">
            {allItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-md transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-4 w-4 text-slate-400 group-hover:text-indigo-600" />
                  <div>
                    <div className="text-sm font-medium text-slate-800 group-hover:text-indigo-600">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {item.code}
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Inquiries & Special Analysis */}
        <Card className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
            <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              สอบถามข้อมูลและการวิเคราะห์ (Inquiry & Intelligence)
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              ระบบสืบค้นและวิเคราะห์หลายมิติ (AS/400 SAQ110S)
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3 divide-y divide-slate-100">
            <Link
              href="/sales-analysis/saq110c"
              className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-md transition-colors group"
            >
              <div className="flex items-center gap-3">
                <FileText className="h-4 w-4 text-emerald-500 group-hover:text-emerald-700" />
                <div>
                  <div className="text-sm font-medium text-slate-800 group-hover:text-emerald-700">
                    สอบถามข้อมูลระบบวิเคราะห์ขาย
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    SAQ110C (Inquiry Sales Analysis Information)
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/sales-analysis/sar290c"
              className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-md transition-colors group"
            >
              <div className="flex items-center gap-3">
                <FileText className="h-4 w-4 text-purple-500 group-hover:text-purple-700" />
                <div>
                  <div className="text-sm font-medium text-slate-800 group-hover:text-purple-700">
                    วิเคราะห์อันดับยอดขายสินค้าและส่วนแบ่งตลาด
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    SAR290C (Market Share & Ranking)
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-purple-700 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/sales-analysis/sar270c"
              className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-md transition-colors group"
            >
              <div className="flex items-center gap-3">
                <FileText className="h-4 w-4 text-blue-500 group-hover:text-blue-700" />
                <div>
                  <div className="text-sm font-medium text-slate-800 group-hover:text-blue-700">
                    วิเคราะห์ผลกำไรขาดทุนรายรุ่น (Gross Margin & GP%)
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    SAR270C (Profit Margin by Model)
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/sales-analysis/sar260c"
              className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-md transition-colors group"
            >
              <div className="flex items-center gap-3">
                <FileText className="h-4 w-4 text-amber-500 group-hover:text-amber-700" />
                <div>
                  <div className="text-sm font-medium text-slate-800 group-hover:text-amber-700">
                    ยอดขายสินค้าเปรียบเทียบกับเป้าหมาย (Budget Achievement)
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    SAR260C (BIKBG1 vs BIKSV1)
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-amber-700 group-hover:translate-x-0.5 transition-all" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
