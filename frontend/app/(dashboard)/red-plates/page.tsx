"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight, Tag, ShieldCheck, CheckCircle2, FileSpreadsheet, RefreshCw } from "lucide-react"

export default function System11RedPlatesPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 11)

  const [kpis, setKpis] = useState({
    total_plates: 574,
    available_plates: 327,
    borrowed_plates: 247,
    total_deposit_value: 760817.0,
    deposit_receipts_count: 27,
    deposit_receipts_amount: 81000.0,
    advance_refunds_count: 32,
    advance_refunds_amount: 95792.0,
    cheques_count: 37,
    cheques_amount: 111000.0,
  })
  const [loadingKpis, setLoadingKpis] = useState(false)

  const fetchKpis = async () => {
    setLoadingKpis(true)
    try {
      const res = await fetch("/api/v1/red-plates/kpis")
      if (res.ok) {
        const data = await res.json()
        setKpis(data)
      }
    } catch (e) {
      console.error("Error fetching red-plates KPIs:", e)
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
        ไม่พบข้อมูลระบบที่ 11 (ระบบป้ายแดง)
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
            <span className="w-8 h-8 rounded-lg bg-rose-950 text-rose-300 font-mono font-bold flex items-center justify-center text-sm shadow-sm border border-rose-800">
              11
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900 leading-tight">
                {system.name} (Red Plates Management System)
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                  99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
                </span>
                <span className="text-xs text-slate-500">
                  โครงสร้างระบบงาน AS/400 (ISZLIB/REDSRC - รวม {system.categories.length} หมวดหมู่, {totalPrograms} โปรแกรม)
                </span>
              </div>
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
            <Tag className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">ทะเบียนป้ายแดง (BIKRM1)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.total_plates.toLocaleString()} ป้าย
            </div>
            <div className="text-[10px] text-emerald-600 font-medium">
              ว่าง {kpis.available_plates} / ยืม {kpis.borrowed_plates}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">รับเงินมัดจำ (BIKYM4)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.deposit_receipts_count} รายการ
            </div>
            <div className="text-[10px] text-blue-600 font-medium">
              ฿{kpis.deposit_receipts_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">เคลื่อนไหวเงินมัดจำ (BIKYM5)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.advance_refunds_count} รายการ
            </div>
            <div className="text-[10px] text-amber-600 font-medium">
              ฿{kpis.advance_refunds_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">เช็คหักบัญชี (BIKRT7)</div>
            <div className="text-base font-bold font-mono text-slate-900">
              {kpis.cheques_count} ฉบับ
            </div>
            <div className="text-[10px] text-purple-600 font-medium">
              ฿{kpis.cheques_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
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
                <Folder className="h-4 w-4 text-rose-600" />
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
                    <FileText className="h-4 w-4 text-slate-400 group-hover:text-rose-600" />
                    <div>
                      <div className="text-sm font-medium text-slate-800 group-hover:text-rose-600">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {item.code}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-rose-600 group-hover:translate-x-0.5 transition-all" />
                </Link>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
