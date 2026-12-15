"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"

export default function Glp310RedirectPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/gl/glp110c")
  }, [router])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs items-center justify-center gap-2 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
      <span>กำลังเปิดหน้าจอประมวลผลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง...</span>
    </div>
  )
}
