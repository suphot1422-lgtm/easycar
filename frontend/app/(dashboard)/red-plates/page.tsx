"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight, Building2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { RED_API_BASE } from "./_shared/redUtils"

export default function System11RedPlatesPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 11)
  const [companies, setCompanies] = useState<Array<{ code: string; name: string }>>([])

  useEffect(() => {
    fetch(`${RED_API_BASE}/lookup/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.companies)) {
          setCompanies(d.companies)
        }
      })
      .catch(() => {})
  }, [])

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400 text-xs">
        ไม่พบข้อมูลระบบป้ายแดง
      </div>
    )
  }

  const visibleCategories = system.categories.map((c) => ({
    ...c,
    visibleItems: c.items.filter((i) => !i.hidden),
  }))
  const totalPrograms = visibleCategories.reduce((acc, c) => acc + c.visibleItems.length, 0)

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            11
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              {system.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              รวม {visibleCategories.length} หมวดหมู่, {totalPrograms} โปรแกรม
            </p>
          </div>
        </div>

        <Badge
          variant="outline"
          className="px-3 py-1 bg-white border-slate-300 text-slate-800 text-xs font-semibold gap-1.5 shadow-sm w-fit"
        >
          <Building2 className="w-3.5 h-3.5 text-rose-700" />
          {companies.length > 0
            ? companies.map((c) => `${c.code} — ${c.name}`).join(" / ")
            : "กำลังโหลดข้อมูลบริษัท..."}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleCategories.map((cat) => (
          <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Folder className="h-4 w-4 text-rose-600" />
                {cat.name}
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                จำนวน {cat.visibleItems.length} รายการ
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 divide-y divide-slate-100">
              {cat.visibleItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="py-2.5 flex items-center justify-between text-xs text-slate-700 hover:text-rose-700 group transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-600 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-rose-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </Link>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
