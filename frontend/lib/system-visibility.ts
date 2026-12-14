"use client"

import { useState, useEffect, useMemo } from "react"
import { MENU_SYSTEMS, SystemSection } from "@/lib/menu-data"

const VISIBILITY_CACHE_KEY = "opensoft_kickback_visible"
const VISIBILITY_EVENT = "opensoft:system-visibility-changed"

export function getKickbackApiBase(): string {
  if (typeof window !== "undefined") {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return "/api/v1"
    }
  }
  const envUrl = process.env.NEXT_PUBLIC_API_URL
  if (!envUrl) return "http://localhost:8000/api/v1"
  return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`
}

export async function fetchKickbackVisibility(): Promise<boolean> {
  try {
    const res = await fetch(`${getKickbackApiBase()}/kickback/visibility`, { cache: "no-store" })
    if (!res.ok) return true
    const data = await res.json()
    const visible = data?.visible !== false
    if (typeof window !== "undefined") {
      sessionStorage.setItem(VISIBILITY_CACHE_KEY, visible ? "1" : "0")
    }
    return visible
  } catch {
    return true
  }
}

export async function setKickbackVisibility(visible: boolean): Promise<boolean> {
  const res = await fetch(`${getKickbackApiBase()}/kickback/visibility`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visible }),
  })
  if (!res.ok) {
    throw new Error("ไม่สามารถบันทึกการตั้งค่าการแสดงผลระบบได้")
  }
  const data = await res.json()
  const finalVisible = data?.visible !== false
  if (typeof window !== "undefined") {
    sessionStorage.setItem(VISIBILITY_CACHE_KEY, finalVisible ? "1" : "0")
    window.dispatchEvent(new CustomEvent(VISIBILITY_EVENT, { detail: { visible: finalVisible } }))
  }
  return finalVisible
}

export function useVisibleSystems(): {
  visibleSystems: SystemSection[]
  kickbackVisible: boolean
} {
  const [kickbackVisible, setKickbackVisibleState] = useState<boolean>(true)

  useEffect(() => {
    if (typeof window !== "undefined") {
      const cached = sessionStorage.getItem(VISIBILITY_CACHE_KEY)
      if (cached === "0") setKickbackVisibleState(false)
    }

    fetchKickbackVisibility().then((v) => setKickbackVisibleState(v))

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ visible?: boolean }>).detail
      if (typeof detail?.visible === "boolean") {
        setKickbackVisibleState(detail.visible)
      }
    }
    window.addEventListener(VISIBILITY_EVENT, handler)
    return () => window.removeEventListener(VISIBILITY_EVENT, handler)
  }, [])

  const visibleSystems = useMemo(
    () =>
      MENU_SYSTEMS.filter(
        (sys) => !sys.hidden && (sys.id !== "kickback" || kickbackVisible)
      ),
    [kickbackVisible]
  )

  return { visibleSystems, kickbackVisible }
}
