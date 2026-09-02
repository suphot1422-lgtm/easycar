import os
import sys

sys.stdout.reconfigure(encoding='utf-8')

dashboard_root = r'c:\opSoft\frontend\app\(dashboard)'

systems = [
    ("disbursement", 3),
    ("ap", 4),
    ("purchase-analysis", 5),
    ("inventory", 6),
    ("car-sales", 7),
    ("general-sales", 8),
    ("receipts", 9),
    ("registration", 10),
    ("red-plates", 11),
    ("ar", 12),
    ("sales-analysis", 13),
    ("gl", 14),
    ("finance", 15),
    ("assets", 16),
    ("tax", 17),
    ("security", 18),
]

for folder, num in systems:
    slug_file = os.path.join(dashboard_root, folder, "[slug]", "page.tsx")
    
    code = f'''"use client"

import {{ use, Suspense }} from "react"
import {{ AS400ProgramRenderer }} from "@/components/AS400ProgramRenderer"

export default function System{num}ProgramPage({{
  params,
}}: {{
  params: Promise<{{ slug: string }}>
}}) {{
  const resolvedParams = use(params)
  return (
    <Suspense fallback={{<div className="p-6 text-xs text-muted-foreground">กำลังโหลดโปรแกรม AS/400...</div>}}>
      <AS400ProgramRenderer
        systemNumber={{{num}}}
        systemFolder="{folder}"
        slug={{resolvedParams.slug}}
      />
    </Suspense>
  )
}}
'''
    with open(slug_file, "w", encoding="utf-8") as f:
        f.write(code)
    print(f"Updated {slug_file}")

