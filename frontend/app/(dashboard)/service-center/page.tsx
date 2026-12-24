"use client"

import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Folder, FileText, ArrowRight } from "lucide-react"

export default function ServiceCenterHubPage() {
  const system = MENU_SYSTEMS.find((s) => s.key === "service-center")

  if (!system) {
    return (
      <div className="p-8 text-center text-slate-400 dark:text-slate-500">
        ไม่พบข้อมูลระบบศูนย์บริการ
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-orange-500/20 dark:border dark:border-orange-500/40 text-orange-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            {system.number}
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">{system.name}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              รวม {system.categories.length} หมวดหมู่,{" "}
              {system.categories.reduce((acc, c) => acc + c.items.filter((i) => !i.hidden).length, 0)} รายการ
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {system.categories.map((cat) => {
          const visible = cat.items.filter((i) => !i.hidden)
          const groups = Array.from(new Set(visible.map((i) => i.group || "")))
          return (
            <Card key={cat.id} className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition-shadow">
              <CardHeader className="pb-3 bg-slate-50/50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Folder className="h-4 w-4 text-orange-500" />
                  {cat.name}
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  จำนวน {visible.length} รายการ
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-3 space-y-3">
                {groups.map((grp) => (
                  <div key={grp || "__default__"} className="divide-y divide-slate-100 dark:divide-slate-800">
                    {grp && (
                      <div className="pb-1 mb-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                        {grp}
                      </div>
                    )}
                    {visible
                      .filter((it) => (it.group || "") === grp)
                      .map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          className="py-2 flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400 group transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <FileText className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 group-hover:text-orange-500 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </div>
                          <ArrowRight className="h-3 w-3 text-slate-300 dark:text-slate-600 group-hover:text-orange-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </Link>
                      ))}
                  </div>
                ))}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
