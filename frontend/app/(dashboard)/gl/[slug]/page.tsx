"use client"

import { use, useEffect, Suspense } from "react"
import { useRouter } from "next/navigation"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

export default function System14ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  const router = useRouter()
  const slug = (resolvedParams.slug || "").toLowerCase()

  useEffect(() => {
    if (slug === "glm110" || slug === "glm110c") {
      router.replace("/gl/glm110")
    }
  }, [slug, router])

  if (slug === "glm110" || slug === "glm110c") {
    return <div className="p-6 text-xs text-muted-foreground">กำลังนำทางไปยัง ผังบัญชี (GLM110)...</div>
  }

  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดโปรแกรม AS/400...</div>}>
      <AS400ProgramRenderer
        systemNumber={14}
        systemFolder="gl"
        slug={resolvedParams.slug}
      />
    </Suspense>
  )
}
