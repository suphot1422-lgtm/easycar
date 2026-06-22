"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  ChevronDown, ChevronRight, Search, Layers, LogOut, Settings,
  Tag, FileText, Users, UserCheck, Car, Target, TrendingUp, Sliders,
  Hash, Navigation, FileSpreadsheet, ShieldAlert, Building, BadgeDollarSign, Wallet
} from "lucide-react"
import { cn } from "@/lib/utils"

interface MenuItem {
  label: string
  href?: string
  badge?: string
}

interface MenuSection {
  id: string
  label: string
  icon: React.ReactNode
  children?: MenuItem[]
  href?: string
}

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    initialization: true, // Expand initialization by default
    init_entry: true,     // Expand "บันทึกข้อมูล" by default
  })

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleSectionClick = (id: string) => {
    toggleExpand(id)
    router.push("/dashboard")
  }

  const menuSections: MenuSection[] = [
    {
      id: "initialization",
      label: "กำหนดค่าเริ่มต้นระบบ",
      icon: <Settings className="h-4 w-4 text-rose-500" />,
      children: [
        { label: "รหัสหลักเข้าระบบ", href: "/codes", badge: "CT" },
        { label: "เลขที่เอกสาร", href: "/doc-numbers", badge: "NB" },
        { label: "รหัสเจ้าหนี้", href: "/creditors", badge: "VM" },
        { label: "รหัสลูกหนี้", href: "/debtors", badge: "CM" },
        { label: "รหัสรถยนต์/อุปกรณ์/พัสดุ", href: "/items", badge: "PM" },
        { label: "เป้ายอดขายสินค้า", href: "/setup1/ssm160", badge: "BG1" },
        { label: "กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง", href: "/setup1/ssm170", badge: "IM" },
        { label: "ปรับปรุงรหัสและรายละเอียด Frame No.", href: "/setup1/ssm180", badge: "AUT" },
        { label: "บันทึก/แก้ไข ยอดค้างชำระลูกหนี้", href: "/setup1/ssm200", badge: "AR" },
        { label: "บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้", href: "/setup1/ssm210", badge: "AR" },
        { label: "บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้", href: "/setup1/ssm220", badge: "AP" },
        { label: "บันทึก/แก้ไข การชำระยอดค้างชำระเจ้าหนี้", href: "/setup1/ssm230", badge: "AP" },
        { label: "บันทึก/แก้ไข ยอดค้างภาษีซื้อ", href: "/setup1/ssm250", badge: "TX" },
        { label: "กำหนดวันที่บันทึกข้อมูล", href: "/setup1/ssm110", badge: "DT" },
        { label: "พิมพ์รายงานการตั้งค่าระบบ", href: "/setup1/ssm260", badge: "RP" },
        { label: "ตารางค่านำส่งรถใหม่", href: "/dashboard?open=shipping_rates" },
        { label: "ตารางค่าจดทะเบียนรุ่นรถยนต์", href: "/dashboard?open=reg_fees" },
        { label: "ทะเบียนป้ายแดง", href: "/red-plates", badge: "RM" },
        { label: "รหัสและชื่อที่อยู่บริษัท ตามทะเบียนผู้เสียภาษี", href: "/company-tax", badge: "CM3" }
      ]
    },
    {
      id: "purchasing",
      label: "ระบบจัดซื้อ",
      icon: <FileText className="h-4 w-4 text-blue-500" />,
      children: [
        { label: "บันทึกใบขอสั่งซื้อ", href: "/dashboard?open=purchasing" },
        { label: "บันทึกใบสั่งซื้อ", href: "/dashboard?open=purchasing" },
        { label: "บันทึกใบรับสินค้า ตามใบสั่งซื้อ", href: "/dashboard?open=purchasing" },
        { label: "บันทึกใบรับสินค้า ไม่มีใบสั่งซื้อ", href: "/dashboard?open=purchasing" },
        { label: "บันทึกใบเดบิตโน้ต ใบเครดิตโน้ต", href: "/dashboard?open=purchasing" },
        { label: "บันทึกอนุมัติวงเงิน ใบกำกับภาษี", href: "/dashboard?open=purchasing" },
        { label: "บันทึกใบรับรถ ตามใบAssign", href: "/dashboard?open=purchasing" }
      ]
    },
    {
      id: "ap",
      label: "ระบบเจ้าหนี้การค้า",
      icon: <Users className="h-4 w-4 text-emerald-500" />,
      children: [
        { label: "ยอดค้างชำระเจ้าหนี้", href: "/setup1/ssm220", badge: "AP" },
        { label: "เชื่อมกับรหัสเจ้าหนี้", href: "/dashboard?open=ap_balances" }
      ]
    },
    {
      id: "purchase_analysis",
      label: "ระบบวิเคราะห์จัดซื้อ",
      icon: <TrendingUp className="h-4 w-4 text-indigo-500" />,
      children: [
        { label: "วิเคราะห์การสั่งซื้อประจำเดือน", href: "/dashboard?open=purchase_analysis" }
      ]
    },
    {
      id: "inventory",
      label: "ระบบสินค้าคงคลัง",
      icon: <Car className="h-4 w-4 text-amber-500" />,
      children: [
        { label: "รับรถเข้าอู่ต่อเติม", href: "/dashboard?open=inventory" },
        { label: "โอนรถออกจาก อู่ต่อเติม", href: "/dashboard?open=inventory" },
        { label: "รับรถจากอู่ต่อเติม", href: "/dashboard?open=inventory" },
        { label: "รับรถจากบริษัทขนส่ง", href: "/dashboard?open=inventory" },
        { label: "โอนออกระหว่างสาขา", href: "/dashboard?open=inventory" },
        { label: "ข้อมูลของ ระบบสินค้าคงคลัง", href: "/dashboard?open=inventory" }
      ]
    },
    {
      id: "car_sales",
      label: "ระบบขายรถยนต์",
      icon: <Car className="h-4 w-4 text-red-500" />,
      children: [
        { label: "ประวัติลูกค้า", href: "/dashboard?open=car_sales" },
        { label: "ประวัติผู้ค้ำประกัน", href: "/dashboard?open=car_sales" },
        { label: "ใบขอซื้อรถยนต์", href: "/dashboard?open=car_sales" },
        { label: "ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง", href: "/dashboard?open=car_sales" },
        { label: "อนุมัติติดตั้ง อุปกรณ์ตกแต่ง", href: "/dashboard?open=car_sales" },
        { label: "เงินรับแทนล่วงหน้า", href: "/dashboard?open=car_sales" },
        { label: "การอนุมัติขายรถยนต์", href: "/dashboard?open=car_sales" }
      ]
    },
    {
      id: "general_sales",
      label: "ระบบขายสินค้าทั่วไป",
      icon: <Sliders className="h-4 w-4 text-slate-500" />,
      children: [
        { label: "ใบรับคำสั่งซื้อ", href: "/dashboard?open=general_sales" },
        { label: "ใบส่งสินค้า ตามใบสั่งซื้อ", href: "/dashboard?open=general_sales" },
        { label: "ใบส่งสินค้า ไม่มีใบสั่งซื้อ", href: "/dashboard?open=general_sales" },
        { label: "ใบเดบิตโน้ต ใบเครดิตโน้ต", href: "/dashboard?open=general_sales" }
      ]
    },
    {
      id: "receipt",
      label: "ระบบรับเงิน",
      icon: <BadgeDollarSign className="h-4 w-4 text-teal-500" />,
      children: [
        { label: "การรับเงิน", href: "/dashboard?open=receipt" },
        { label: "การรับเงินดาวน์ คงค้าง", href: "/dashboard?open=receipt" },
        { label: "นำฝากเช็ค เข้าธนาคาร", href: "/dashboard?open=receipt" },
        { label: "รับเช็คใบใหม่ (เปลี่ยนเช็ค)", href: "/dashboard?open=receipt" }
      ]
    },
    {
      id: "registration",
      label: "ระบบทะเบียน",
      icon: <FileSpreadsheet className="h-4 w-4 text-cyan-500" />,
      children: [
        { label: "รับเงินมัดจำป้ายแดง", href: "/dashboard?open=registration" },
        { label: "เบิกเงินทดรองจ่าย", href: "/dashboard?open=registration" }
      ]
    },
    {
      id: "registration_out",
      label: "ระบบทะเบียน (จ่ายงานนอก)",
      icon: <Navigation className="h-4 w-4 text-emerald-500" />,
      children: [
        { label: "จดทะเบียน ส่งงานนอก", href: "/dashboard?open=registration_out" },
        { label: "รับทะเบียน จากงานนอก", href: "/dashboard?open=registration_out" },
        { label: "รับคู่มือรถ จากงานนอก", href: "/dashboard?open=registration_out" }
      ]
    },
    {
      id: "red_plates_sys",
      label: "ระบบป้ายแดง",
      icon: <ShieldAlert className="h-4 w-4 text-rose-500" />,
      children: [
        { label: "รับเงินมัดจำป้ายแดง", href: "/dashboard?open=red_plates" },
        { label: "เบิกเงินทดรองจ่าย", href: "/dashboard?open=red_plates" },
        { label: "คืนเงินทดรองจ่าย", href: "/dashboard?open=red_plates" }
      ]
    },
    {
      id: "commission",
      label: "ระบบคิดค่าคอมมิสชั่น",
      icon: <Target className="h-4 w-4 text-indigo-500" />,
      children: [
        { label: "คะแนนรถยนต์ แต่ละรุ่น", href: "/dashboard?open=commission" },
        { label: "อัตราการจ่ายผล ตอบแทนต่อคะแนน", href: "/dashboard?open=commission" },
        { label: "เป้ายอดขายต่อสาขา", href: "/dashboard?open=commission" },
        { label: "เป้าต่ำสุดยอดขาย พนักงานขาย", href: "/dashboard?open=commission" },
        { label: "อัตราจ่ายผลตอบแทน พนักงานต่อคัน", href: "/dashboard?open=commission" },
        { label: "อัตราจ่ายผลตอบแทน พิเศษ ตามรุ่น", href: "/dashboard?open=commission" },
        { label: "อัตราจ่ายผลตอบแทน พิเศษตามไฟแนนท์", href: "/dashboard?open=commission" },
        { label: "ปรับปรุง การจ่ายผลตอบแทน", href: "/dashboard?open=commission" },
        { label: "ประมวลผล ก่อนปรับปรุงรายงาน", href: "/dashboard?open=commission" },
        { label: "ประมวลผล หลังปรับปรุงรายงาน", href: "/dashboard?open=commission" }
      ]
    },
    {
      id: "ar",
      label: "ระบบลูกหนี้การค้า",
      icon: <Wallet className="h-4 w-4 text-purple-500" />,
      children: [
        { label: "บันทึก/แก้ไข ยอดค้างชำระลูกหนี้", href: "/setup1/ssm200", badge: "AR" },
        { label: "บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้", href: "/setup1/ssm210", badge: "AR" },
        { label: "เชื่อมกับรหัสลูกหนี้", href: "/dashboard?open=ar_balances" }
      ]
    },
    {
      id: "sales_analysis",
      label: "ระบบวิเคราะห์ขาย",
      icon: <TrendingUp className="h-4 w-4 text-emerald-500" />,
      children: [
        { label: "วิเคราะห์ยอดขายประจำเดือน", href: "/dashboard?open=sales_analysis" }
      ]
    },
    {
      id: "accounting",
      label: "ระบบบัญชี",
      icon: <Building className="h-4 w-4 text-cyan-500" />,
      children: [
        { label: "บันทึก รหัสเริ่มต้นระบบ", href: "/dashboard?open=accounting" },
        { label: "บันทึกแผนผังองค์กร", href: "/dashboard?open=accounting" },
        { label: "บันทึกผังรหัสบัญชี", href: "/dashboard?open=accounting" },
        { label: "บันทึกผังลงบัญชี ของประเภทสมุด", href: "/dashboard?open=accounting" },
        { label: "บันทึกตั้งเป้าใน งบทดลอง", href: "/dashboard?open=accounting" },
        { label: "บันทึกยอดยกมา ต้นงวดงบทดลอง", href: "/dashboard?open=accounting" },
        { label: "เอกสารประจำวัน", href: "/dashboard?open=accounting" },
        { label: "พิมพ์ แบบฟอร์ม เอกสารใบสำคัญ", href: "/dashboard?open=accounting" }
      ]
    },
    {
      id: "finance",
      label: "ระบบการเงิน",
      icon: <BadgeDollarSign className="h-4 w-4 text-amber-500" />,
      children: [
        { label: "บันทึกรหัสรายงาน ด้านการเงิน", href: "/dashboard?open=finance" },
        { label: "บันทึกรหัสบัญชี ภายใต้ข้อความ", href: "/dashboard?open=finance" },
        { label: "บันทึกบรรทัดของ ยอดผลรวม", href: "/dashboard?open=finance" },
        { label: "สร้างสำเนา/ยกเลิก รหัสรายงาน", href: "/dashboard?open=finance" },
        { label: "%การกระจายรายได้ ค่าใช้จ่าย", href: "/dashboard?open=finance" },
        { label: "รายงานรหัสรายงาน ด้านการเงิน", href: "/dashboard?open=finance" },
        { label: "เลือกรหัสรายงาน ด้านการเงิน", href: "/dashboard?open=finance" },
        { label: "ปรับปรุงงบทดลอง บนกระดาษทำการ", href: "/dashboard?open=finance" }
      ]
    }
  ]

  // Filter sections and children based on search query
  const filteredSections = menuSections
    .map((section) => {
      const matchSection = section.label.toLowerCase().includes(searchQuery.toLowerCase())
      const filteredChildren = section.children?.filter((child) =>
        child.label.toLowerCase().includes(searchQuery.toLowerCase())
      )

      if (matchSection) {
        return section // Keep all if section matches
      } else if (filteredChildren && filteredChildren.length > 0) {
        return { ...section, children: filteredChildren } // Keep only matching children
      }
      return null
    })
    .filter(Boolean) as MenuSection[]

  return (
    <aside className="sidebar flex flex-col h-screen sticky top-0 border-r select-none">
      {/* Brand logo */}
      <div className="flex items-center gap-2.5 px-4 h-[52px] border-b border-[var(--sidebar-border)] shrink-0">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-red-600 flex items-center justify-center shadow-md animate-pulse">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-[var(--sidebar-accent-fg)] text-sm font-semibold leading-none">OpSoft ERP</p>
            <p className="text-[var(--sidebar-muted)] text-[9px] leading-none mt-0.5">Toyota Solution</p>
          </div>
        </Link>
      </div>

      {/* Menu Quick Search */}
      <div className="p-2 border-b border-[var(--sidebar-border)] shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            placeholder="ค้นหาเมนู..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[var(--sidebar-accent)] text-slate-200 border-none rounded px-3 py-1.5 pl-8 text-[11px] placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-red-600/30"
          />
        </div>
      </div>

      {/* Navigation Links Scroll area */}
      <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-0.5 custom-scrollbar">
        <p className="text-[var(--sidebar-muted)] text-[9px] font-bold uppercase tracking-wider px-2 pb-1.5">
          ระบบงานหลัก
        </p>

        {filteredSections.map((section) => {
          const isExp = expanded[section.id] || searchQuery.length > 0
          const hasActiveChild = section.children?.some(c => pathname === c.href)

          return (
            <div key={section.id} className="space-y-0.5">
              {/* Parent menu group */}
              <button
                onClick={() => handleSectionClick(section.id)}
                className={cn(
                  "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[11px] text-[var(--sidebar-fg)] hover:bg-[var(--sidebar-accent)] hover:text-[var(--sidebar-accent-fg)] transition-all font-medium text-left",
                  hasActiveChild && "text-[var(--sidebar-accent-fg)] bg-[var(--sidebar-accent)]/40"
                )}
              >
                <span className="shrink-0">{section.icon}</span>
                <span className="flex-1 truncate">{section.label}</span>
                {section.children && (
                  isExp ? <ChevronDown className="h-3 w-3 text-slate-500" /> : <ChevronRight className="h-3 w-3 text-slate-500" />
                )}
              </button>

              {/* Sub items */}
              {section.children && isExp && (
                <div className="pl-4 ml-2 border-l border-[var(--sidebar-border)] space-y-0.5 transition-all">
                  {section.children.map((child) => {
                    const isActive = pathname === child.href
                    return (
                      <Link
                        key={child.label}
                        href={child.href || "#"}
                        className={cn(
                          "flex items-center justify-between px-2 py-1 rounded text-[11px] transition-colors group",
                          isActive
                            ? "bg-red-600 text-white font-medium shadow-sm"
                            : "text-[var(--sidebar-fg)]/80 hover:text-[var(--sidebar-accent-fg)] hover:bg-[var(--sidebar-accent)]"
                        )}
                      >
                        <span className="truncate">{child.label}</span>
                        {child.badge && (
                          <span className={cn(
                            "text-[8px] font-mono px-1 rounded border",
                            isActive ? "border-white/30 text-white bg-white/10" : "border-[var(--sidebar-border)] text-slate-500 bg-slate-900/30"
                          )}>
                            {child.badge}
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* Footer / Account */}
      <div className="border-t border-[var(--sidebar-border)] p-2 space-y-0.5 shrink-0 bg-slate-950/20">
        <button className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] text-[var(--sidebar-fg)] hover:bg-[var(--sidebar-accent)] transition-all">
          <Settings className="h-3.5 w-3.5 text-slate-500" />
          <span>ตั้งค่าผู้ใช้</span>
        </button>
        <button className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] text-red-400 hover:bg-red-500/10 transition-all font-medium">
          <LogOut className="h-3.5 w-3.5" />
          <span>ออกจากระบบ</span>
        </button>
      </div>
    </aside>
  )
}
