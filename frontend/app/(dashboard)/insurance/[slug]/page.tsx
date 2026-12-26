"use client"

import { use } from "react"
import Link from "next/link"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { Button } from "@/components/ui/button"
import { ArrowLeft, ShieldCheck } from "lucide-react"

export default function InsuranceProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = use(params)
  const system = MENU_SYSTEMS.find((s) => s.key === "insurance")
  const matched = system?.categories
    .flatMap((c) => c.items.map((it) => ({ ...it, categoryName: c.name })))
    .find((it) => it.href.endsWith(`/${slug.toLowerCase()}`))

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 max-w-2xl mx-auto mt-8 w-full shadow-xs space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {matched ? matched.label : "ระบบติดตามต่อประกัน"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบติดตามต่อประกัน{matched ? ` · หมวด${matched.categoryName}` : ""}
            </p>
          </div>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          เมนูนี้พร้อมใช้งานในโครงสร้างระบบติดตามต่อประกันแล้ว และอยู่ระหว่างการพัฒนาหน้าจอรายละเอียดตามต้นฉบับ
        </p>
        <div className="pt-2">
          <Link href="/insurance">
            <Button type="button" variant="outline" size="sm" className="h-7 px-3 text-xs">
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> กลับหน้าระบบติดตามต่อประกัน
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
