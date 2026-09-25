"use client"

import { use, Suspense } from "react"
import PAR110CPage from "../par110c/page"
import PAR120CPage from "../par120c/page"
import PAR130CPage from "../par130c/page"
import PAR140CPage from "../par140c/page"
import PAR150CPage from "../par150c/page"
import PAR160CPage from "../par160c/page"
import PAR170CPage from "../par170c/page"
import PAR180CPage from "../par180c/page"
import PAR190CPage from "../par190c/page"
import PAQ110CPage from "../paq110c/page"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

export default function System5ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const resolvedParams = use(params)
  const slug = (resolvedParams.slug || "").toLowerCase()

  if (slug === "par110c") return <PAR110CPage />
  if (slug === "par120c") return <PAR120CPage />
  if (slug === "par130c") return <PAR130CPage />
  if (slug === "par140c") return <PAR140CPage />
  if (slug === "par150c") return <PAR150CPage />
  if (slug === "par160c") return <PAR160CPage />
  if (slug === "par170c") return <PAR170CPage />
  if (slug === "par180c") return <PAR180CPage />
  if (slug === "par190c") return <PAR190CPage />
  if (slug === "paq110c") return <PAQ110CPage />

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
