"use client"

import { useState, useMemo, Suspense } from "react"
import { useRouter } from "next/navigation"
import { Search, ArrowRight, X, HelpCircle } from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { MENU_SYSTEMS, SystemSection } from "@/lib/menu-data"
import { SYSTEM_VISUAL_META, DEFAULT_SYSTEM_META } from "./system-meta"

function countVisibleMenus(sys: SystemSection): number {
  return sys.categories.reduce(
    (sum, cat) => sum + cat.items.filter((item) => !item.hidden).length,
    0
  )
}

function DashboardContent() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")

  const filteredSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return MENU_SYSTEMS

    return MENU_SYSTEMS.filter((sys) => {
      const meta = SYSTEM_VISUAL_META[sys.id] || DEFAULT_SYSTEM_META
      if (
        sys.name.toLowerCase().includes(q) ||
        sys.number.toString() === q ||
        meta.description.toLowerCase().includes(q)
      ) {
        return true
      }
      return sys.categories.some(
        (cat) =>
          cat.name.toLowerCase().includes(q) ||
          cat.items.some(
            (item) =>
              !item.hidden &&
              (item.label.toLowerCase().includes(q) ||
                item.fullLabel.toLowerCase().includes(q))
          )
      )
    })
  }, [searchQuery])

  return (
    <div className="space-y-5">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-red-700 to-slate-900 text-white rounded-lg p-5 shadow-sm border border-slate-800">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">
            ศูนย์รวมระบบงานทั้งหมด {MENU_SYSTEMS.length} ระบบ
          </h2>
          <p className="text-xs text-red-100/90">
            ยินดีต้อนรับสู่ระบบ OpSoft ERP — เลือกระบบงานที่ต้องการเพื่อเข้าสู่หน้าจอบันทึกข้อมูล สอบถาม และรายงาน
          </p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            type="text"
            placeholder="ค้นหาชื่อระบบ หรือชื่อเมนู..."
            className="pl-9 pr-8 h-9 text-xs bg-slate-900/60 border-slate-700 text-white placeholder:text-slate-400 focus-visible:ring-red-600 focus-visible:ring-offset-slate-900"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
              aria-label="ล้างคำค้นหา"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 18 Systems Grid */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 tracking-wide">
            ระบบงานทั้งหมด ({MENU_SYSTEMS.length} ระบบ)
          </h3>
          <span className="text-[11px] text-slate-700 dark:text-slate-300 font-medium bg-slate-200/60 dark:bg-slate-800 px-2.5 py-0.5 rounded border border-slate-300/60 dark:border-slate-700">
            แสดง {filteredSystems.length} จาก {MENU_SYSTEMS.length} ระบบ
          </span>
        </div>

        {filteredSystems.length === 0 ? (
          <div className="bg-card border rounded-lg p-10 text-center text-xs text-muted-foreground">
            ไม่พบระบบงานที่ตรงกับคำค้นหา &ldquo;{searchQuery}&rdquo;
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredSystems.map((sys) => {
              const meta = SYSTEM_VISUAL_META[sys.id] || DEFAULT_SYSTEM_META
              const totalMenus = countVisibleMenus(sys)
              const visibleCategories = sys.categories.filter((cat) =>
                cat.items.some((item) => !item.hidden)
              )

              return (
                <Card
                  key={sys.id}
                  onClick={() => router.push(sys.href)}
                  className="border border-border/70 shadow-xs hover:shadow-md hover:border-red-500/40 hover:-translate-y-0.5 transition-all duration-150 cursor-pointer overflow-hidden group bg-card flex flex-col justify-between"
                >
                  <CardHeader className="p-4 pb-2 flex flex-row items-start justify-between space-y-0">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-2.5 rounded-lg ${meta.bgColor} ${meta.color} transition-transform group-hover:scale-105`}
                      >
                        {meta.icon}
                      </div>
                      <span className="text-[11px] font-semibold text-muted-foreground bg-muted/70 px-2 py-0.5 rounded border border-border/60">
                        ระบบที่ {sys.number}
                      </span>
                    </div>
                    <Badge
                      variant="secondary"
                      className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-none text-[10px] font-semibold"
                    >
                      {totalMenus} เมนู
                    </Badge>
                  </CardHeader>

                  <CardContent className="p-4 pt-2 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <h4 className="text-sm font-bold text-foreground group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors flex items-center gap-1.5">
                        <span className="truncate">{sys.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition-all -translate-x-1 group-hover:translate-x-0" />
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1 pt-2 border-t border-border/50">
                      {visibleCategories.slice(0, 4).map((cat) => (
                        <span
                          key={cat.id}
                          className="text-[10px] text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-1.5 py-0.5 rounded"
                        >
                          {cat.name}
                        </span>
                      ))}
                      {visibleCategories.length > 4 && (
                        <span className="text-[10px] text-muted-foreground px-1 py-0.5">
                          +{visibleCategories.length - 4} หมวด
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer Tip */}
      <div className="bg-card border rounded-lg px-4 py-3 flex items-center gap-2 text-xs text-muted-foreground shadow-xs">
        <HelpCircle className="h-4 w-4 text-slate-400 shrink-0" />
        <span>
          คลิกที่กล่องระบบงานด้านบน หรือเลือกจากแถบเมนูด้านซ้าย เพื่อเข้าสู่หน้าจอทำงานของแต่ละระบบ
        </span>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground p-4">กำลังโหลดหน้าหลัก...</div>}>
      <DashboardContent />
    </Suspense>
  )
}
