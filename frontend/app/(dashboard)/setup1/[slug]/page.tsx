import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AS400ProgramRenderer } from "@/components/AS400ProgramRenderer"

// Mapping of program slugs to dedicated screens or reports in setup1
const SLUG_REDIRECTS: Record<string, string> = {
  // Master entry screens
  ssm110: "/setup1/ssm110",
  ssm110c: "/setup1/ssm110",
  ssm111: "/setup1/ssm111",
  ssm111c: "/setup1/ssm111",
  ssm120: "/setup1/ssm120?tab=customer",
  ssm120c: "/setup1/ssm120?tab=customer",
  ssm130: "/setup1/ssm130",
  ssm130c: "/setup1/ssm130",
  ssm160: "/setup1/ssm160",
  ssm160c: "/setup1/ssm160",
  ssm170: "/setup1/ssm170",
  ssm170c: "/setup1/ssm170",
  ssm180: "/setup1/ssm180",
  ssm180c: "/setup1/ssm180",
  ssm200: "/setup1/ssm200",
  ssm200c: "/setup1/ssm200",
  ssm210: "/setup1/ssm210",
  ssm210c: "/setup1/ssm210",
  ssm220: "/setup1/ssm220",
  ssm220c: "/setup1/ssm220",
  ssm230: "/setup1/ssm230",
  ssm230c: "/setup1/ssm230",
  ssm250: "/setup1/ssm250",
  ssm250c: "/setup1/ssm250",
  ssm260: "/setup1/ssm260",
  ssm260c: "/setup1/ssm260",

  // Reports
  ssr110: "/setup1/reports?r=ssr110",
  ssr110c: "/setup1/reports?r=ssr110",
  ssr120: "/setup1/reports?r=ssr120",
  ssr120c: "/setup1/reports?r=ssr120",
  ssr121: "/setup1/reports?r=ssr121",
  ssr121c: "/setup1/reports?r=ssr121",
  ssr130: "/setup1/reports?r=ssr130",
  ssr130c: "/setup1/reports?r=ssr130",
  ssr140: "/setup1/reports?r=ssr140",
  ssr140c: "/setup1/reports?r=ssr140",
  ssr160: "/setup1/reports?r=ssr160",
  ssr160c: "/setup1/reports?r=ssr160",
  icr310: "/setup1/reports?r=ir310",
  icr310c: "/setup1/reports?r=ir310",
  icr210: "/setup1/reports?r=ir210",
  icr210c: "/setup1/reports?r=ir210",
  ssr180: "/setup1/reports?r=ssr180",
  ssr180c: "/setup1/reports?r=ssr180",
  ssr210: "/setup1/reports?r=ssr210",
  ssr210c: "/setup1/reports?r=ssr210",
  ssr230: "/setup1/reports?r=ssr230",
  ssr230c: "/setup1/reports?r=ssr230",
}

export default async function Setup1ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const normalizedSlug = (slug || "").toLowerCase()

  if (SLUG_REDIRECTS[normalizedSlug]) {
    redirect(SLUG_REDIRECTS[normalizedSlug])
  }

  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดโปรแกรม AS/400...</div>}>
      <AS400ProgramRenderer
        systemNumber={1}
        systemFolder="setup1"
        slug={slug}
      />
    </Suspense>
  )
}
