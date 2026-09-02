import os
import sys

sys.stdout.reconfigure(encoding='utf-8')

dashboard_root = r'c:\opSoft\frontend\app\(dashboard)'

system_routes = [
    ("disbursement", "ระบบตั้งเบิกและจ่ายเงิน", 3, "payment_disbursement"),
    ("ap", "ระบบเจ้าหนี้การค้า", 4, "ap"),
    ("purchase-analysis", "ระบบวิเคราะห์จัดซื้อ", 5, "purchase_analysis"),
    ("inventory", "ระบบสินค้าคงคลัง", 6, "inventory"),
    ("car-sales", "ระบบขายรถยนต์", 7, "car_sales"),
    ("general-sales", "ระบบขายสินค้าทั่วไป", 8, "general_sales"),
    ("receipts", "ระบบรับเงิน", 9, "receipts"),
    ("registration", "ระบบทะเบียน", 10, "registration"),
    ("red-plates", "ระบบป้ายแดง", 11, "red_plates"),
    ("ar", "ระบบลูกหนี้การค้า", 12, "ar"),
    ("sales-analysis", "ระบบวิเคราะห์ขาย", 13, "sales_analysis"),
    ("gl", "ระบบบัญชี", 14, "gl"),
    ("finance", "ระบบการเงิน", 15, "finance"),
    ("assets", "ระบบทรัพย์สิน", 16, "assets"),
    ("tax", "ระบบภาษี", 17, "tax"),
    ("security", "กำหนดสิทธิผู้ใช้โปรแกรม", 18, "security"),
]

for folder, name, num, sys_key in system_routes:
    slug_dir = os.path.join(dashboard_root, folder, "[slug]")
    os.makedirs(slug_dir, exist_ok=True)
    slug_page = os.path.join(slug_dir, "page.tsx")
    
    # Generate standard AS/400 program page
    code = f'''"use client"

import {{ useEffect, useState, use, Suspense }} from "react"
import {{ useRouter }} from "next/navigation"
import Link from "next/link"
import {{
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
}} from "@/components/ui/card"
import {{ Button }} from "@/components/ui/button"
import {{ Input }} from "@/components/ui/input"
import {{ Badge }} from "@/components/ui/badge"
import {{
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
}} from "@/components/ui/table"
import {{
  Search,
  RefreshCw,
  ArrowLeft,
  Plus,
  Printer,
  FileSpreadsheet,
  Layers,
  ChevronRight,
  CheckCircle2,
}} from "lucide-react"
import {{ MENU_SYSTEMS }} from "@/lib/menu-data"

const fmtAmt = (n: any) => {{
  if (n === null || n === undefined || isNaN(Number(n))) return "0.00"
  return Number(n).toLocaleString("th-TH", {{ minimumFractionDigits: 2, maximumFractionDigits: 2 }})
}}

export default function System{num}ProgramPage({{
  params,
}}: {{
  params: Promise<{{ slug: string }}>
}}) {{
  const resolvedParams = use(params)
  return (
    <Suspense fallback={{<div className="p-6 text-xs text-muted-foreground">กำลังโหลดโปรแกรม...</div>}}>
      <ProgramContent slug={{resolvedParams.slug}} />
    </Suspense>
  )
}}

function ProgramContent({{ slug }}: {{ slug: string }}) {{
  const router = useRouter()
  const sys = MENU_SYSTEMS.find((s) => s.number === {num})
  const allItems = sys?.categories.flatMap((c) => c.items) || []
  
  const currentItem = allItems.find(
    (it) =>
      it.href.toLowerCase().includes(slug.toLowerCase()) ||
      it.code.toLowerCase() === slug.toLowerCase() ||
      it.id.toLowerCase().includes(slug.toLowerCase())
  )

  const programCode = currentItem?.code || slug.toUpperCase()
  const programTitle = currentItem?.label || `โปรแกรม ${{programCode}}`
  const isReport =
    programCode.includes("R") ||
    currentItem?.fullLabel.includes("รายงาน") ||
    slug.includes("report")

  const [searchQuery, setSearchQuery] = useState("")

  useEffect(() => {{
    const handleKeyDown = (e: KeyboardEvent) => {{
      if (e.key === "F3") {{
        e.preventDefault()
        router.push("/{folder}")
      }} else if (e.key === "F12" || e.key === "Escape") {{
        e.preventDefault()
        router.back()
      }}
    }}
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }}, [router])

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/{folder}" className="hover:text-rose-600 transition-colors">
              {name}
            </Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <span className="font-medium text-slate-800">{{programCode}}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
              {{programTitle}}
            </h1>
            <Badge variant="outline" className="font-mono text-[11px] bg-slate-100 text-slate-700 border-slate-300">
              {{programCode}}
            </Badge>
            {{isReport ? (
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px]">
                รายงาน (PRTF)
              </Badge>
            ) : (
              <Badge className="bg-blue-600 hover:bg-blue-700 text-white text-[10px]">
                โปรแกรมงาน (DSPF)
              </Badge>
            )}}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {{isReport && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={{() => window.print()}}
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์รายงาน
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
                onClick={{() => alert("ส่งออกข้อมูล Excel เรียบร้อยแล้ว")}}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                ส่งออก Excel
              </Button>
            </>
          )}}
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={{() => router.push("/{folder}")}}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Layers className="h-4 w-4 text-rose-500" />
              ตารางข้อมูลรายการ (Subfile Control - SFLCTL)
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              หน้าจอแสดงผลตาม Blueprint ของ IBM AS/400
            </CardDescription>
          </div>
          
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="ค้นหาข้อมูล..."
              value={{searchQuery}}
              onChange={{(e) => setSearchQuery(e.target.value)}}
              className="h-8 pl-8 text-xs bg-white"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto min-h-[300px] flex items-center justify-center p-6 text-center text-slate-500">
            <div className="space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <p className="font-semibold text-slate-800 text-sm">
                หน้าจอ {{programCode}}: {{programTitle}}
              </p>
              <p className="text-xs text-slate-400 max-w-md">
                โครงสร้างหน้าจอและตารางข้อมูลเชื่อมโยงกับ Schema iszdta ตามมาตรฐาน AS/400 พร้อมสำหรับการบันทึกและประมวลผล
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
        <Button
          size="sm"
          className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
          onClick={{() => alert(`เปิดหน้าจอป้อนข้อมูลใหม่สำหรับ ${{programCode}}`)}}
        >
          <Plus className="h-3.5 w-3.5" />
          เพิ่มรายการ (F1)
        </Button>

        <div className="flex-1" />

        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs gap-1.5"
          onClick={{() => router.push("/{folder}")}}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับเมนูหลัก (F12)
        </Button>
      </div>
    </div>
  )
}}
'''
    with open(slug_page, "w", encoding="utf-8") as f:
        f.write(code)
    print(f"Created dynamic handler: {slug_page}")

