"use client"

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter, usePathname } from "next/navigation"
import { AlertTriangle, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"

import { AS400_PROGRAM_SPECS } from "@/lib/as400-programs"

export interface ActiveProgramInfo {
  code: string
  title: string
  isDirty?: boolean
}

// รายการหน้าที่เป็น Hub / หน้าเมนูหลัก (อนุญาตให้นำทางได้อิสระ)
const HUB_ROUTES = new Set([
  "/",
  "/dashboard",
  "/setup1",
  "/purchasing",
  "/disbursement",
  "/ap",
  "/ar",
  "/purchase-analysis",
  "/inventory",
  "/car-sales",
  "/general-sales",
  "/receipts",
  "/registration",
  "/red-plates",
  "/gl",
  "/finance",
  "/tax",
  "/assets",
  "/sales-analysis",
  "/security"
])

interface NavigationGuardContextType {
  activeProgram: ActiveProgramInfo | null
  setActiveProgram: (info: ActiveProgramInfo | null) => void
  requestNavigation: (targetHref: string) => boolean
  clearGuard: () => void
  isProgramRoute: boolean
}

const NavigationGuardContext = createContext<NavigationGuardContextType | undefined>(undefined)

export function NavigationGuardProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [customProgram, setCustomProgram] = useState<ActiveProgramInfo | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isBypassing, setIsBypassing] = useState(false)

  // ตรวจสอบว่าเป็นหน้าโปรแกรมหรือไม่:
  // ถ้าไม่ใช่ Hub Route แสดงว่าผู้ใช้เริ่มเรียกโปรแกรมแล้ว 100%!
  const isProgramRoute = useMemo(() => {
    const cleanPath = pathname.split("?")[0]
    return !HUB_ROUTES.has(cleanPath)
  }, [pathname])

  // ดึงรหัสโปรแกรมหรือรายงานจาก pathname และ searchParams อัตโนมัติ
  const segments = useMemo(() => pathname.split("/").filter(Boolean), [pathname])

  const autoInfo = useMemo(() => {
    if (!isProgramRoute) return { code: "PROGRAM", title: "โปรแกรมระบบ" }

    // กรณีเป็นหน้ารายงาน (เช่น /setup1/reports?r=ssr110)
    if (pathname.includes("/reports")) {
      let rParam = ""
      if (typeof window !== "undefined") {
        rParam = new URLSearchParams(window.location.search).get("r") || ""
      }
      const reportCode = (rParam || "REPORTS").toUpperCase()
      const spec = AS400_PROGRAM_SPECS[reportCode.toLowerCase()]
      const reportTitle = spec?.title ? `${reportCode} — ${spec.title}` : `รายงาน ${reportCode}`
      return { code: reportCode, title: reportTitle }
    }

    // กรณีเป็นหน้าโปรแกรมย่อยทั่วไป (เช่น /setup1/ssm210 -> SSM210)
    const code = segments.length > 1 ? segments[segments.length - 1].toUpperCase() : "PROGRAM"
    const spec = AS400_PROGRAM_SPECS[code.toLowerCase()]
    const title = spec?.title ? `${code} — ${spec.title}` : `โปรแกรม ${code}`
    return { code, title }
  }, [isProgramRoute, pathname, segments])

  const activeProgram: ActiveProgramInfo | null = useMemo(() => {
    if (!isProgramRoute) return null
    return customProgram || autoInfo
  }, [isProgramRoute, customProgram, autoInfo])

  // เมื่อ pathname เปลี่ยน ให้ปิด modal
  useEffect(() => {
    setIsModalOpen(false)
    setIsBypassing(false)
  }, [pathname])

  const clearGuard = useCallback(() => {
    setIsBypassing(true)
    setIsModalOpen(false)
    setCustomProgram(null)
  }, [])

  // ตรวจสอบและดักจับการนำทาง (Sidebar, Logo, Links)
  const requestNavigation = useCallback((targetHref: string): boolean => {
    const currentFull = typeof window !== "undefined"
      ? (window.location.pathname + window.location.search)
      : pathname

    // ถ้านำทางไป URL เดิมเป๊ะๆ ให้ผ่านได้
    if (targetHref === currentFull) return true

    // ถ้าได้รับการอนุญาต bypass (เช่น กด F3) ให้ผ่านได้
    if (isBypassing) {
      setIsBypassing(false)
      return true
    }

    // ถ้าเริ่มเรียกโปรแกรมหรือรายงานแล้ว (isProgramRoute = true) ห้ามคลิกออกเด็ดขาด!
    if (isProgramRoute) {
      setIsModalOpen(true)
      return false // บล็อก 100%
    }

    return true
  }, [pathname, isBypassing, isProgramRoute])

  // ป้องกันการปิดแท็บหรือรีเฟรชบราวเซอร์ (Browser BeforeUnload)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isProgramRoute && !isBypassing) {
        e.preventDefault()
        e.returnValue = ""
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isProgramRoute, isBypassing])

  // คง History ไว้เพียง 2 ชั้นคงที่: Slot 0 = /dashboard (ฐานปลอดภัย) และ Slot 1 = หน้าปัจจุบัน (อัปเดตด้วย replaceState ตลอด)
  // ผลลัพธ์: ไม่มีหน้าโปรแกรมเก่าค้างใน History, กด Back ขณะเปิดโปรแกรมจะเด้งเตือน, และกด Back จะไม่หลุดไปหน้าว่างของเบราว์เซอร์
  const origPushStateRef = useRef<typeof window.history.pushState | null>(null)
  const lockedUrlRef = useRef<string>("")

  useEffect(() => {
    if (typeof window === "undefined") return
    const origPush = window.history.pushState.bind(window.history)
    const origReplace = window.history.replaceState.bind(window.history)
    origPushStateRef.current = origPush

    const initialUrl = window.location.pathname + window.location.search + window.location.hash
    const initialState = window.history.state as Record<string, unknown> | null
    lockedUrlRef.current = initialUrl

    if (!initialState || !initialState.__opensoftSlot1) {
      origReplace({ __opensoftBase: true }, "", "/dashboard")
      origPush(
        { ...(initialState && typeof initialState === "object" ? initialState : {}), __opensoftSlot1: true },
        "",
        initialUrl
      )
    }

    window.history.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
      const nextState =
        data && typeof data === "object"
          ? { ...(data as Record<string, unknown>), __opensoftSlot1: true }
          : { __opensoftSlot1: true }
      return origReplace(nextState, unused, url)
    }

    return () => {
      window.history.pushState = origPush
      origPushStateRef.current = null
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    lockedUrlRef.current = window.location.pathname + window.location.search + window.location.hash
  }, [pathname])

  useEffect(() => {
    if (typeof window === "undefined") return
    const handlePopState = (e: PopStateEvent) => {
      e.stopImmediatePropagation()
      const targetUrl = lockedUrlRef.current || "/dashboard"
      if (origPushStateRef.current) {
        origPushStateRef.current({ __opensoftSlot1: true }, "", targetUrl)
      }
      if (isProgramRoute && !isBypassing) {
        setIsModalOpen(true)
      }
    }

    window.addEventListener("popstate", handlePopState, true)
    return () => window.removeEventListener("popstate", handlePopState, true)
  }, [isProgramRoute, isBypassing])

  // ดักจับปุ่ม F3 บนคีย์บอร์ดระดับ Global: เมื่อกด F3 ให้ออกจากโปรแกรมกลับสู่ Hub ทันที
  useEffect(() => {
    const handleGlobalF3 = (e: KeyboardEvent) => {
      if (e.key === "F3" && isProgramRoute) {
        e.preventDefault()
        clearGuard()
        const parentHub = segments.length > 1 ? `/${segments[0]}` : "/dashboard"
        router.replace(parentHub)
      }
    }

    window.addEventListener("keydown", handleGlobalF3)
    return () => window.removeEventListener("keydown", handleGlobalF3)
  }, [isProgramRoute, segments, router, clearGuard])

  // ปุ่มสีดำปุ่มเดียว: อยู่ทำงานต่อในโปรแกรมนี้
  const handleStay = () => {
    setIsModalOpen(false)
  }

  return (
    <NavigationGuardContext.Provider
      value={{
        activeProgram,
        setActiveProgram: setCustomProgram,
        requestNavigation,
        clearGuard,
        isProgramRoute
      }}
    >
      {children}

      {/* ════════ Strict Navigation Guard Modal (ปุ่มดำปุ่มเดียวเด็ดขาด) ════════ */}
      {isModalOpen && activeProgram && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden ring-1 ring-black/10">
            {/* Header */}
            <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-3.5 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>อยู่ระหว่างทำงานในระบบ</span>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-rose-600 text-white font-bold">
                    {activeProgram.code}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                  ระบบล็อกการนำทางภายนอกขณะเปิดใช้งานโปรแกรม/รายงาน
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 space-y-3.5 text-xs text-slate-700 dark:text-slate-300">
              <p className="leading-relaxed">
                คุณกำลังเปิดใช้งาน <strong className="text-slate-900 dark:text-slate-100">{activeProgram.title}</strong>
              </p>
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-300 text-[11.5px] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>คำเตือน: ไม่อนุญาตให้เปลี่ยนหน้าโดยตรง</span>
                </div>
                <p className="leading-snug text-rose-700 dark:text-rose-400">
                  หากต้องการออกจากโปรแกรม/รายงานนี้ กรุณากดปุ่ม <strong>ออก (F3)</strong> ในหน้าจอ หรือกดปุ่ม <strong>F3</strong> บนคีย์บอร์ด
                </p>
              </div>
            </div>

            {/* Actions: ปุ่มสีดำปุ่มเดียวเด็ดขาด */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end">
              <Button
                size="sm"
                onClick={handleStay}
                className="h-8 text-xs font-bold px-5 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 shadow-sm"
              >
                อยู่ทำงานต่อในโปรแกรมนี้
              </Button>
            </div>
          </div>
        </div>
      )}
    </NavigationGuardContext.Provider>
  )
}

export function useNavigationGuard() {
  const context = useContext(NavigationGuardContext)
  if (!context) {
    throw new Error("useNavigationGuard must be used within a NavigationGuardProvider")
  }
  return context
}
