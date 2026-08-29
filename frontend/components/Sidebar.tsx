"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  ChevronDown, ChevronRight, Search, Layers, LogOut, Settings,
  Settings2, ShoppingCart, Users, Package, BarChart2, ShoppingBag,
  UserCheck, TrendingUp, BookOpen, Wallet, Car, Shield,
  ClipboardList, Power, Banknote, Landmark, Receipt, UserCog, Building2, CalendarCheck, Wrench, Sparkles, Boxes, Tag, FileCheck2, BarChart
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
  const searchParams = useSearchParams()
  const [searchQuery, setSearchQuery] = useState("")
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    setup1: true,
  })
  // ติดตามว่า sub-section ไหนขยาย (key = sectionId + "|" + dividerLabel)
  const [subExpanded, setSubExpanded] = useState<Record<string, boolean>>({
    "setup1|── บันทึกข้อมูล ──": true,
    "setup1|── รายงาน ──": true,
  })

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const isLinkActive = (href: string | undefined): boolean => {
    if (!href) return false
    const [hPath, hQuery] = href.split("?")
    if (pathname !== hPath) return false
    
    if (!hQuery) {
      return Array.from(searchParams.keys()).length === 0
    }
    
    const hParams = new URLSearchParams(hQuery)
    const currentTab = searchParams.get("tab")
    const linkTab = hParams.get("tab")
    
    // If no tab in URL, highlight the default/first tab
    if (!currentTab && linkTab) {
      const defaultTabs = [
        "vendors", "customers", "users", "orders", "summary", "accounts", 
        "subcontractors", "items", "records", "audit", "employees", 
        "promotions", "analysis", "plates", "registrations", "jobs", "customer"
      ]
      return defaultTabs.includes(linkTab)
    }

    for (const [key, val] of hParams.entries()) {
      if (searchParams.get(key) !== val) return false
    }
    return true
  }

  // ===================================================================
  // โครงสร้าง 20 ระบบหลักตาม AS/400 Library ISZLIB
  // ===================================================================
  const menuSections: MenuSection[] = [
    // ─── 1. SETSRC ───
    {
      id: "setup1",
      number: "1",
      menuCode: "SETSRC",
      label: "กำหนดค่าเริ่มต้นระบบ",
      href: "/setup1",
      icon: <Settings2 className="h-4 w-4 text-rose-500" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                   href: "/setup1", badge: "" },
        { label: "กำหนดข้อมูลรหัสพื้นฐานระบบ",                          href: "/setup1/ssm110",  badge: "SSM110" },
        { label: "กำหนดเลขที่เริ่มต้นของเอกสาร",                        href: "/setup1/ssm111",  badge: "SSM111" },
        { label: "กำหนดรหัสและชื่อของลูกหนี้",                          href: "/setup1/ssm120?tab=customer",  badge: "SSM120" },
        { label: "กำหนดรหัสและชื่อของเจ้าหนี้",                         href: "/setup1/ssm120?tab=vendor",    badge: "SSM120" },
        { label: "กำหนดรหัสและชื่อของสินค้า",                           href: "/setup1/ssm130",  badge: "SSM130" },
        { label: "กำหนดเป้าหมายของยอดขาย",                              href: "/setup1/ssm160",  badge: "SSM160" },
        { label: "กำหนดจำนวนของสินค้าคงเหลือต้นงวด",                    href: "/setup1/ssm170",  badge: "SSM170" },
        { label: "กำหนด Frame No. และโครงสร้างรถ",                      href: "/setup1/ssm180",  badge: "SSM180" },
        { label: "บันทึกรายละเอียดยอดลูกหนี้คงเหลือยกมา",               href: "/setup1/ssm200",  badge: "SSM200" },
        { label: "บันทึกการรับเงินของลูกหนี้ต้นงวด",                    href: "/setup1/ssm210",  badge: "SSM210" },
        { label: "บันทึกรายละเอียดยอดเจ้าหนี้คงเหลือยกมา",              href: "/setup1/ssm220",  badge: "SSM220" },
        { label: "บันทึกการจ่ายเงินของเจ้าหนี้ต้นงวด",                  href: "/setup1/ssm230",  badge: "SSM230" },
        { label: "บันทึกยอดค้างภาษีซื้อ",                              href: "/setup1/ssm250",  badge: "SSM250" },
        { label: "เบิกจ่ายรถใหม่ตามโครงสร้าง",                          href: "/setup1/ssm260",  badge: "SSM260" },
        { label: "── รายงาน ──",                                       href: "/setup1/reports", badge: "" },
        { label: "รายงานข้อมูลรหัสพื้นฐาน",                             href: "/setup1/reports?r=ssr110",    badge: "SSR110" },
        { label: "รายงานรหัสและชื่อลูกหนี้",                            href: "/setup1/reports?r=ssr120",    badge: "SSR120" },
        { label: "รายงานรหัสและชื่อสินค้า",                             href: "/setup1/reports?r=ssr130",    badge: "SSR130" },
        { label: "รายงานรหัสและชื่อเจ้าหนี้",                           href: "/setup1/reports?r=ssr140",    badge: "SSR140" },
        { label: "รายงานสินค้าและวัตถุดิบคงเหลือ",                     href: "/setup1/reports?r=ssr150",    badge: "SSR150" },
        { label: "รายงานเป้าหมายยอดขาย",                               href: "/setup1/reports?r=ssr160",    badge: "SSR160" },
        { label: "รายงานสินค้าคงเหลือต้นงวด",                           href: "/setup1/reports?r=ssr170",    badge: "SSR170" },
        { label: "รายงานรหัสและชื่อชนิดงาน",                            href: "/setup1/reports?r=ssr180",    badge: "SSR180" },
        { label: "รายงานความเคลื่อนไหวลูกหนี้",                         href: "/setup1/reports?r=ssr210",    badge: "SSR210" },
        { label: "รายงานความเคลื่อนไหวเจ้าหนี้",                        href: "/setup1/reports?r=ssr230",    badge: "SSR230" },
      ],
    },

    // ─── 2. APSRC ───
    {
      id: "accpay",
      number: "2",
      menuCode: "APSRC",
      label: "ระบบเจ้าหนี้การค้า",
      href: "/ap/apq110",
      icon: <Users className="h-4 w-4 text-indigo-500" />,
      children: [
        { label: "สอบถามข้อมูลระบบเจ้าหนี้",                           href: "/ap/apq110?tab=vendors",     badge: "APQ110" },
        { label: "สรุปยอดหนี้สินและการครบกำหนด",                       href: "/ap/apq110?tab=outstanding", badge: "APR110" },
        { label: "รายงานเช็คครบกำหนดจ่าย",                             href: "/ap/apq110?tab=cheques",     badge: "APR120" },
        { label: "วิเคราะห์อายุเจ้าหนี้คงค้าง",                        href: "/ap/apq110?tab=aging",       badge: "APR130" },
      ],
    },

    // ─── 3. ARSRC ───
    {
      id: "accrec",
      number: "3",
      menuCode: "ARSRC",
      label: "ระบบลูกหนี้การค้า",
      href: "/ar/arq110",
      icon: <UserCheck className="h-4 w-4 text-purple-500" />,
      children: [
        { label: "สอบถามข้อมูลระบบลูกหนี้",                            href: "/ar/arq110?tab=customers",   badge: "ARQ110" },
        { label: "สรุปยอดหนี้และการทวงถาม",                            href: "/ar/arq110?tab=outstanding", badge: "ARR110" },
        { label: "ทะเบียนเช็ครับครบกำหนด",                             href: "/ar/arq110?tab=cheques",     badge: "ARR120" },
        { label: "วิเคราะห์อายุลูกหนี้คงค้าง",                         href: "/ar/arq110?tab=aging",       badge: "ARR130" },
      ],
    },

    // ─── 4. AUTSRC ───
    {
      id: "usrset",
      number: "4",
      menuCode: "AUTSRC",
      label: "ระบบสิทธิ์และผู้ใช้งาน",
      href: "/aut",
      icon: <UserCog className="h-4 w-4 text-slate-600" />,
      children: [
        { label: "บันทึกข้อมูลรหัสผู้ใช้งาน",                          href: "/aut?tab=users",       badge: "AUT010" },
        { label: "กำหนดสิทธิ์ระดับโปรแกรม",                            href: "/aut?tab=permissions", badge: "AUT020" },
        { label: "ระดับความปลอดภัยผู้ใช้",                             href: "/aut?tab=levels",      badge: "AUT060" },
      ],
    },

    // ─── 5. CARSRC ───
    {
      id: "carsal",
      number: "5",
      menuCode: "CARSRC",
      label: "ระบบงานขายรถยนต์",
      href: "/car-sales/crm110",
      icon: <Car className="h-4 w-4 text-red-500" />,
      children: [
        { label: "บันทึก/แก้ไข ใบขอซื้อรถยนต์",                        href: "/car-sales/crm110?tab=orders",     badge: "CRM110" },
        { label: "บันทึกการรับเงินมัดจำ",                              href: "/car-sales/crm110?tab=deposits",   badge: "CRM120" },
        { label: "ตรวจนับสต็อกรถยนต์และอุปกรณ์",                       href: "/car-sales/crm110?tab=inventory",  badge: "CRM210" },
        { label: "คำนวณค่างวดและไฟแนนซ์",                              href: "/car-sales/crm110?tab=calculator", badge: "CRM310" },
      ],
    },

    // ─── 6. CUSSRC ───
    {
      id: "gensale",
      number: "6",
      menuCode: "CUSSRC",
      label: "ระบบวางบิลและลูกค้า",
      href: "/billing/arm110",
      icon: <ShoppingBag className="h-4 w-4 text-orange-500" />,
      children: [
        { label: "ใบคำสั่งซื้อจากลูกค้า",                              href: "/billing/arm110?tab=orders",     badge: "ARM110" },
        { label: "เปิดใบส่งสินค้า/ใบกำกับภาษี",                        href: "/billing/arm110?tab=invoices",   badge: "ARM130" },
        { label: "ตรวจสอบและพิมพ์ใบวางบิล",                            href: "/billing/arm110?tab=statements", badge: "BLR210" },
      ],
    },

    // ─── 7. DAYSRC ───
    {
      id: "dayops",
      number: "7",
      menuCode: "DAYSRC",
      label: "งานประจำวัน & ปิดสิ้นวัน",
      href: "/daily",
      icon: <CalendarCheck className="h-4 w-4 text-amber-500" />,
      children: [
        { label: "สรุปภาพรวมประจำวัน",                                 href: "/daily?tab=summary",  badge: "DAY010" },
        { label: "ตรวจสอบยอดขายรายวัน",                               href: "/daily?tab=sales",    badge: "BIL120" },
        { label: "ตรวจสอบการชำระเงิน",                                 href: "/daily?tab=payments", badge: "APR120" },
        { label: "ประมวลผลปิดสิ้นวัน (EOD)",                          href: "/daily?tab=eod",      badge: "EOD100" },
      ],
    },

    // ─── 8. GLSRC ───
    {
      id: "glmain",
      number: "8",
      menuCode: "GLSRC",
      label: "ระบบบัญชีแยกประเภท",
      href: "/gl/glm110",
      icon: <BookOpen className="h-4 w-4 text-blue-600" />,
      children: [
        { label: "บันทึกและตรวจสอบผังบัญชี",                           href: "/gl/glm110?tab=accounts",      badge: "GLM110" },
        { label: "บันทึกสมุดรายวันทั่วไป",                            href: "/gl/glm110?tab=journals",      badge: "GLM130" },
        { label: "รายงานงบทดลองตามงวด",                                href: "/gl/glm110?tab=trial_balance", badge: "GLR110" },
      ],
    },

    // ─── 9. IDEASRC ───
    {
      id: "ideasrc",
      number: "9",
      menuCode: "IDEASRC",
      label: "ศูนย์บริการ & ผู้รับเหมา",
      href: "/idea",
      icon: <Wrench className="h-4 w-4 text-pink-500" />,
      children: [
        { label: "เชื่อมโยงผู้รับเหมาช่วง",                            href: "/idea?tab=subcontractors", badge: "IDM110" },
        { label: "กระจายงานและเบิกจ่ายอะไหล่",                         href: "/idea?tab=jobs",           badge: "IDP110" },
      ],
    },

    // ─── 10. INVSRC ───
    {
      id: "invent",
      number: "10",
      menuCode: "INVSRC",
      label: "ระบบสินค้าคงคลัง",
      href: "/inventory/icm110",
      icon: <Package className="h-4 w-4 text-amber-600" />,
      children: [
        { label: "แฟ้มข้อมูลสินค้าและอะไหล่",                          href: "/inventory/icm110?tab=items",     badge: "ICM110" },
        { label: "ตรวจสอบสต็อกคงเหลือ & โอนย้าย",                      href: "/inventory/icm110?tab=stock",     badge: "ICM120" },
        { label: "รายงานประเมินมูลค่าสต็อก",                          href: "/inventory/icm110?tab=valuation", badge: "ICR110" },
      ],
    },

    // ─── 11. KBSRC ───
    {
      id: "kbsrc",
      number: "11",
      menuCode: "KBSRC",
      label: "เงินคืน & คอมมิชชั่น",
      href: "/kickback/kbm110",
      icon: <Banknote className="h-4 w-4 text-emerald-600" />,
      children: [
        { label: "รายการเงินคืนและส่วนลดการค้า",                       href: "/kickback/kbm110?tab=records", badge: "KBM110" },
        { label: "บันทึกตั้งเบิกเงินคืนใหม่",                          href: "/kickback/kbm110?tab=new",     badge: "KBM120" },
        { label: "สรุปยอดเงินคืนรออนุมัติ",                           href: "/kickback/kbm110?tab=summary", badge: "KBR110" },
      ],
    },

    // ─── 12. MONSRC ───
    {
      id: "monsrc",
      number: "12",
      menuCode: "MONSRC",
      label: "งานประจำเดือน & ปิดงวด",
      href: "/monthly/icm200",
      icon: <CalendarCheck className="h-4 w-4 text-indigo-600" />,
      children: [
        { label: "ตรวจนับสต็อกประจำงวด",                              href: "/monthly/icm200?tab=audit", badge: "ICM200" },
        { label: "ประมวลผลปิดงวดบัญชี (EOM)",                          href: "/monthly/icm200?tab=eom",   badge: "ICP120" },
        { label: "ตรวจสอบกระทบยอดบัญชีคลัง",                          href: "/monthly/icm200?tab=recon", badge: "ICR310" },
      ],
    },

    // ─── 13. PAYSRC ───
    {
      id: "paysrc",
      number: "13",
      menuCode: "PAYSRC",
      label: "เงินเดือน & ค่าตอบแทน",
      href: "/payroll/prm110",
      icon: <Wallet className="h-4 w-4 text-blue-500" />,
      children: [
        { label: "ทะเบียนประวัติพนักงานและเงินเดือน",                   href: "/payroll/prm110?tab=employees", badge: "PRM110" },
        { label: "คำนวณเงินเดือนและภาษีหักจ่าย",                       href: "/payroll/prm110?tab=calc",      badge: "PRC201" },
        { label: "ตารางคำนวณและลดหย่อนภาษี",                          href: "/payroll/prm110?tab=tables",    badge: "PAYTAB" },
      ],
    },

    // ─── 14. PMTSRC ───
    {
      id: "pmtsrc",
      number: "14",
      menuCode: "PMTSRC",
      label: "โปรโมชั่น & รับชำระ",
      href: "/promotions/pmm110",
      icon: <Sparkles className="h-4 w-4 text-purple-600" />,
      children: [
        { label: "แคมเปญส่งเสริมการขาย",                             href: "/promotions/pmm110?tab=promotions", badge: "PMM110" },
        { label: "คำขอรับชำระเงินและตัดใบเสร็จ",                      href: "/promotions/pmm110?tab=requests",   badge: "PMM120" },
        { label: "ประวัติการรับชำระเงิน",                             href: "/promotions/pmm110?tab=receipts",   badge: "PMR110" },
      ],
    },

    // ─── 15. PURSRC ───
    {
      id: "pursrc",
      number: "15",
      menuCode: "PURSRC",
      label: "ระบบจัดซื้อ & ตรวจรับ",
      href: "/purchasing/pur210",
      icon: <ShoppingCart className="h-4 w-4 text-blue-500" />,
      children: [
        { label: "ใบสั่งซื้อสินค้าและอะไหล่",                          href: "/purchasing/pur210?tab=orders",  badge: "PUR210" },
        { label: "เปิดใบสั่งซื้อสินค้าใหม่",                           href: "/purchasing/pur210?tab=new",     badge: "PUR220" },
        { label: "รายงานวิเคราะห์ยอดจัดซื้อ",                          href: "/purchasing/pur210?tab=summary", badge: "PUR230" },
      ],
    },

    // ─── 16. RECSRC ───
    {
      id: "recsrc",
      number: "16",
      menuCode: "RECSRC",
      label: "วิเคราะห์การรับสินค้า",
      href: "/receipts/paq110",
      icon: <Boxes className="h-4 w-4 text-indigo-500" />,
      children: [
        { label: "ประวัติการตรวจรับสินค้าเข้าคลัง",                    href: "/receipts/paq110?tab=analysis", badge: "PAQ110" },
        { label: "ประสิทธิภาพการส่งมอบของผู้จำหน่าย",                  href: "/receipts/paq110?tab=vendors",  badge: "PAR120" },
        { label: "วิเคราะห์ผลต่างราคามาตรฐาน",                        href: "/receipts/paq110?tab=variance", badge: "PAR130" },
      ],
    },

    // ─── 17. REDSRC ───
    {
      id: "redsrc",
      number: "17",
      menuCode: "REDSRC",
      label: "ระบบทะเบียนป้ายแดง",
      href: "/red-plates/rpm110",
      icon: <Tag className="h-4 w-4 text-rose-600" />,
      children: [
        { label: "ทะเบียนคลังป้ายแดงและสถานะ",                         href: "/red-plates/rpm110?tab=plates",       badge: "RPM110" },
        { label: "บันทึกการเบิก/ยืมป้ายแดง",                            href: "/red-plates/rpm110?tab=borrow",       badge: "RPM210" },
        { label: "ประวัติการส่งคืนป้ายแดง",                            href: "/red-plates/rpm110?tab=transactions", badge: "RPM220" },
      ],
    },

    // ─── 18. REGSRC ───
    {
      id: "regsrc",
      number: "18",
      menuCode: "REGSRC",
      label: "ระบบงานทะเบียน & พ.ร.บ.",
      href: "/registration/rgm210",
      icon: <FileCheck2 className="h-4 w-4 text-teal-600" />,
      children: [
        { label: "รายการจดทะเบียนและภาษีรถยนต์",                        href: "/registration/rgm210?tab=registrations", badge: "RGM210" },
        { label: "บันทึกงานทะเบียน/ต่อภาษีใหม่",                       href: "/registration/rgm210?tab=new",           badge: "RGM220" },
        { label: "สรุปค่าธรรมเนียมและ พ.ร.บ.",                         href: "/registration/rgm210?tab=expenses",      badge: "RGR310" },
      ],
    },

    // ─── 19. SALSRC ───
    {
      id: "salsrc",
      number: "19",
      menuCode: "SALSRC",
      label: "ระบบวิเคราะห์การขาย",
      href: "/sales-analysis/saq110",
      icon: <BarChart className="h-4 w-4 text-blue-600" />,
      children: [
        { label: "ประวัติและรายการสั่งขายทั้งหมด",                      href: "/sales-analysis/saq110?tab=analysis",  badge: "SAQ110" },
        { label: "วิเคราะห์ยอดขายแยกตามสินค้า",                        href: "/sales-analysis/saq110?tab=products",  badge: "SAR110" },
        { label: "วิเคราะห์ยอดขายแยกตามลูกค้า",                        href: "/sales-analysis/saq110?tab=customers", badge: "SAR210" },
      ],
    },

    // ─── 20. SERVSRC ───
    {
      id: "servsrc",
      number: "20",
      menuCode: "SERVSRC",
      label: "ศูนย์บริการ & อะไหล่",
      href: "/service/mrm110",
      icon: <Wrench className="h-4 w-4 text-amber-600" />,
      children: [
        { label: "รายการใบสั่งซ่อมและประวัติบริการ",                   href: "/service/mrm110?tab=jobs",  badge: "MRM110" },
        { label: "เปิดใบสั่งซ่อมและรับรถเข้าศูนย์",                     href: "/service/mrm110?tab=new",   badge: "MRM120" },
        { label: "เบิกจ่ายอะไหล่และค่าแรงช่าง",                         href: "/service/mrm110?tab=parts", badge: "MRM130" },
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
          20 ระบบงานหลัก — AS/400 (ISZLIB)
        </p>

        {filteredSections.map((section) => {
          const isExp = expanded[section.id] || searchQuery.length > 0
          const hasActiveChild = section.children?.some((c) => c.href && isLinkActive(c.href))
          const isActive = isLinkActive(section.href)

          return (
            <div key={section.id} className="space-y-0.5">
              {/* Parent header */}
              <div
                className={cn(
                  "w-full flex items-center gap-1 rounded-md text-[11px] transition-all font-medium",
                  (hasActiveChild || isActive) && "bg-slate-100"
                )}
              >
                {section.href ? (
                  <Link
                    href={section.href}
                    onClick={() => setExpanded(prev => ({ ...prev, [section.id]: true }))}
                    className={cn(
                      "flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-all text-left",
                      isActive && "text-slate-900 font-semibold"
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
              {section.children && isExp && (() => {
                const groups: { divider: MenuItem; items: MenuItem[] }[] = []
                let current: { divider: MenuItem; items: MenuItem[] } | null = null

                for (const child of section.children!) {
                  const isDivider = child.label.startsWith("──") && child.label.endsWith("──")
                  if (isDivider) {
                    current = { divider: child, items: [] }
                    groups.push(current)
                  } else if (current) {
                    current.items.push(child)
                  } else {
                    if (groups.length === 0) groups.push({ divider: { label: "" }, items: [] })
                    groups[0].items.push(child)
                  }
                }

                return (
                  <div className="pl-4 ml-2 border-l border-slate-200 space-y-0.5 transition-all">
                    {groups.map((group) => {
                      const subKey = `${section.id}|${group.divider.label}`
                      const isSubExp = subExpanded[subKey] !== false
                      const hasDivider = group.divider.label !== ""
                      const anyChildActive = group.items.some(c => isLinkActive(c.href))

                      return (
                        <div key={subKey}>
                          {hasDivider && (
                            <button
                              onClick={() =>
                                setSubExpanded(prev => ({ ...prev, [subKey]: !isSubExp }))
                              }
                              className={cn(
                                "w-full flex items-center justify-between px-2 py-0.5 mt-1 rounded text-[10px] font-bold tracking-wider transition-colors",
                                anyChildActive
                                  ? "text-rose-600 bg-rose-50"
                                  : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                              )}
                            >
                              <span>{group.divider.label}</span>
                              {isSubExp
                                ? <ChevronDown className="h-2.5 w-2.5 shrink-0" />
                                : <ChevronRight className="h-2.5 w-2.5 shrink-0" />
                              }
                            </button>
                          )}

                          {(!hasDivider || isSubExp) && group.items.map((child) => {
                            const isActive = isLinkActive(child.href)
                            return (
                              <Link
                                key={child.label + child.href}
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
                      )
                    })}
                  </div>
                )
              })()}
            </div>
          )
        })}

        {/* System logout / power */}
        <div className="pt-2 mt-2 border-t border-slate-200">
          <Link
            href="/dashboard"
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[11px] text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all font-medium text-left"
          >
            <Layers className="h-4 w-4 text-slate-400" />
            <span>กลับหน้าหลัก Dashboard</span>
          </Link>
        </div>
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-200 p-2 space-y-0.5 shrink-0">
        <Link href="/aut" className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] text-slate-600 hover:bg-slate-100 transition-all">
          <Settings className="h-3.5 w-3.5 text-slate-400" />
          <span>ตั้งค่าผู้ใช้</span>
        </Link>
      </div>
    </aside>
  )
}
