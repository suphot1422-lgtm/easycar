"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight, UserCheck, ShieldCheck, CheckCircle2, FileSpreadsheet, RefreshCw } from "lucide-react"

export default function System12ArPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 12)

  const [kpis, setKpis] = useState({
    open_invoices: 292,
    open_balance: 39600618.49,
    total_invoices: 405,
    total_invoice_amount: 60514831.0,
    cheques_count: 159,
    cheques_amount: 22979265.74,
    receipts_count: 116,
    receipts_amount: 11477863.55,
  })
  const [loadingKpis, setLoadingKpis] = useState(false)

  const fetchKpis = async () => {
    setLoadingKpis(true)
    try {
      const res = await fetch("/api/v1/ar/kpis")
      if (res.ok) {
        const data = await res.json()
        setKpis(data)
      }
    } catch (e) {
      console.error("Error fetching AR KPIs:", e)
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
        ไม่พบข้อมูลระบบที่ 12 (ระบบลูกหนี้การค้า)
      </div>
    )
  }

  const totalPrograms = system.categories.reduce((acc, c) => acc + c.items.length, 0)

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-indigo-950 text-indigo-300 font-mono font-bold flex items-center justify-center text-sm shadow-sm border border-indigo-800">
              12
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 leading-tight">
                  {system.name} (Accounts Receivable System)
                </h1>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-800 rounded border border-slate-300 hidden sm:inline-flex">
                  99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                โครงสร้างระบบงาน AS/400 (ISZLIB/ARSRC - รวม {system.categories.length} หมวดหมู่, {totalPrograms} โปรแกรม)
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
          <div className="w-9 h-9 rounded-md bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">ลูกหนี้คงค้าง (BIKAM1)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.open_invoices.toLocaleString()} ใบ
            </div>
            <div className="text-[10px] text-rose-700 font-bold">
              ฿{kpis.open_balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">ใบแจ้งหนี้ทั้งหมด (BIKAM1)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.total_invoices.toLocaleString()} ใบ
            </div>
            <div className="text-[10px] text-blue-600 font-medium">
              ฿{kpis.total_invoice_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">ทะเบียนเช็ค (BIKRT2)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.cheques_count.toLocaleString()} ฉบับ
            </div>
            <div className="text-[10px] text-purple-600 font-medium">
              ฿{kpis.cheques_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">รับชำระเงิน (BIKAM2)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.receipts_count.toLocaleString()} รายการ
            </div>
            <div className="text-[10px] text-emerald-600 font-medium">
              ฿{kpis.receipts_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </div>

      {/* Program Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {system.categories.map((cat) => (
          <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Folder className="h-4 w-4 text-indigo-600" />
                {cat.name}
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                จำนวน {cat.items.length} รายการ
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 divide-y divide-slate-100">
              {cat.items.map((item) => (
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
        ))}
      </div>
    </div>
  )
}
