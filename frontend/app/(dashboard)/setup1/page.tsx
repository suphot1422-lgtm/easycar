"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Settings, Hash, Users, Package, Target, Warehouse,
  Car, CreditCard, Receipt, FileText, TrendingDown,
  ShoppingCart, Printer, ArrowLeft, ChevronRight
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

interface SetupMenuItem {
  no: number
  label: string
  labelEn: string
  code: string
  href: string
  icon: React.ReactNode
  color: string
  bgColor: string
  status: "active" | "wip"
  description: string
}

const menuItems: SetupMenuItem[] = [
  {
    no: 1,
    label: "ปรับปรุงรหัสเริ่มต้นของระบบ",
    labelEn: "System Initial Codes",
    code: "SSM110",
    href: "/setup1/ssm110",

    icon: <Settings className="h-5 w-5" />,
    color: "text-rose-500",
    bgColor: "bg-rose-500/10 border-rose-500/20",
    status: "active",
    description: "กำหนดรหัสหลัก บริษัท สาขา สกุลเงิน และค่าตั้งต้นระบบ"
  },
  {
    no: 2,
    label: "ปรับปรุงเลขที่ระบบเอกสาร",
    labelEn: "Document Numbers Setup",
    code: "SSM111",
    href: "/setup1/ssm111",
    icon: <Hash className="h-5 w-5" />,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10 border-blue-500/20",
    status: "active",
    description: "กำหนด Running Number สำหรับเอกสารแต่ละประเภท"
  },
  {
    no: 3,
    label: "กำหนดรหัสและรายละเอียดเจ้าหนี้/ลูกหนี้",
    labelEn: "Vendors & Customers Master",
    code: "SSM120",
    href: "/setup1/ssm120",
    icon: <Users className="h-5 w-5" />,
    color: "text-emerald-500",
    bgColor: "bg-emerald-500/10 border-emerald-500/20",
    status: "active",
    description: "ข้อมูลรายละเอียดผู้ขาย/เจ้าหนี้การค้า และข้อมูลลูกหนี้"
  },
  {
    no: 4,
    label: "ปรับปรุงรหัสและรายละเอียดสินค้า/วัตถุดิบ",
    labelEn: "Product & Material Master",
    code: "SSM130",
    href: "/setup1/ssm130",
    icon: <Package className="h-5 w-5" />,
    color: "text-amber-500",
    bgColor: "bg-amber-500/10 border-amber-500/20",
    status: "active",
    description: "ข้อมูล Master สินค้า รถยนต์ อะไหล่ และวัตถุดิบ"
  },
  {
    no: 5,
    label: "กำหนดเป้ายอดขายระบบวิเคราะห์การขาย",
    labelEn: "Sales Target Analysis",
    code: "SSM160",
    href: "/setup1/ssm160",
    icon: <Target className="h-5 w-5" />,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10 border-purple-500/20",
    status: "active",
    description: "กำหนดเป้าหมายยอดขายรายเดือน/รายปี ต่อสาขา"
  },
  {
    no: 6,
    label: "กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง",
    labelEn: "Opening Inventory Values",
    code: "SSM170",
    href: "/setup1/ssm170",
    icon: <Warehouse className="h-5 w-5" />,
    color: "text-orange-500",
    bgColor: "bg-orange-500/10 border-orange-500/20",
    status: "active",
    description: "กำหนดมูลค่าสินค้าคงคลังยกมาต้นงวด"
  },
  {
    no: 7,
    label: "ปรับปรุงรหัสและรายละเอียด Frame No.",
    labelEn: "Frame Number Registry",
    code: "SSM180",
    href: "/setup1/ssm180",
    icon: <Car className="h-5 w-5" />,
    color: "text-cyan-500",
    bgColor: "bg-cyan-500/10 border-cyan-500/20",
    status: "active",
    description: "ทะเบียน Frame No. และรายละเอียดรถยนต์"
  },
  {
    no: 8,
    label: "บันทึก/แก้ไข ยอดค้างชำระลูกหนี้",
    labelEn: "AR Outstanding Balance",
    code: "SSM200",
    href: "/setup1/ssm200",
    icon: <CreditCard className="h-5 w-5" />,
    color: "text-teal-500",
    bgColor: "bg-teal-500/10 border-teal-500/20",
    status: "active",
    description: "บันทึกยอดค้างชำระลูกหนี้ยกมา"
  },
  {
    no: 9,
    label: "บันทึก/แก้ไข การชำระยอดค้างชำระของลูกหนี้",
    labelEn: "AR Payment Entry",
    code: "SSM210",
    href: "/setup1/ssm210",
    icon: <Receipt className="h-5 w-5" />,
    color: "text-green-500",
    bgColor: "bg-green-500/10 border-green-500/20",
    status: "active",
    description: "บันทึกการชำระยอดค้างชำระของลูกหนี้"
  },
  {
    no: 10,
    label: "บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้",
    labelEn: "AP Outstanding Balance",
    code: "SSM220",
    href: "/setup1/ssm220",
    icon: <FileText className="h-5 w-5" />,
    color: "text-indigo-500",
    bgColor: "bg-indigo-500/10 border-indigo-500/20",
    status: "active",
    description: "บันทึกยอดค้างชำระเจ้าหนี้ยกมา"
  },
  {
    no: 11,
    label: "บันทึก/แก้ไข การชำระยอดค้างชำระเจ้าหนี้",
    labelEn: "AP Payment Entry",
    code: "SSM230",
    href: "/setup1/ssm230",
    icon: <TrendingDown className="h-5 w-5" />,
    color: "text-violet-500",
    bgColor: "bg-violet-500/10 border-violet-500/20",
    status: "active",
    description: "บันทึกการชำระยอดค้างชำระเจ้าหนี้"
  },
  {
    no: 12,
    label: "บันทึก/แก้ไข ยอดค้างภาษีซื้อ",
    labelEn: "Input Tax Outstanding",
    code: "SSM250",
    href: "/setup1/ssm250",
    icon: <ShoppingCart className="h-5 w-5" />,
    color: "text-pink-500",
    bgColor: "bg-pink-500/10 border-pink-500/20",
    status: "active",
    description: "บันทึกยอดค้างภาษีซื้อที่ยังไม่ได้ชำระ"
  },
  {
    no: 14,
    label: "บันทึก ถอนจองนำออกจากระบบ",
    labelEn: "Withdraw Reservation Setup",
    code: "SSM260",
    href: "/setup1/ssm260",
    icon: <ShoppingCart className="h-5 w-5" />,
    color: "text-rose-500",
    bgColor: "bg-rose-500/10 border-rose-500/20",
    status: "active",
    description: "บันทึกถอนการจองและนำออกจากระบบงาน"
  },
  {
    no: 15,
    label: "กำหนดวันที่บันทึกข้อมูล",
    labelEn: "Lock Entry Date Setup",
    code: "SSM110",
    href: "/setup1",
    icon: <Settings className="h-5 w-5" />,
    color: "text-rose-500",
    bgColor: "bg-rose-500/10 border-rose-500/20",
    status: "active",
    description: "กำหนดวันที่ปิดบันทึกระบบย่อยต่างๆ (Lock Date)"
  },
  {
    no: 22,
    label: "ไปหน้าจอพิมพ์รายงาน",
    labelEn: "Reports Printer Menu",
    code: "SSR",
    href: "/setup1/reports",
    icon: <Printer className="h-5 w-5" />,
    color: "text-gray-400",
    bgColor: "bg-gray-500/10 border-gray-500/20",
    status: "active",
    description: "พิมพ์รายงานและส่งออกข้อมูลการตั้งค่าระบบ"
  },
]

