"use client"

import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight, ShieldCheck } from "lucide-react"

export default function InsuranceHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.key === "insurance")

  if (!system) {
    return <div className="p-8 text-center text-slate-400">ไม่พบข้อมูลระบบติดตามต่อประกัน</div>
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-indigo-400 font-bold flex items-center justify-center text-sm shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">{system.name}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              รวม {system.categories.length} หมวดหมู่,{" "}
              {system.categories.reduce((acc, c) => acc + c.items.filter((i) => !i.hidden).length, 0)} รายการ
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {system.categories.map((cat) => {
          const visible = cat.items.filter((i) => !i.hidden)
          return (
            <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
              <CardHeader className="pb-3 bg-slate-50/60 border-b border-slate-100">
                <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <Folder className="h-4 w-4 text-indigo-600" />
                  {cat.name}
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  จำนวน {visible.length} รายการ
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-3 divide-y divide-slate-100">
                {visible.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="py-2.5 flex items-center justify-between text-xs text-slate-700 hover:text-indigo-700 group transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0" />
                      <span className="truncate font-medium">{item.label}</span>
                    </div>
                    <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
