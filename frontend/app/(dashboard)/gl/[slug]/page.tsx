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

  const KNOWN_GL_PAGES: Record<string, string> = {
    glm110: "/gl/glm110",
    glm110c: "/gl/glm110",
    glm120: "/gl/glm120",
    glm120c: "/gl/glm120",
    glm130: "/gl/glm130",
    glm130c: "/gl/glm130",
    glm140: "/gl/glm140",
    glm140c: "/gl/glm140",
    glm150: "/gl/glm150",
    glm150c: "/gl/glm150",
    glm160: "/gl/glm160c",
    glm160c: "/gl/glm160c",
    glm161: "/gl/glm161c",
    glm161c: "/gl/glm161c",
    glm170: "/gl/glm170c",
    glm170c: "/gl/glm170c",
    glm180: "/gl/glm180c",
    glm180c: "/gl/glm180c",
    glm181: "/gl/glm181c",
    glm181c: "/gl/glm181c",
    glm200: "/gl/glm200c",
    glm200c: "/gl/glm200c",
    glm210: "/gl/glm210",
    glm210c: "/gl/glm210",
    glm220: "/gl/glm220c",
    glm220c: "/gl/glm220c",
    glq110: "/gl/glq110",
    glq110c: "/gl/glq110",
    glr110: "/gl/glr110",
    glr110c: "/gl/glr110",
    glr120: "/gl/glr120",
    glr120c: "/gl/glr120",
    glr130: "/gl/glr130",
    glr130c: "/gl/glr130",
    glr140: "/gl/glr140",
    glr140c: "/gl/glr140",
    glr150: "/gl/glr150",
    glr150c: "/gl/glr150",
    glr160: "/gl/glr160c",
    glr160c: "/gl/glr160c",
    glr161: "/gl/glr161c",
    glr161c: "/gl/glr161c",
    glr170: "/gl/glr170c",
    glr170c: "/gl/glr170c",
    glr180: "/gl/glr180c",
    glr180c: "/gl/glr180c",
    glr181: "/gl/glr181c",
    glr181c: "/gl/glr181c",
    glr200: "/gl/glr200c",
    glr200c: "/gl/glr200c",
    glr210: "/gl/glr210",
    glr210c: "/gl/glr210",
    glr220: "/gl/glr220",
    glr220c: "/gl/glr220",
    glr220m: "/gl/glr220m",
    glr222: "/gl/glr222c",
    glr222c: "/gl/glr222c",
    glr310: "/gl/glr310",
    glr310c: "/gl/glr310",
    glr312: "/gl/glr312c",
    glr312c: "/gl/glr312c",
    glr320: "/gl/glr320",
    glr320c: "/gl/glr320",
    glr330: "/gl/glr330",
    glr330c: "/gl/glr330",
    glr340: "/gl/glr340",
    glr340c: "/gl/glr340",
    glr350: "/gl/glr350",
    glr350c: "/gl/glr350",
    glr370: "/gl/glr370c",
    glr370c: "/gl/glr370c",
    glr372: "/gl/glr372c",
    glr372c: "/gl/glr372c",
    glr410: "/gl/glr410",
    glr410c: "/gl/glr410",
    apr410: "/gl/apr410c",
    apr410c: "/gl/apr410c",
    glp110: "/gl/glp110c",
    glp110c: "/gl/glp110c",
    glp120: "/gl/glp120c",
    glp120c: "/gl/glp120c",
    glp210: "/gl/glp210c",
    glp210c: "/gl/glp210c",
    glp310: "/gl/glp110c",
    glp310c: "/gl/glp110c",
    glp420: "/gl/glp420c",
    glp420c: "/gl/glp420c",
    glp430: "/gl/glp430c",
    glp430c: "/gl/glp430c",
  }

  const targetPath = KNOWN_GL_PAGES[slug]

  useEffect(() => {
    if (targetPath) {
      router.replace(targetPath)
    }
  }, [targetPath, router])

  if (targetPath) {
    return <div className="p-6 text-xs text-muted-foreground">กำลังเปิดหน้าจอ...</div>
  }

  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดหน้าจอ...</div>}>
      <AS400ProgramRenderer
        systemNumber={14}
        systemFolder="gl"
        slug={resolvedParams.slug}
      />
    </Suspense>
  )
}
