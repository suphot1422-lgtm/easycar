"use client"

import { use, useEffect, Suspense } from "react"
import { useRouter } from "next/navigation"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

const CAR_SALES_PROGRAMS = [
  "crm110", "crm110c",
  "crm120", "crm120c",
  "crm130", "crm130c",
  "crr110", "crr110c",
  "crr120", "crr120c",
  "crr130", "crr130c",
  "crm210", "crm210c",
  "crm250", "crm250c",
  "crm260", "crm260c",
  "crm220", "crm220c",
  "crm230", "crm230c",
  "crm280", "crm280c",
  "crm200", "crm200c",
  "crm290", "crm290c",
  "crr210", "crr210c",
  "crr220", "crr220c",
  "crr240", "crr240c",
  "crr310", "crr310c",
  "crr250", "crr250c",
  "crr260", "crr260c",
  "crr270", "crr270c",
  "crr280", "crr280c",
  "crr281", "crr281c",
  "crr290", "crr290c",
  "crr200", "crr200c",
  "crr330", "crr330c",
]

export default function System7ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  const router = useRouter()
  const slug = (resolvedParams.slug || "").toLowerCase()

  useEffect(() => {
    if (slug.endsWith("c") && CAR_SALES_PROGRAMS.includes(slug)) {
      router.replace(`/car-sales/${slug}`)
    } else if (!slug.endsWith("c") && CAR_SALES_PROGRAMS.includes(`${slug}c`)) {
      router.replace(`/car-sales/${slug}c`)
    }
  }, [slug, router])

  if (CAR_SALES_PROGRAMS.includes(slug) || CAR_SALES_PROGRAMS.includes(`${slug}c`)) {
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
        systemNumber={7}
        systemFolder="car-sales"
        slug={resolvedParams.slug}
      />
    </Suspense>
  )
}
