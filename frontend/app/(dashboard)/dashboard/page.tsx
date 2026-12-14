"use client"

import { useState, useMemo, Suspense } from "react"
import { useRouter } from "next/navigation"
import { Search, ArrowRight, X } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { MENU_SYSTEMS, SystemSection } from "@/lib/menu-data"
import { useVisibleSystems } from "@/lib/system-visibility"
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
  const { visibleSystems } = useVisibleSystems()

  const filteredSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return visibleSystems

    return visibleSystems.filter((sys) => {
      if (sys.name.toLowerCase().includes(q) || sys.number.toString() === q) {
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
  }, [searchQuery, visibleSystems])

  return (
    <div className="h-full flex flex-col gap-3 overflow-hidden">
      {/* Compact Welcome Banner */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-red-700 to-slate-900 text-white rounded-lg px-4 py-3 shadow-sm border border-slate-800">
        <div>
          <h2 className="text-base font-semibold tracking-tight leading-tight">
            ศูนย์รวมระบบงานทั้งหมด {visibleSystems.length} ระบบ
          </h2>
          <p className="text-[11px] text-red-100/90 mt-0.5">
            ยินดีต้อนรับสู่ระบบ OpSoft ERP — เลือกระบบงานที่ต้องการเพื่อเข้าสู่หน้าจอทำงาน
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <Input
            type="text"
            placeholder="ค้นหาชื่อระบบ หรือชื่อเมนู..."
            className="pl-8 pr-7 h-8 text-xs bg-slate-900/60 border-slate-700 text-white placeholder:text-slate-400 focus-visible:ring-red-600 focus-visible:ring-offset-slate-900"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-2 text-slate-400 hover:text-white"
              aria-label="ล้างคำค้นหา"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Section Title */}
      <div className="shrink-0 flex items-center justify-between">
        <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 tracking-wide">
          ระบบงานทั้งหมด ({visibleSystems.length} ระบบ)
        </h3>
        <span className="text-[11px] text-slate-700 dark:text-slate-300 font-medium bg-slate-200/60 dark:bg-slate-800 px-2.5 py-0.5 rounded border border-slate-300/60 dark:border-slate-700">
          แสดง {filteredSystems.length} จาก {visibleSystems.length} ระบบ
        </span>
      </div>

      {/* 18 Systems Single-Screen Grid (No Scrollbar) */}
      {filteredSystems.length === 0 ? (
        <div className="flex-1 bg-card border rounded-lg p-8 flex items-center justify-center text-xs text-muted-foreground">
          ไม่พบระบบงานที่ตรงกับคำค้นหา &ldquo;{searchQuery}&rdquo;
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr gap-2.5">
          {filteredSystems.map((sys) => {
            const meta = SYSTEM_VISUAL_META[sys.id] || DEFAULT_SYSTEM_META
            const totalMenus = countVisibleMenus(sys)

            return (
              <Card
                key={sys.id}
                onClick={() => router.push(sys.href)}
                className="border border-border/70 shadow-xs hover:shadow-md hover:border-red-500/40 hover:-translate-y-0.5 transition-all duration-150 cursor-pointer group bg-card px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-lg shrink-0 ${meta.bgColor} ${meta.color} transition-transform group-hover:scale-105`}
                  >
                    {meta.icon}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold text-muted-foreground leading-none block mb-0.5">
                      ระบบที่ {sys.number}
                    </span>
                    <h4 className="text-[13px] font-bold text-foreground group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors truncate">
                      {sys.name}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge
                    variant="secondary"
                    className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-none text-[10px] font-semibold px-2 py-0.5"
                  >
                    {totalMenus} เมนู
                  </Badge>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-red-500 group-hover:translate-x-0.5 transition-all" />
                </div>
              </Card>
            )
          })}
        </div>
      )}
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
