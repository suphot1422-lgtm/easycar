"use client"

import Link from "next/link"
import { MENU_SYSTEMS, MenuItem } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight } from "lucide-react"

export default function System14GLHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.number === 14)

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400 text-xs">
        ไม่พบข้อมูลระบบบัญชี
      </div>
    )
  }

  const visibleCategories = system.categories
    .map((c) => ({
      ...c,
      visibleItems: c.items.filter((i) => !i.hidden),
    }))
    .filter((c) => c.visibleItems.length > 0)

  const totalPrograms = visibleCategories.reduce((acc, c) => acc + c.visibleItems.length, 0)

  const renderItemLink = (item: MenuItem) => (
    <Link
      key={item.id}
      href={item.href}
      className="py-2.5 flex items-center justify-between text-xs text-slate-700 hover:text-sky-700 group transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0 pr-2">
        <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-600 shrink-0" />
        <span className="truncate font-normal">{item.label}</span>
      </div>
      <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all shrink-0" />
    </Link>
  )

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-slate-900 text-sky-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            14
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              {system.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              รวม {visibleCategories.length} หมวดหมู่, {totalPrograms} รายการ
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleCategories.map((cat) => {
          const hasGroups = cat.visibleItems.some((i) => i.group)
          const groupNames: string[] = []
          if (hasGroups) {
            for (const item of cat.visibleItems) {
              const g = item.group || "อื่นๆ"
              if (!groupNames.includes(g)) groupNames.push(g)
            }
          }

          return (
            <Card
              key={cat.id}
              className={`border-slate-200 shadow-sm hover:shadow-md transition-shadow ${
                groupNames.length > 1 ? "md:col-span-2 lg:col-span-2" : ""
              }`}
            >
              <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
                <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Folder className="h-4 w-4 text-sky-600" />
                  {cat.name}
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  จำนวน {cat.visibleItems.length} รายการ
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-3">
                {hasGroups ? (
                  <div
                    className={`grid grid-cols-1 ${
                      groupNames.length > 1 ? "md:grid-cols-2 gap-6" : "gap-4"
                    }`}
                  >
                    {groupNames.map((grpName) => {
                      const grpItems = cat.visibleItems.filter(
                        (i) => (i.group || "อื่นๆ") === grpName
                      )
                      return (
                        <div key={grpName} className="space-y-1">
                          <div className="flex items-center justify-between pb-1.5 mb-1 border-b border-slate-200">
                            <span className="text-xs font-normal text-slate-800 flex items-center gap-1.5">
                              <Folder className="h-3.5 w-3.5 text-sky-600" />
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
                ) : (
                  <div className="divide-y divide-slate-100">
                    {cat.visibleItems.map(renderItemLink)}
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
