"use client"

import { useEffect, useState, Suspense } from "react"
import { Sidebar } from "@/components/Sidebar"
import { NavigationGuardProvider } from "@/lib/navigation-guard"
import { LogOut, ShieldCheck, Building2, User, Clock } from "lucide-react"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [timeStr, setTimeStr] = useState("")

  useEffect(() => {
    const months = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ]
    
    const updateTime = () => {
      const d = new Date()
      const date = d.getDate()
      const month = months[d.getMonth()]
      const year = d.getFullYear() + 543 // BE conversion
      const time = d.toTimeString().split(" ")[0]
      setTimeStr(`${date} ${month} ${year} ${time}`)
    }

    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <NavigationGuardProvider>
      <div className="flex h-screen overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
      <div className="no-print">
        <Suspense fallback={<div className="w-64 bg-slate-900 animate-pulse" />}>
          <Sidebar />
        </Suspense>
      </div>
      <div className="flex-1 flex flex-col overflow-hidden print:block print:h-auto print:overflow-visible">
        {/* Top Bar - Premium Red Accent Corporate Bar */}
        <header className="h-[52px] border-b border-border bg-card px-4 flex items-center justify-between shrink-0 shadow-sm relative overflow-hidden no-print">
          {/* Subtle Red Top border to reflect Toyota Red brand identity in a premium way */}
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-red-600 via-rose-500 to-red-700" />
          
          {/* Brand/System Title */}
          <div className="flex items-center gap-2">
            <span className="font-sans font-bold text-xs tracking-wider uppercase text-red-600 bg-red-500/10 px-2 py-0.5 rounded">
              ISUZU
            </span>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-xs font-semibold text-foreground">Application Center</span>
              <span className="text-[10px] text-muted-foreground ml-1.5 hidden sm:inline">ระบบบัญชีและการผลิต</span>
            </div>
          </div>

          {/* User / Company Info & Dynamic Clock */}
          <div className="flex items-center gap-4 text-xs">
            {/* Live Clock */}
            <div className="flex items-center gap-1.5 text-muted-foreground bg-muted/40 px-2.5 py-1 rounded-md font-mono text-[11px] border border-border/40">
              <Clock className="h-3.5 w-3.5 text-rose-500" />
              <span>{timeStr || "กำลังโหลด..."}</span>
            </div>

            {/* User Info */}
            <div className="hidden md:flex items-center gap-1.5 text-foreground/80 font-medium">
              <User className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-muted-foreground">ผู้ใช้งาน:</span>
              <span className="bg-red-500/5 text-red-600 font-semibold px-2 py-0.5 rounded border border-red-500/10">Admin</span>
            </div>

            {/* Company Info */}
            <div className="hidden lg:flex items-center gap-1.5 text-foreground/80 font-medium">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-muted-foreground">บริษัท:</span>
              <span className="bg-white dark:bg-white text-slate-900 dark:text-slate-900 px-2 py-0.5 rounded border border-border shadow-sm font-semibold">99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            </div>

            <div className="h-4 w-[1px] bg-border" />

            {/* API Connection */}
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span className="text-[10px] text-emerald-600 font-medium hidden sm:inline">ระบบเชื่อมต่อปกติ</span>
            </div>

            {/* Logout */}
            <button className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-red-500/10 hover:text-red-500 transition-all text-xs font-medium text-muted-foreground">
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-3 sm:p-4 bg-slate-50 dark:bg-slate-950 flex flex-col min-h-0 print:overflow-visible print:h-auto print:p-0 print:bg-white">
          {children}
        </main>
      </div>
    </div>
    </NavigationGuardProvider>
  )
}
