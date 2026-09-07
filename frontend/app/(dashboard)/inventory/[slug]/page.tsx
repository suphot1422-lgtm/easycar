"use client"

import { use, useEffect, Suspense } from "react"
import { useRouter } from "next/navigation"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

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
      router.replace("/inventory/icm110")
    }
  }, [slug, router])

  if (slug === "icm110" || slug === "icm110c") {
    return <div className="p-6 text-xs text-muted-foreground">กำลังนำทางไปยัง ระบบควบคุมสินค้าคงคลัง (ICM110)...</div>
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
