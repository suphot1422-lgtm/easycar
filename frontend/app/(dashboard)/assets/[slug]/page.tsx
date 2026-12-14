"use client"

import { use, Suspense } from "react"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

export default function System16ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดหน้าจอระบบทรัพย์สิน...</div>}>
      <AS400ProgramRenderer
        systemNumber={16}
        systemFolder="assets"
        slug={resolvedParams.slug}
      />
    </Suspense>
  )
}
