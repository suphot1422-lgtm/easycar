"use client"

import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight } from "lucide-react"

export default function System3Page() {
  const system = MENU_SYSTEMS.find((s) => s.number === 3)

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400">
        ไม่พบข้อมูลระบบที่ 3
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            3
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              {system.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้างระบบงาน AS/400 (รวม {system.categories.length} หมวดหมู่, {system.categories.reduce((acc, c) => acc + c.items.filter(i => !i.hidden).length, 0)} รายการ)
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {system.categories.map((cat) => (
          <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Folder className="h-4 w-4 text-rose-500" />
                {cat.name}
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                จำนวน {cat.items.filter(i => !i.hidden).length} รายการ
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 divide-y divide-slate-100">
              {cat.items.filter(i => !i.hidden).map((item) => (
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
    </div>
  )
}
