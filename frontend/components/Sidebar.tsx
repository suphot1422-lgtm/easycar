"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ChevronDown, ChevronRight, Search, Layers, LogOut, Settings,
  Settings2, ShoppingCart, Users, Package, BarChart2, ShoppingBag,
  UserCheck, TrendingUp, BookOpen, Wallet, Car, Shield,
  ClipboardList, Calendar, CalendarRange, Power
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
  menuCode?: string  // รหัสเมนู AS/400
  number?: string    // เลขเมนูหลัก
}

export function Sidebar() {
  const pathname = usePathname()
  const [searchQuery, setSearchQuery] = useState("")
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    setup1: true,
  })

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  // ===================================================================
  // โครงสร้างเมนูตาม AS/400 Main Menu (หน้าจอหลัก) — READ FROM AS/400
  // Source: BIKAUT table + screenshot จาก 5250 emulator
  // ===================================================================
  const menuSections: MenuSection[] = [
    // ─────────────────────────────────────────────────
    // 1. กำหนดค่าเริ่มต้นระบบ — SETUP1 (SE1)
    // ─────────────────────────────────────────────────
    {
      id: "setup1",
      number: "1",
      menuCode: "SETUP1",
      label: "กำหนดค่าเริ่มต้นระบบ",
      href: "/setup1",
      icon: <Settings2 className="h-4 w-4 text-rose-400" />,
      children: [
        { label: "ปรับปรุงรหัสเริ่มต้นของระบบ",                        href: "/codes",             badge: "SSM110" },
        { label: "ปรับปรุงเลขที่ระบบเอกสาร",                          href: "/setup1/ssm111",     badge: "SSM111" },
        { label: "ปรับปรุงรหัสและรายละเอียดลูกหนี้/เจ้าหนี้",         href: "/setup1/ssm120",     badge: "SSM120" },
        { label: "ปรับปรุงรหัสและรายละเอียดสินค้า/วัตถุดิบ",          href: "/setup1/ssm130",     badge: "SSM130" },
        { label: "กำหนดเป้ายอดขายระบบวิเคราะห์การขาย",                href: "/setup1/ssm160",     badge: "SSM160" },
        { label: "กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง",               href: "/setup1/ssm170",     badge: "SSM170" },
        { label: "ปรับปรุงรหัสและรายละเอียด Frame No.",               href: "/setup1/ssm180",     badge: "SSM180" },
        { label: "บันทึก/แก้ไข ยอดค้างชำระลูกหนี้",                  href: "/setup1/ssm200",     badge: "SSM200" },
        { label: "บันทึก/แก้ไข การชำระยอดค้างชำระของลูกหนี้",         href: "/setup1/ssm210",     badge: "SSM210" },
        { label: "บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้",                 href: "/setup1/ssm220",     badge: "SSM220" },
        { label: "บันทึก/แก้ไข การชำระยอดค้างชำระเจ้าหนี้",          href: "/setup1/ssm230",     badge: "SSM230" },
        { label: "บันทึก/แก้ไข ยอดค้างภาษีซื้อ",                     href: "/setup1/ssm250",     badge: "SSM250" },
        { label: "บันทึก ถอนจองนำออกจากระบบ",                        href: "/setup1/ssm260",     badge: "SSM260" },
        { label: "กำหนดวันที่บันทึกข้อมูล",                           href: "/codes?code=DA",     badge: "SSM110" },
        { label: "ไปหน้าจอพิมพ์รายงาน",                              href: "/setup1/reports",    badge: "SSR" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 2. ระบบจัดซื้อ — PURORD (PUR)
    // ─────────────────────────────────────────────────
    {
      id: "purord",
      number: "2",
      menuCode: "PURORD",
      label: "ระบบจัดซื้อ",
      icon: <ShoppingCart className="h-4 w-4 text-blue-400" />,
      children: [
        { label: "เมนูสั่งซื้อ",          href: "/purchasing",        badge: "PURMN1" },
        { label: "เมนูชำระเงิน",          href: "/purchasing/payment", badge: "PURMN2" },
        { label: "เมนู VAT",              href: "/purchasing/vat",    badge: "PURMN3" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 3. ระบบเจ้าหนี้การค้า — ACCPAY (ACC)
    // ─────────────────────────────────────────────────
    {
      id: "accpay",
      number: "3",
      menuCode: "ACCPAY",
      label: "ระบบเจ้าหนี้การค้า",
      icon: <Users className="h-4 w-4 text-emerald-400" />,
      children: [
        { label: "สอบถาม/บันทึก ข้อมูลเจ้าหนี้",   href: "/creditors",         badge: "APQ110" },
        { label: "บันทึกเอกสารเจ้าหนี้",            href: "/ap/entry",          badge: "APM110" },
        { label: "ชำระเงินเจ้าหนี้",               href: "/ap/payment",        badge: "APM120" },
        { label: "รายงานเจ้าหนี้",                 href: "/ap/reports",        badge: "APR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 4. ระบบสินค้าคงคลัง — INVENT (INV)
    // ─────────────────────────────────────────────────
    {
      id: "invent",
      number: "4",
      menuCode: "INVENT",
      label: "ระบบสินค้าคงคลัง",
      icon: <Package className="h-4 w-4 text-amber-400" />,
      children: [
        { label: "บันทึกรายการรับสินค้า",     href: "/inventory/receive",  badge: "ICM110" },
        { label: "บันทึกรายการจ่ายสินค้า",    href: "/inventory/issue",    badge: "ICM120" },
        { label: "โอนสินค้าระหว่างสาขา",      href: "/inventory/transfer", badge: "ICM210" },
        { label: "สอบถามสินค้าคงคลัง",       href: "/inventory/inquiry",  badge: "ICQ110" },
        { label: "รายงานสินค้าคงคลัง",       href: "/inventory/reports",  badge: "ICR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 5. ระบบวิเคราะห์จัดซื้อ — RECANL (REC)
    // ─────────────────────────────────────────────────
    {
      id: "recanl",
      number: "5",
      menuCode: "RECANL",
      label: "ระบบวิเคราะห์จัดซื้อ",
      icon: <BarChart2 className="h-4 w-4 text-indigo-400" />,
      children: [
        { label: "สอบถามการวิเคราะห์จัดซื้อ",   href: "/receipt-analysis",           badge: "PAQ110" },
        { label: "รายงานวิเคราะห์จัดซื้อ",       href: "/receipt-analysis/reports",   badge: "PAR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 6. ระบบขาย — CUSORD (CUS)
    //    Submenus: CARSAL, SORDER, CUSPAY, CKBMNU, CUSREG, REDPAT, CARCKB
    // ─────────────────────────────────────────────────
    {
      id: "cusord",
      number: "6",
      menuCode: "CUSORD",
      label: "ระบบขาย",
      icon: <ShoppingBag className="h-4 w-4 text-red-400" />,
      children: [
        { label: "ระบบขายรถยนต์",                       href: "/sales/car",         badge: "CARSAL" },
        { label: "ระบบขายสินค้าทั่วไป",                 href: "/sales/general",     badge: "SORDER" },
        { label: "ระบบรับเงิน",                         href: "/sales/payment",     badge: "CUSPAY" },
        { label: "ระบบเงินจ่ายคืน",                    href: "/sales/refund",      badge: "CKBMNU" },
        { label: "ระบบทะเบียน",                        href: "/sales/registration", badge: "CUSREG" },
        { label: "ระบบป้ายแดง",                        href: "/sales/red-plates",  badge: "REDPAT" },
        { label: "เชื่อมข้อมูลแคมเปญ/เงินจ่ายคืน",    href: "/sales/campaign",    badge: "CARCKB" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 7. ระบบลูกหนี้การค้า — ACCREC (ACR)
    // ─────────────────────────────────────────────────
    {
      id: "accrec",
      number: "7",
      menuCode: "ACCREC",
      label: "ระบบลูกหนี้การค้า",
      icon: <UserCheck className="h-4 w-4 text-purple-400" />,
      children: [
        { label: "สอบถาม/บันทึก ข้อมูลลูกหนี้",  href: "/debtors",       badge: "ARQ110" },
        { label: "บันทึกเอกสารลูกหนี้",           href: "/ar/entry",     badge: "ARM110" },
        { label: "รับชำระหนี้",                   href: "/ar/payment",   badge: "ARM210" },
        { label: "รายงานลูกหนี้",                href: "/ar/reports",   badge: "ARR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 8. ระบบวิเคราะห์การขาย — SALES (SAL)
    // ─────────────────────────────────────────────────
    {
      id: "sales",
      number: "8",
      menuCode: "SALES",
      label: "ระบบวิเคราะห์การขาย",
      icon: <TrendingUp className="h-4 w-4 text-cyan-400" />,
      children: [
        { label: "สอบถามการวิเคราะห์การขาย",   href: "/sales-analysis",          badge: "SAQ110" },
        { label: "รายงานวิเคราะห์การขาย",      href: "/sales-analysis/reports",  badge: "SAR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 9. ระบบบัญชีและการเงิน — GLMAIN (GLF/FNM)
    // ─────────────────────────────────────────────────
    {
      id: "glmain",
      number: "9",
      menuCode: "GLMAIN",
      label: "ระบบบัญชีและการเงิน",
      icon: <BookOpen className="h-4 w-4 text-teal-400" />,
      children: [
        { label: "บันทึกเอกสารบัญชี",              href: "/gl/entry",    badge: "GLM110" },
        { label: "สอบถามข้อมูลบัญชี",             href: "/gl/inquiry",  badge: "GLQ110" },
        { label: "รายงานบัญชีและการเงิน",          href: "/gl/reports",  badge: "GLR110" },
        { label: "รายงานการเงิน",                  href: "/finance",     badge: "FNR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 10. ระบบเงินเดือน — PAYROL (PAY)
    //     Submenus: PAYSET, PAYDAY, PAYREP, PAYEND
    // ─────────────────────────────────────────────────
    {
      id: "payrol",
      number: "10",
      menuCode: "PAYROL",
      label: "ระบบเงินเดือน",
      icon: <Wallet className="h-4 w-4 text-green-400" />,
      children: [
        { label: "กำหนดค่าเริ่มต้นระบบ",                         href: "/payroll/setup",     badge: "PAYSET" },
        { label: "ประมวลผลข้อมูลประจำเดือน",                    href: "/payroll/process",   badge: "PAYDAY" },
        { label: "รายงาน & สอบถาม ระบบเงินเดือน",               href: "/payroll/reports",   badge: "PAYREP" },
        { label: "ลบข้อมูลและปิดสิ้นเดือน/ปี",                  href: "/payroll/yearend",   badge: "PAYEND" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 11. ระบบกาฬี — KCK (Kickback)
    // ─────────────────────────────────────────────────
    {
      id: "kickback",
      number: "11",
      menuCode: "KCK",
      label: "ระบบกาฬี",
      icon: <Car className="h-4 w-4 text-orange-400" />,
      children: [
        { label: "บันทึก/แก้ไข รับเงิน",              href: "/kickback/receive",  badge: "KBM210" },
        { label: "บันทึก/แก้ไข รับเงิน ทางธนาคาร",   href: "/kickback/bank",     badge: "KBM220" },
        { label: "บันทึก/แก้ไข หน้า/เงินส่ง",        href: "/kickback/send",     badge: "KBM230" },
        { label: "รายงานตรวจสอบ",                     href: "/kickback/reports",  badge: "KBR110" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 12. ระบบติดตามบริการต่อประกัน — PMTMNU (INS)
    // ─────────────────────────────────────────────────
    {
      id: "pmtmnu",
      number: "12",
      menuCode: "PMTMNU",
      label: "ระบบติดตามบริการต่อประกัน",
      icon: <Shield className="h-4 w-4 text-sky-400" />,
      children: [
        { label: "บันทึก/แก้ไข สถานะข้อมูลการต่อประกัน ปีถัดไป",   href: "/insurance/status",   badge: "PMM110" },
        { label: "บันทึก/แก้ไข เงินรับค่าต่อประกัน ปีถัดไป",       href: "/insurance/receive",  badge: "PMM120" },
        { label: "รายงาน ข้อมูลประกันภัยจากการขายรถใหม่",           href: "/insurance/new-car",  badge: "PMR110" },
        { label: "รายงาน สถานะค่าต่อประกัน ปีถัดไป",               href: "/insurance/status-r", badge: "PMR120" },
        { label: "รายงาน การรับเงินค่าต่อประกัน ปีถัดไป",           href: "/insurance/rcv-r",    badge: "PMR130" },
        { label: "รายงาน เตือนไหวค่าต่อประกัน",                    href: "/insurance/alert",    badge: "PMR140" },
        { label: "รายงาน วิเคราะห์ผลกำไรค่าบริการต่อประกัน/คัน",   href: "/insurance/profit",   badge: "PMR150" },
        { label: "บันทึก/แก้ไข ยอดค้างชำระลูกหนี้",               href: "/insurance/ar",       badge: "PMM210" },
        { label: "บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้",              href: "/insurance/ap",       badge: "PMM220" },
        { label: "บันทึก/แก้ไข ยอดลูกหนี้ออกระบบ",               href: "/insurance/ar-off",   badge: "PMM230" },
        { label: "สอบถามข้อมูล",                                   href: "/insurance/inquiry",  badge: "PMQ110" },
        { label: "กำหนดส่วนลดให้ทางบริษัท",                       href: "/insurance/discount", badge: "PMM130" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 14. ระบบทะเบียน — PAYROL (ROU)
    // ─────────────────────────────────────────────────
    {
      id: "routing",
      number: "14",
      menuCode: "PAYROL",
      label: "ระบบทะเบียน",
      icon: <ClipboardList className="h-4 w-4 text-lime-400" />,
      children: [
        { label: "เมนูระบบทะเบียน", href: "/routing", badge: "ROUMNU" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 22. ปิดสิ้นวัน — DAYEND (DAY)
    // ─────────────────────────────────────────────────
    {
      id: "dayend",
      number: "22",
      menuCode: "DAYEND",
      label: "ปิดสิ้นวัน",
      icon: <Calendar className="h-4 w-4 text-yellow-400" />,
      children: [
        { label: "ปิดสิ้นวัน ระบบจัดซื้อ",   href: "/dayend/purchasing", badge: "DAYMN1" },
        { label: "ปิดสิ้นวัน ระบบขาย",      href: "/dayend/sales",      badge: "DAYMN2" },
        { label: "ปิดสิ้นวัน ระบบผลิต",     href: "/dayend/production", badge: "DAYMN3" },
      ],
    },

    // ─────────────────────────────────────────────────
    // 23. ปิดสิ้นเดือนสิ้นปี — MONEND (MON)
    // ─────────────────────────────────────────────────
    {
      id: "monend",
      number: "23",
      menuCode: "MONEND",
      label: "ปิดสิ้นเดือนสิ้นปี",
      icon: <CalendarRange className="h-4 w-4 text-pink-400" />,
      children: [
        { label: "ปิดสิ้นเดือน ระบบเจ้าหนี้",    href: "/monthend/ap",        badge: "APP130" },
        { label: "ปิดสิ้นเดือน ระบบลูกหนี้",     href: "/monthend/ar",        badge: "ARP130" },
        { label: "ปิดสิ้นเดือน ระบบสินค้า",      href: "/monthend/inventory", badge: "ICM210" },
        { label: "ปิดสิ้นเดือน ระบบขาย",         href: "/monthend/sales",     badge: "SAP110" },
      ],
    },
  ]

  // Filter based on search
  const filteredSections = menuSections
    .map((section) => {
      const matchSection = section.label.toLowerCase().includes(searchQuery.toLowerCase())
      const filteredChildren = section.children?.filter((child) =>
        child.label.toLowerCase().includes(searchQuery.toLowerCase())
      )
      if (matchSection) return section
      if (filteredChildren && filteredChildren.length > 0) return { ...section, children: filteredChildren }
      return null
    })
    .filter(Boolean) as MenuSection[]

  return (
    <aside className="sidebar flex flex-col h-screen sticky top-0 select-none bg-white border-r border-slate-200">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-4 h-[52px] border-b border-slate-200 shrink-0">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-red-600 flex items-center justify-center shadow-md">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-slate-900 text-sm font-semibold leading-none">OpSoft ERP</p>
            <p className="text-slate-400 text-[9px] leading-none mt-0.5">Toyota Solution</p>
          </div>
        </Link>
      </div>

      {/* Search */}
      <div className="p-2 border-b border-slate-200 shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="ค้นหาเมนู..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-100 text-slate-700 border border-slate-200 rounded px-3 py-1.5 pl-8 text-[11px] placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-red-500/30"
          />
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-0.5 custom-scrollbar">
        <p className="text-slate-400 text-[9px] font-bold uppercase tracking-wider px-2 pb-1.5">
          ระบบงานหลัก — AS/400
        </p>

        {filteredSections.map((section) => {
          const isExp = expanded[section.id] || searchQuery.length > 0
          const hasActiveChild = section.children?.some((c) => c.href && pathname === c.href)

          const isActive = pathname === section.href

          return (
            <div key={section.id} className="space-y-0.5">
              {/* Parent — ถ้ามี href ให้ navigate ได้ */}
              <div
                className={cn(
                  "w-full flex items-center gap-1 rounded-md text-[11px] transition-all font-medium",
                  (hasActiveChild || isActive) && "bg-slate-100"
                )}
              >
                {/* ส่วน Label — กดเพื่อ navigate (ถ้ามี href) */}
                {section.href ? (
                  <Link
                    href={section.href}
                    onClick={() => setExpanded(prev => ({ ...prev, [section.id]: true }))}
                    className={cn(
                      "flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-all text-left",
                      isActive && "text-slate-900"
                    )}
                  >
                    {section.number && (
                      <span className="shrink-0 w-4 text-[9px] font-mono text-slate-400 text-right">
                        {section.number}.
                      </span>
                    )}
                    <span className="shrink-0">{section.icon}</span>
                    <span className="flex-1 truncate">{section.label}</span>
                    {section.menuCode && (
                      <span className="text-[8px] font-mono text-slate-400 shrink-0">{section.menuCode}</span>
                    )}
                  </Link>
                ) : (
                  <button
                    onClick={() => toggleExpand(section.id)}
                    className="flex-1 flex items-center gap-2 px-2 py-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-all rounded-md text-left"
                  >
                    {section.number && (
                      <span className="shrink-0 w-4 text-[9px] font-mono text-slate-400 text-right">
                        {section.number}.
                      </span>
                    )}
                    <span className="shrink-0">{section.icon}</span>
                    <span className="flex-1 truncate">{section.label}</span>
                    {section.menuCode && (
                      <span className="text-[8px] font-mono text-slate-400 shrink-0">{section.menuCode}</span>
                    )}
                  </button>
                )}
                {/* Chevron แยกออกมา — กดเพื่อ toggle expand/collapse */}
                {section.children && (
                  <button
                    onClick={() => toggleExpand(section.id)}
                    className="p-1.5 rounded hover:bg-slate-200 transition-colors shrink-0 mr-1"
                  >
                    {isExp
                      ? <ChevronDown className="h-3 w-3 text-slate-400" />
                      : <ChevronRight className="h-3 w-3 text-slate-400" />}
                  </button>
                )}
              </div>

              {/* Sub items */}
              {section.children && isExp && (
                <div className="pl-4 ml-2 border-l border-slate-200 space-y-0.5 transition-all">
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
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        )}
                      >
                        <span className="truncate">{child.label}</span>
                        {child.badge && (
                          <span className={cn(
                            "text-[8px] font-mono px-1 rounded border shrink-0 ml-1",
                            isActive
                              ? "border-white/30 text-white bg-white/10"
                              : "border-slate-200 text-slate-400 bg-slate-50"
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

        {/* 90. ปิดเครื่อง */}
        <div className="pt-2 mt-2 border-t border-slate-200">
          <button className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[11px] text-slate-400 hover:text-red-500 hover:bg-red-500/5 transition-all font-medium text-left">
            <span className="w-4 text-[9px] font-mono text-right">90.</span>
            <Power className="h-4 w-4" />
            <span>ปิดเครื่อง</span>
          </button>
        </div>
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-200 p-2 space-y-0.5 shrink-0">
        <button className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] text-slate-600 hover:bg-slate-100 transition-all">
          <Settings className="h-3.5 w-3.5 text-slate-400" />
          <span>ตั้งค่าผู้ใช้</span>
        </button>
        <button className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] text-red-500 hover:bg-red-500/10 transition-all font-medium">
          <LogOut className="h-3.5 w-3.5" />
          <span>ออกจากระบบ</span>
        </button>
      </div>
    </aside>
  )
}
