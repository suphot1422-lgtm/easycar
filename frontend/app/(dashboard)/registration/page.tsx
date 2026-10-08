"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Folder, FileText, ArrowRight, ShieldCheck, Car, FileSpreadsheet, CheckCircle2, Building2 } from "lucide-react"

export default function System10RegistrationPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 10)
  const [kpis, setKpis] = useState({
    payments_count: 708,
    clearances_count: 31,
    cheques_count: 37,
    advances_pending_count: 11,
  })

  useEffect(() => {
    fetch("/api/v1/registration/kpis?company_code=99")
      .then((res) => res.json())
      .then((data) => {
        if (data && data.payments_count !== undefined) {
          setKpis({
            payments_count: data.payments_count,
            clearances_count: data.clearances_count,
            cheques_count: data.cheques_count,
            advances_pending_count: data.advances_pending_count,
          })
        }
      })
      .catch(() => {})
  }, [])

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400">
        ไม่พบข้อมูลระบบที่ 10 (ระบบทะเบียน)
      </div>
    )
  }

  const totalPrograms = system.categories.reduce((acc, c) => acc + c.items.length, 0)

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-emerald-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            10
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              {system.name} (Vehicle Registration & Road Tax System)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้างระบบงาน AS/400 (ISZLIB/REGSRC - รวม {system.categories.length} หมวดหมู่, {totalPrograms} โปรแกรม)
            </p>
          </div>
        </div>

        {/* Company Badge Standard */}
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="px-3 py-1 bg-white border-slate-300 text-slate-800 text-xs font-semibold gap-1.5 shadow-sm">
            <Building2 className="w-3.5 h-3.5 text-emerald-700" />
            99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
          </Badge>
        </div>
      </div>

      {/* KPI / Live DB Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">เงินรับแทนทะเบียน (BIKAM5)</div>
            <div className="text-base font-bold font-mono text-slate-900">{kpis.payments_count.toLocaleString()} รายการ</div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">งานจดทะเบียน/เคลียร์ (BIKAM7)</div>
            <div className="text-base font-bold font-mono text-slate-900">{kpis.clearances_count.toLocaleString()} คัน</div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">เช็คหักบัญชีธนาคาร (BIKRT7)</div>
            <div className="text-base font-bold font-mono text-slate-900">{kpis.cheques_count.toLocaleString()} ฉบับ</div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">เงินทดรองค้างคืน (BIKAM6)</div>
            <div className="text-base font-bold font-mono text-slate-900">{kpis.advances_pending_count.toLocaleString()} รายการ</div>
          </div>
        </div>
      </div>

      {/* Program Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {system.categories.map((cat) => (
          <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Folder className="h-4 w-4 text-emerald-600" />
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
                  className="py-2.5 flex items-center justify-between text-xs text-slate-700 hover:text-emerald-700 group transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.code && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 group-hover:border-emerald-300 group-hover:bg-emerald-50 group-hover:text-emerald-800 font-semibold">
                        {item.code}
                      </span>
                    )}
                    <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
