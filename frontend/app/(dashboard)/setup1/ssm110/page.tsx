import Link from "next/link"
import { Tag, ArrowLeft, ArrowRight, Info } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"

export default function SSM110Page() {
  return (
    <div className="space-y-6 max-w-2xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2">
        <Link href="/dashboard" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> หน้าหลัก
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <Link href="/setup1" className="text-xs text-muted-foreground hover:text-foreground transition-colors">กำหนดค่าเริ่มต้นระบบ</Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-xs font-medium text-foreground">SSM110</span>
      </div>

      {/* Header */}
      <div className="border-b pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
            <Tag className="h-5 w-5 text-rose-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">ปรับปรุงรหัสเริ่มต้นของระบบ</h1>
            <p className="text-xs text-muted-foreground mt-0.5">SSM110 — System Initial Codes</p>
          </div>
          <Badge variant="outline" className="ml-auto font-mono text-[10px] bg-rose-500/5 text-rose-600 border-rose-500/20">SSM110</Badge>
        </div>
      </div>

      {/* Info Card */}
      <Card className="border-blue-200/60 bg-blue-50/40 dark:border-blue-800/40 dark:bg-blue-950/20">
        <CardContent className="p-4 flex gap-3">
          <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">เกี่ยวกับเมนูนี้</p>
            <p className="text-xs text-blue-600/80 dark:text-blue-300/70 leading-relaxed">
              เมนู SSM110 ใช้สำหรับกำหนดรหัสหลักและรหัสย่อยที่ใช้ในระบบบัญชีและการผลิต เช่น รหัสสาขา รหัสแผนก รหัสประเภทเอกสาร
              ในระบบใหม่นี้ ฟังก์ชันนี้ถูกรวมอยู่ในหน้า <strong>รหัสหลักเข้าระบบ</strong>
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Action Card */}
      <Link href="/codes">
        <Card className="group cursor-pointer hover:shadow-md hover:border-rose-300 transition-all duration-200">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center group-hover:bg-rose-500/20 transition-colors">
              <Tag className="h-5 w-5 text-rose-500" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground group-hover:text-rose-600 transition-colors">ไปยังหน้ารหัสหลักเข้าระบบ</p>
              <p className="text-xs text-muted-foreground mt-0.5">จัดการรหัสหลัก (Main Codes) และรหัสย่อย (Sub Codes) ทั้งหมด</p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground/40 group-hover:text-rose-500 group-hover:translate-x-0.5 transition-all" />
          </CardContent>
        </Card>
      </Link>

      {/* Back */}
      <div>
        <Link href="/setup1">
          <button className="flex items-center gap-2 px-4 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md border border-border/50 transition-all">
            <ArrowLeft className="h-3.5 w-3.5" /> กลับสู่เมนู Setup1
          </button>
        </Link>
      </div>
    </div>
  )
}
