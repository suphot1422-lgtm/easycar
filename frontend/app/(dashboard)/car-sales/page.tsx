"use client"

import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight } from "lucide-react"

export default function CarSalesHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 7)

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400">
        ไม่พบข้อมูลระบบที่ 7
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            7
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              {system.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              รวม {system.categories.length} หมวดหมู่, {system.categories.reduce((acc, c) => acc + c.items.filter(i => !i.hidden).length, 0)} รายการ
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {system.categories.map((cat) => {
          const visibleItems = cat.items.filter((i) => !i.hidden)
          const directItems = visibleItems.filter((i) => !i.group)
          const groupNames: string[] = []
          for (const item of visibleItems) {
            if (item.group && !groupNames.includes(item.group)) {
              groupNames.push(item.group)
            }
          }

          const renderItemLink = (item: (typeof visibleItems)[number]) => (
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
                <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500 group-hover:translate-x-0.5 transition-all" />
              </div>
            </Link>
          )

          return (
            <Card key={cat.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
              <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
                <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <Folder className="h-4 w-4 text-rose-500" />
                  {cat.name}
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  จำนวน {visibleItems.length} รายการ
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-3">
                {directItems.length > 0 && (
                  <div className="divide-y divide-slate-100">
                    {directItems.map(renderItemLink)}
                  </div>
                )}
                {groupNames.length > 0 && (
                  <div className={`space-y-3 ${directItems.length > 0 ? "mt-3 pt-2 border-t border-slate-100" : ""}`}>
                    {groupNames.map((grpName) => {
                      const grpItems = visibleItems.filter((i) => i.group === grpName)
                      return (
                        <div key={grpName} className="space-y-0.5">
                          <div className="flex items-center justify-between pb-1 mb-0.5 border-b border-slate-200">
                            <span className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                              <Folder className="h-3.5 w-3.5 text-rose-500" />
                              {grpName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {grpItems.length} รายการ
                            </span>
                          </div>
                          <div className="divide-y divide-slate-100">
                            {grpItems.map(renderItemLink)}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
