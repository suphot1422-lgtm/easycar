"use client"

import React, { createContext, useContext, useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, LogOut, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"

export interface ActiveProgramInfo {
  code: string
  title: string
  isDirty: boolean
  onExitRequest?: () => void
}

interface NavigationGuardContextType {
  activeProgram: ActiveProgramInfo | null
  setActiveProgram: (info: ActiveProgramInfo | null) => void
  setDirty: (dirty: boolean) => void
  requestNavigation: (targetHref: string) => boolean
  clearGuard: () => void
}

const NavigationGuardContext = createContext<NavigationGuardContextType | undefined>(undefined)

export function NavigationGuardProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [activeProgram, setActiveProgramState] = useState<ActiveProgramInfo | null>(null)
  const [pendingUrl, setPendingUrl] = useState<string | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const setActiveProgram = useCallback((info: ActiveProgramInfo | null) => {
    setActiveProgramState(info)
  }, [])

  const setDirty = useCallback((dirty: boolean) => {
    setActiveProgramState(prev => prev ? { ...prev, isDirty: dirty } : null)
  }, [])

  const clearGuard = useCallback(() => {
    setActiveProgramState(null)
    setPendingUrl(null)
    setIsModalOpen(false)
  }, [])

  // ตรวจสอบและดักจับการนำทาง (Sidebar, Links)
  const requestNavigation = useCallback((targetHref: string): boolean => {
    if (activeProgram && activeProgram.isDirty) {
      setPendingUrl(targetHref)
      setIsModalOpen(true)
      return false // บล็อกการเปลี่ยนหน้าทันที
    }
    return true // อนุญาตให้ไปได้
  }, [activeProgram])

  // ป้องกันการปิดแท็บหรือรีเฟรชบราวเซอร์ (Browser BeforeUnload)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeProgram && activeProgram.isDirty) {
        e.preventDefault()
        e.returnValue = ""
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [activeProgram])

  // เมื่อผู้ใช้เลือก "ยืนยันออกจากโปรแกรม (ทิ้งข้อมูล)"
  const handleConfirmLeave = () => {
    const url = pendingUrl
    clearGuard()
    if (url) {
      router.push(url)
    }
  }

  // เมื่อผู้ใช้เลือก "อยู่ทำงานต่อในโปรแกรมนี้"
  const handleCancelLeave = () => {
    setPendingUrl(null)
    setIsModalOpen(false)
  }

  return (
    <NavigationGuardContext.Provider
      value={{
        activeProgram,
        setActiveProgram,
        setDirty,
        requestNavigation,
        clearGuard
      }}
    >
      {children}

      {/* ════════ AS/400 Navigation Guard Confirmation Modal ════════ */}
      {isModalOpen && activeProgram && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden ring-1 ring-black/10">
            {/* Header */}
            <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-3.5 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>อยู่ระหว่างทำงานในโปรแกรม</span>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-rose-600 text-white font-bold">
                    {activeProgram.code}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                  ระบบตรวจสอบพบข้อมูลค้างที่ยังไม่เสร็จสิ้น
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 space-y-3.5 text-xs text-slate-700 dark:text-slate-300">
              <p className="leading-relaxed">
                คุณกำลังทำงานอยู่ในโปรแกรม <strong className="text-slate-900 dark:text-slate-100">{activeProgram.title}</strong>
              </p>
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-300 text-[11.5px] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>คำเตือน: ข้อมูลจะสูญหายหากเปลี่ยนหน้า</span>
                </div>
                <p className="leading-snug text-rose-700 dark:text-rose-400">
                  หากออกจากโปรแกรมนี้ ข้อมูลที่กำลังกรอกหรือทำรายการตัดยอดค้างอยู่จะถูกยกเลิกทั้งหมด
                </p>
              </div>

              <div className="bg-slate-100 dark:bg-slate-800/60 p-2.5 rounded-md text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                💡 <strong>มาตรฐาน AS/400:</strong> หากต้องการออกจากโปรแกรมอย่างถูกต้อง กรุณากดปุ่ม <span className="font-mono font-bold text-slate-900 dark:text-slate-200 bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600">F3 — ออกจากโปรแกรม</span>
              </div>
            </div>

            {/* Actions */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={handleConfirmLeave}
                className="h-8 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-800"
              >
                <LogOut className="h-3.5 w-3.5 mr-1" />
                ยืนยันออกจากโปรแกรม (ทิ้งข้อมูล)
              </Button>

              <Button
                size="sm"
                onClick={handleCancelLeave}
                className="h-8 text-xs font-bold px-4 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 shadow-sm"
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