export default function Setup1Page() {
  const router = useRouter()
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            หน้าหลัก
          </Link>
          <span className="text-muted-foreground/40">/</span>
          <span className="text-xs font-medium text-foreground">กำหนดค่าเริ่มต้นระบบ</span>
        </div>
        <Badge variant="outline" className="font-mono text-[10px] bg-rose-500/5 text-rose-600 border-rose-500/20">
          SETUP1
        </Badge>
      </div>

      {/* Title Block */}
      <div className="border-b pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
            <Settings className="h-5 w-5 text-rose-500" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">กำหนดค่าเริ่มต้นระบบ</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              System Initial Setup — เมนูตั้งค่าทั้งหมด {menuItems.length} รายการ (อ้างอิง AS400 Menu: Setup1)
            </p>
          </div>
        </div>
      </div>

      {/* AS400-style instruction bar — F-keys as clickable buttons */}
      <div className="bg-muted/30 border border-border/50 rounded-md px-4 py-2 flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-mono text-muted-foreground mr-2">กรุณาเลือกหัวข้อที่ต้องการ</span>
        <Button variant="outline" size="sm" className="h-6 text-[10px] px-2" onClick={() => router.push("/dashboard")}>
          ออก (F3)
        </Button>
        <Button variant="outline" size="sm" className="h-6 text-[10px] px-2" onClick={() => router.push("/dashboard")}>
          หน้าหลัก (F12)
        </Button>
      </div>

      {/* Menu Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {menuItems.map((item) => (
          <Link key={item.no} href={item.href}>
            <Card className="group cursor-pointer hover:shadow-md transition-all duration-200 hover:border-border border bg-card h-full">
              <CardContent className="p-4 flex items-start gap-3">
                {/* Number Badge */}
                <div className="shrink-0 w-7 h-7 rounded-md bg-muted/80 flex items-center justify-center text-[11px] font-mono font-bold text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                  {item.no}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <p className="text-xs font-semibold text-foreground leading-snug group-hover:text-primary transition-colors">
                        {item.label}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0 mt-0.5 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                  </div>

                  {/* Footer */}
                  <div className="flex items-center gap-2 mt-2.5 pt-2.5 border-t border-border/40">
                    <div className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border ${item.bgColor} ${item.color}`}>
                      {item.icon}
                      {item.code}
                    </div>
                    <span className="text-[9px] text-muted-foreground truncate">{item.labelEn}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Back to Main */}
      <div className="flex justify-start pt-2">
        <Link href="/dashboard">
          <button className="flex items-center gap-2 px-4 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md border border-border/50 transition-all">
            <ArrowLeft className="h-3.5 w-3.5" />
            99. กลับสู่หน้าจอหลัก
          </button>
        </Link>
      </div>
    </div>
  )
}
