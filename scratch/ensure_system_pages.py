import os
import sys

sys.stdout.reconfigure(encoding='utf-8')

dashboard_root = r'c:\opSoft\frontend\app\(dashboard)'

system_routes = [
    ("setup1", "กำหนดค่าเริ่มต้นระบบ", "1"),
    ("purchasing", "ระบบจัดซื้อและรับสินค้า", "2"),
    ("disbursement", "ระบบตั้งเบิกและจ่ายเงิน", "3"),
    ("ap", "ระบบเจ้าหนี้การค้า", "4"),
    ("purchase-analysis", "ระบบวิเคราะห์จัดซื้อ", "5"),
    ("inventory", "ระบบสินค้าคงคลัง", "6"),
    ("car-sales", "ระบบขายรถยนต์", "7"),
    ("general-sales", "ระบบขายสินค้าทั่วไป", "8"),
    ("receipts", "ระบบรับเงิน", "9"),
    ("registration", "ระบบทะเบียน", "10"),
    ("red-plates", "ระบบป้ายแดง", "11"),
    ("ar", "ระบบลูกหนี้การค้า", "12"),
    ("sales-analysis", "ระบบวิเคราะห์ขาย", "13"),
    ("gl", "ระบบบัญชี", "14"),
    ("finance", "ระบบการเงิน", "15"),
    ("assets", "ระบบทรัพย์สิน", "16"),
    ("tax", "ระบบภาษี", "17"),
    ("security", "กำหนดสิทธิผู้ใช้โปรแกรม", "18"),
]

for folder, name, num in system_routes:
    dir_path = os.path.join(dashboard_root, folder)
    page_file = os.path.join(dir_path, "page.tsx")
    
    if not os.path.exists(dir_path):
        os.makedirs(dir_path, exist_ok=True)
        print(f"Created directory: {folder}")
    
    if not os.path.exists(page_file):
        page_content = f'''"use client"

import Link from "next/link"
import {{ MENU_SYSTEMS }} from "@/lib/menu-data"
import {{ Card, CardContent, CardDescription, CardHeader, CardTitle }} from "@/components/ui/card"
import {{ Folder, FileText, ArrowRight }} from "lucide-react"

export default function System{num}Page() {{
  const system = MENU_SYSTEMS.find((s) => s.number === {num})

  if (!system) {{
    return (
      <div className="p-8 text-center text-slate-400">
        ไม่พบข้อมูลระบบที่ {num}
      </div>
    )
  }}

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-slate-900 text-rose-400 font-mono font-bold flex items-center justify-center text-sm shadow-sm">
            {num}
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              {{system.name}}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              โครงสร้างระบบงาน AS/400 (รวม {{system.categories.length}} หมวดหมู่, {{system.categories.reduce((acc, c) => acc + c.items.length, 0)}} รายการ)
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {{system.categories.map((cat) => (
          <Card key={{cat.id}} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 bg-slate-50/50 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Folder className="h-4 w-4 text-rose-500" />
                {{cat.name}}
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                จำนวน {{cat.items.length}} รายการ
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 divide-y divide-slate-100">
              {{cat.items.map((item) => (
                <Link
                  key={{item.id}}
                  href={{item.href}}
                  className="py-2 flex items-center justify-between text-xs text-slate-700 hover:text-rose-600 group transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <FileText className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-500 shrink-0" />
                    <span className="truncate">{{item.label}}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {{item.code && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 group-hover:border-rose-300 group-hover:bg-rose-50 group-hover:text-rose-700">
                        {{item.code}}
                      </span>
                    )}}
                    <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              ))}}
            </CardContent>
          </Card>
        ))}}
      </div>
    </div>
  )
}}
'''
        with open(page_file, "w", encoding="utf-8") as f:
            f.write(page_content)
        print(f"Created page: {page_file}")
    else:
        print(f"Page already exists: {page_file}")

