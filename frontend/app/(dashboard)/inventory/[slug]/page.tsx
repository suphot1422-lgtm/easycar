"use client"

import { use, useEffect, Suspense } from "react"
import { useRouter } from "next/navigation"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

const INVENTORY_PROGRAMS = [
  "icm110", "icm110c",
  "icm210", "icm210c",
  "icm220", "icm220c",
  "icm230", "icm230c",
  "icm250", "icm250c",
  "icm260", "icm260c",
  "icm270", "icm270c",
  "icr110", "icr110c",
  "icr120", "icr120c",
  "icr130", "icr130c",
  "icr210", "icr210c",
  "icr220", "icr220c",
  "icr230", "icr230c",
  "icr240", "icr240c",
  "icr250", "icr250c",
  "icr260", "icr260c",
  "icr270", "icr270c",
  "icq110", "icq110c",
]

export default function System6ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  const router = useRouter()
  const slug = (resolvedParams.slug || "").toLowerCase()

  useEffect(() => {
    if (slug === "icm110" || slug === "icm110c") {
      router.replace("/inventory/icm110c")
    } else if (slug.endsWith("c") && INVENTORY_PROGRAMS.includes(slug)) {
      router.replace(`/inventory/${slug}`)
    } else if (!slug.endsWith("c") && INVENTORY_PROGRAMS.includes(`${slug}c`)) {
      router.replace(`/inventory/${slug}c`)
    }
  }, [slug, router])

  if (INVENTORY_PROGRAMS.includes(slug)) {
    return (
      <div className="p-6 text-xs text-muted-foreground flex items-center gap-2">
        <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full" />
        กำลังนำทางไปยังโปรแกรม {slug.toUpperCase()}...
      </div>
    )
  }

  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดโปรแกรม AS/400...</div>}>
      <AS400ProgramRenderer
        systemNumber={6}
        systemFolder="inventory"
        slug={resolvedParams.slug}
      />
    </Suspense>
  )
}
