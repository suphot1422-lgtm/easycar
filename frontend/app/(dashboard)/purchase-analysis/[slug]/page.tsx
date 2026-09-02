"use client"

import { use, Suspense } from "react"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

export default function System5ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดโปรแกรม AS/400...</div>}>
      <AS400ProgramRenderer
        systemNumber={5}
        systemFolder="purchase-analysis"
        slug={resolvedParams.slug}
      />
    </Suspense>
  )
}
