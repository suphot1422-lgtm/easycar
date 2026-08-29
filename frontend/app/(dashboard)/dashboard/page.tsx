"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Search, Tag, FileText, Users, UserCheck, Car, Target, TrendingUp, Sliders,
  Hash, Navigation, FileSpreadsheet, ShieldAlert, Building, BadgeDollarSign, Wallet,
  ArrowRight, ExternalLink, HelpCircle, Warehouse, Receipt, ShoppingCart
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

interface MenuAction {
  id: string
  title: string
  engTitle: string
  description: string
  icon: React.ReactNode
  color: string
  bgColor: string
  status: "ready" | "in_progress" | "planned"
  link?: string
  legacyCode?: string
}

function DashboardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedAction, setSelectedAction] = useState<MenuAction | null>(null)

  const actions: MenuAction[] = [
    {
      id: "main_codes",
      title: "รหัสหลักเข้าระบบ",
      engTitle: "System Main Codes",
      description: "กำหนดประเภทและโครงสร้างรหัสย่อยที่ใช้ลงทะเบียนในระบบบัญชีและการผลิต",
      icon: <Tag className="h-5 w-5" />,
      color: "text-red-600 dark:text-red-400",
      bgColor: "bg-red-500/10",
      status: "ready",
      link: "/setup1/ssm110",
      legacyCode: "SSM110"
    },
    {
      id: "doc_numbers",
      title: "เลขที่เอกสาร",
      engTitle: "Document Numbers",
      description: "ตั้งค่ารูปแบบ การจัดหมวดหมู่ และการรันเลขที่เอกสารอัตโนมัติประจำปี/เดือน",
      icon: <FileText className="h-5 w-5" />,
      color: "text-blue-600 dark:text-blue-400",
      bgColor: "bg-blue-500/10",
      status: "ready",
      link: "/setup1/ssm111",
      legacyCode: "SSM111"
    },
    {
      id: "creditors",
      title: "รหัสเจ้าหนี้",
      engTitle: "Creditor Codes",
      description: "จัดการทะเบียนรายชื่อผู้จำหน่าย ทะเบียนคู่ค้า และประเภทเจ้าหนี้ทางการค้า",
      icon: <Users className="h-5 w-5" />,
      color: "text-emerald-600 dark:text-emerald-400",
      bgColor: "bg-emerald-500/10",
      status: "ready",
      link: "/setup1/ssm120?tab=vendor",
      legacyCode: "SSM120"
    },
    {
      id: "debtors",
      title: "รหัสลูกหนี้",
      engTitle: "Debtor Codes",
      description: "จัดการทะเบียนรายชื่อลูกค้า ทะเบียนลูกหนี้ วงเงินสินเชื่อ และประเภทธุรกิจ",
      icon: <UserCheck className="h-5 w-5" />,
      color: "text-violet-600 dark:text-violet-400",
      bgColor: "bg-violet-500/10",
      status: "ready",
      link: "/setup1/ssm120?tab=customer",
      legacyCode: "SSM120"
    },
    {
      id: "items",
      title: "รหัสรถยนต์/อุปกรณ์/พัสดุ",
      engTitle: "Vehicle & Inventory Codes",
      description: "ลงทะเบียนประวัติ คลังอะไหล่ อุปกรณ์ตกแต่ง และพัสดุเพื่อใช้ตรวจสอบสินค้า",
      icon: <Car className="h-5 w-5" />,
      color: "text-amber-600 dark:text-amber-400",
      bgColor: "bg-amber-500/10",
      status: "ready",
      link: "/setup1/ssm130",
      legacyCode: "SSM130"
    },
    {
      id: "sales_targets",
      title: "เป้ายอดขายสินค้า",
      engTitle: "Product Sales Targets",
      description: "กำหนดโควตาเป้าหมายยอดขายรถยนต์และอุปกรณ์ จำแนกตามแผนกและช่วงเวลา",
      icon: <Target className="h-5 w-5" />,
      color: "text-rose-600 dark:text-rose-400",
      bgColor: "bg-rose-500/10",
      status: "ready",
      link: "/setup1/ssm160",
      legacyCode: "CT_SLSTG"
    },
    {
      id: "inventory_defaults",
      title: "กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง",
      engTitle: "Opening Inventory Values",
      description: "กำหนดมูลค่าสินค้าคงคลังยกมาต้นงวดแยกตามคลังและรหัสสินค้า",
      icon: <Warehouse className="h-5 w-5" />,
      color: "text-slate-600 dark:text-slate-400",
      bgColor: "bg-slate-500/10",
      status: "ready",
      link: "/setup1/ssm170",
      legacyCode: "CT_ITMDEF"
    },
    {
      id: "frame_no",
      title: "ปรับปรุงรหัสและรายละเอียด Frame No.",
      engTitle: "Frame Number Registry",
      description: "ระบบลงทะเบียนหมายเลขแชสซี (Chassis) และหมายเลขเครื่องยนต์สำหรับจัดหมวดหมู่รถ",
      icon: <Hash className="h-5 w-5" />,
      color: "text-teal-600 dark:text-teal-400",
      bgColor: "bg-teal-500/10",
      status: "ready",
      link: "/setup1/ssm180",
      legacyCode: "CT_FRAMENO"
    },
    {
      id: "ar_balances",
      title: "บันทึก/แก้ไข ยอดค้างชำระลูกหนี้",
      engTitle: "Outstanding Debtor Balances",
      description: "สถิติลูกหนี้ค้างชำระ วิเคราะห์งวดค้างชำระ (Aging Analysis) และสถานะการทวงถามหนี้",
      icon: <Wallet className="h-5 w-5" />,
      color: "text-violet-600 dark:text-violet-400",
      bgColor: "bg-violet-500/10",
      status: "ready",
      link: "/setup1/ssm200",
      legacyCode: "CT_ARBALS"
    },
    {
      id: "ar_payments",
      title: "บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้",
      engTitle: "AR Payment Entry",
      description: "บันทึกการรับชำระเงิน ตัดยอดหนี้ค้างชำระของลูกหนี้รายตัวและตรวจสอบประวัติการรับชำระ",
      icon: <Receipt className="h-5 w-5" />,
      color: "text-emerald-600 dark:text-emerald-400",
      bgColor: "bg-emerald-500/10",
      status: "ready",
      link: "/setup1/ssm210",
      legacyCode: "CT_ARPAYMENT"
    },
    {
      id: "ap_balances",
      title: "บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้",
      engTitle: "Outstanding Creditor Balances",
      description: "บันทึกยอดค้างชำระเจ้าหนี้ยกมา ตั้งหนี้คงค้าง และตรวจสอบสถานะชำระเงินของเจ้าหนี้",
      icon: <Building className="h-5 w-5" />,
      color: "text-indigo-600 dark:text-indigo-400",
      bgColor: "bg-indigo-500/10",
      status: "ready",
      link: "/setup1/ssm220",
      legacyCode: "CT_APBALS"
    },
    {
      id: "ap_payments",
      title: "บันทึก/แก้ไข การชำระยอดค้างชำระเจ้าหนี้",
      engTitle: "AP Payment Entry",
      description: "บันทึกการชำระเงิน ตัดยอดหนี้ค้างชำระของเจ้าหนี้รายตัวและตรวจสอบประวัติการชำระเงิน",
      icon: <Receipt className="h-5 w-5" />,
      color: "text-violet-600 dark:text-violet-400",
      bgColor: "bg-violet-500/10",
      status: "ready",
      link: "/setup1/ssm230",
      legacyCode: "CT_APPAYMENT"
    },
    {
      id: "ssm250",
      title: "บันทึก/แก้ไข ยอดค้างภาษีซื้อ",
      engTitle: "Input Tax Outstanding Entry",
      description: "บันทึกและแก้ไขข้อมูลภาษีซื้อค้างชำระ ยอดค้างภาษีซื้อยกมา และตรวจสอบรายละเอียดภาษีซื้อ",
      icon: <ShoppingCart className="h-5 w-5" />,
      color: "text-pink-600 dark:text-pink-400",
      bgColor: "bg-pink-500/10",
      status: "ready",
      link: "/setup1/ssm250",
      legacyCode: "SSM250"
    },
    {
      id: "shipping_rates",
      title: "ตารางค่านำส่งรถใหม่",
      engTitle: "New Car Shipping Rates",
      description: "คำนวณและตั้งค่าอัตราค่าขนส่งรถยนต์ใหม่จากท่าเรือ/โรงงานมายังหน้าโชว์รูม",
      icon: <Navigation className="h-5 w-5" />,
      color: "text-cyan-600 dark:text-cyan-400",
      bgColor: "bg-cyan-500/10",
      status: "planned",
      legacyCode: "CT_SHIPRATE"
    },
    {
      id: "reg_fees",
      title: "ตารางค่าจดทะเบียนรุ่นรถยนต์",
      engTitle: "Car Model Registration Fees",
      description: "ตารางอัตราค่าธรรมเนียมราชการ พ.ร.บ. และเบี้ยประกันภัยแยกตามรุ่นรถยนต์",
      icon: <FileSpreadsheet className="h-5 w-5" />,
      color: "text-emerald-600 dark:text-emerald-400",
      bgColor: "bg-emerald-500/10",
      status: "planned",
      legacyCode: "CT_REGFEE"
    },
    {
      id: "red_plates",
      title: "ทะเบียนป้ายแดง (REDSRC)",
      engTitle: "Red Plate Registry",
      description: "ลงทะเบียนป้ายแดงของฝ่ายขาย บันทึกสถานะผู้ยืม เวลาส่งมอบ และสถานะการวางมัดจำ",
      icon: <ShieldAlert className="h-5 w-5" />,
      color: "text-rose-600 dark:text-rose-400",
      bgColor: "bg-rose-500/10",
      status: "ready",
      link: "/red-plates/rpm110",
      legacyCode: "REDSRC"
    },
    {
      id: "company_tax",
      title: "รหัสและชื่อที่อยู่บริษัท ตามทะเบียนผู้เสียภาษี",
      engTitle: "Company Tax Registry",
      description: "บันทึกที่อยู่ออกใบกำกับภาษี เลขประจำตัวผู้เสียภาษี 13 หลัก และรหัสสาขากรมสรรพากร",
      icon: <Building className="h-5 w-5" />,
      color: "text-sky-600 dark:text-sky-400",
      bgColor: "bg-sky-500/10",
      status: "ready",
      link: "/setup1",
      legacyCode: "SETSRC"
    },
    {
      id: "ap_balances",
      title: "ยอดค้างชำระเจ้าหนี้ (APSRC)",
      engTitle: "Outstanding Creditor Balances",
      description: "รายงานประเมินยอดหนี้สินการค้าคงค้าง สรุปดิวการชำระเงิน และวงเงินค้างจ่ายสะสม",
      icon: <BadgeDollarSign className="h-5 w-5" />,
      color: "text-amber-600 dark:text-amber-400",
      bgColor: "bg-amber-500/10",
      status: "ready",
      link: "/ap/apq110",
      legacyCode: "APSRC"
    },
    {
      id: "purchasing",
      title: "ระบบจัดซื้อ (PURSRC)",
      engTitle: "Purchasing System",
      description: "ระบบจัดซื้อและรับรถยนต์/อุปกรณ์/วัสดุ บันทึกใบขอสั่งซื้อ ใบสั่งซื้อ ใบรับสินค้า",
      icon: <FileText className="h-5 w-5" />,
      color: "text-blue-600 dark:text-blue-400",
      bgColor: "bg-blue-500/10",
      status: "ready",
      link: "/purchasing/pur210",
      legacyCode: "PURSRC"
    },
    {
      id: "inventory",
      title: "ระบบสินค้าคงคลัง (INVSRC)",
      engTitle: "Inventory System",
      description: "ระบบควบคุมปริมาณสินค้า การรับเข้า-จ่ายออกรถยนต์ คลังชิ้นส่วน และการโอนย้ายระหว่างสาขา",
      icon: <Car className="h-5 w-5" />,
      color: "text-amber-600 dark:text-amber-400",
      bgColor: "bg-amber-500/10",
      status: "ready",
      link: "/inventory/icm110",
      legacyCode: "INVSRC"
    },
    {
      id: "car_sales",
      title: "ระบบขายรถยนต์ (CARSRC)",
      engTitle: "Vehicle Sales System",
      description: "ระบบบันทึกประวัติลูกค้า ผู้ค้ำประกัน การอนุมัติขาย และสั่งติดตั้งอุปกรณ์ตกแต่งรถยนต์",
      icon: <Car className="h-5 w-5" />,
      color: "text-red-600 dark:text-red-400",
      bgColor: "bg-red-500/10",
      status: "ready",
      link: "/car-sales/crm110",
      legacyCode: "CARSRC"
    },
    {
      id: "general_sales",
      title: "ระบบวางบิล & ลูกค้า (CUSSRC)",
      engTitle: "General Sales & Billing",
      description: "ระบบบันทึกใบรับคำสั่งซื้อ ใบส่งสินค้า และใบวางบิล สำหรับสินค้าทั่วไป/อะไหล่",
      icon: <Sliders className="h-5 w-5" />,
      color: "text-slate-600 dark:text-slate-400",
      bgColor: "bg-slate-500/10",
      status: "ready",
      link: "/billing/arm110",
      legacyCode: "CUSSRC"
    },
    {
      id: "receipt",
      title: "วิเคราะห์การรับสินค้า (RECSRC)",
      engTitle: "Receipts Analysis System",
      description: "ระบบบันทึกการรับสินค้าเข้าคลัง วิเคราะห์ส่วนต่างราคามาตรฐาน และประสิทธิภาพการส่งมอบ",
      icon: <BadgeDollarSign className="h-5 w-5" />,
      color: "text-teal-600 dark:text-teal-400",
      bgColor: "bg-teal-500/10",
      status: "ready",
      link: "/receipts/paq110",
      legacyCode: "RECSRC"
    },
    {
      id: "registration",
      title: "ระบบงานทะเบียน (REGSRC)",
      engTitle: "Vehicle Registration System",
      description: "ระบบรับเงินมัดจำป้ายแดง การเบิกเงินทดรองจ่าย และการประสานงานจดทะเบียนรถยนต์ใหม่",
      icon: <FileSpreadsheet className="h-5 w-5" />,
      color: "text-cyan-600 dark:text-cyan-400",
      bgColor: "bg-cyan-500/10",
      status: "ready",
      link: "/registration/rgm210",
      legacyCode: "REGSRC"
    },
    {
      id: "registration_out",
      title: "ศูนย์บริการ & ผู้รับเหมา (IDEASRC)",
      engTitle: "Service & Subcontractors",
      description: "การเชื่อมโยงข้อมูลผู้รับเหมาช่วง กระจายงานบริการและเบิกจ่ายอะไหล่",
      icon: <Navigation className="h-5 w-5" />,
      color: "text-pink-600 dark:text-pink-400",
      bgColor: "bg-pink-500/10",
      status: "ready",
      link: "/idea",
      legacyCode: "IDEASRC"
    },
    {
      id: "commission",
      title: "เงินคืน & คอมมิชชั่น (KBSRC)",
      engTitle: "Kickback & Rebate System",
      description: "ระบบคำนวณผลตอบแทน ส่วนลดการค้าย้อนหลัง และอนุมัติการจ่ายเงินคืน",
      icon: <Target className="h-5 w-5" />,
      color: "text-emerald-600 dark:text-emerald-400",
      bgColor: "bg-emerald-500/10",
      status: "ready",
      link: "/kickback/kbm110",
      legacyCode: "KBSRC"
    },
    {
      id: "accounting",
      title: "ระบบบัญชีแยกประเภท (GLSRC)",
      engTitle: "General Ledger System",
      description: "ผังรหัสบัญชี การตั้งเป้างบทดลอง ยอดยกมาต้นงวด บันทึกเอกสารรายวัน และงบทดลองตามงวด",
      icon: <Building className="h-5 w-5" />,
      color: "text-blue-600 dark:text-blue-400",
      bgColor: "bg-blue-500/10",
      status: "ready",
      link: "/gl/glm110",
      legacyCode: "GLSRC"
    },
    {
      id: "finance",
      title: "เงินเดือน & ค่าตอบแทน (PAYSRC)",
      engTitle: "Payroll & Compensation",
      description: "ทะเบียนประวัติพนักงาน เงินเดือน คำนวณภาษีหัก ณ ที่จ่าย และตารางลดหย่อน",
      icon: <BadgeDollarSign className="h-5 w-5" />,
      color: "text-amber-600 dark:text-amber-400",
      bgColor: "bg-amber-500/10",
      status: "ready",
      link: "/payroll/prm110",
      legacyCode: "PAYSRC"
    }
  ]

  // Listen to search query parameters to open specific menus
  useEffect(() => {
    const openId = searchParams.get("open")
    if (openId) {
      const found = actions.find(
        (a) => a.id === openId || a.id.toLowerCase().includes(openId.toLowerCase())
      )
      if (found) {
        if (found.status === "ready" && found.link) {
          router.push(found.link)
        } else {
          setSelectedAction(found)
        }
      }
    }
  }, [searchParams, router])

  const filteredActions = actions.filter(
    (action) =>
      action.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      action.engTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      action.legacyCode?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleCardClick = (action: MenuAction) => {
    if (action.status === "ready" && action.link) {
      router.push(action.link)
    } else {
      setSelectedAction(action)
    }
  }

  return (
    <div className="space-y-6">
      {/* Upper Area: Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-red-700 to-slate-900 text-white rounded-lg p-5 shadow-sm border border-slate-800">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">ศูนย์รวมแอปพลิเคชัน & ตั้งค่าระบบเริ่มต้น</h2>
          <p className="text-xs text-red-200">
            ยินดีต้อนรับสู่ระบบ Modernized OpSoft ERP - ย้ายฐานข้อมูล AS/400 เดิมสู่แพลตฟอร์มคลาวด์ความเร็วสูง
          </p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            type="search"
            placeholder="ค้นหาเมนู หรือตารางฐานข้อมูล..."
            className="pl-9 h-9 text-xs bg-slate-900/60 border-slate-700 text-white placeholder:text-slate-400 focus-visible:ring-red-600 focus-visible:ring-offset-slate-900"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Main Action Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            เมนู/ระบบทั้งหมดตามต้นฉบับ
          </h3>
          <span className="text-[10px] text-slate-700 dark:text-slate-300 font-medium bg-slate-200/50 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-300/50 dark:border-slate-700">
            พบ {filteredActions.length} รายการเมนู
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredActions.map((action) => (
            <Card
              key={action.id}
              className={`border-none shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer overflow-hidden group hover:translate-y-[-1px] relative bg-card ${
                action.status === "ready" ? "hover:ring-1 hover:ring-red-500/30" : "hover:ring-1 hover:ring-slate-300 dark:hover:ring-slate-700"
              }`}
              onClick={() => handleCardClick(action)}
            >
              <CardHeader className="p-4 pb-2 flex flex-row items-start justify-between space-y-0">
                <div className={`p-2.5 rounded-lg ${action.bgColor} ${action.color} transition-transform group-hover:scale-105`}>
                  {action.icon}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {action.status === "ready" ? (
                    <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 border-none text-[9px] font-semibold">
                      พร้อมใช้งาน
                    </Badge>
                  ) : action.status === "in_progress" ? (
                    <Badge variant="secondary" className="bg-blue-500/10 text-blue-600 border-none text-[9px] font-semibold animate-pulse">
                      กำลังพัฒนา
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="bg-slate-200 dark:bg-slate-800 text-slate-500 border-none text-[9px] font-semibold">
                      แผนระยะถัดไป
                    </Badge>
                  )}
                  {action.legacyCode && (
                    <span className="text-[9px] font-mono text-muted-foreground bg-muted/60 px-1 py-0.2 rounded border">
                      {action.legacyCode}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-2">
                <h4 className="text-xs font-bold text-foreground group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors flex items-center gap-1">
                  {action.title}
                  {action.status === "ready" && <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-all transform translate-x-[-2px] group-hover:translate-x-0" />}
                </h4>
                <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{action.engTitle}</p>
                <p className="text-[10px] text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                  {action.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Legend / Info card */}
      <div className="bg-card border rounded-lg p-4 flex items-center justify-between gap-4 text-xs shadow-sm">
        <div className="flex items-center gap-2 text-muted-foreground">
          <HelpCircle className="h-4 w-4 text-slate-400" />
          <span>คำแนะนำ: ค้นหาหรือเลือกเมนูจากแถบ <strong>Sidebar</strong> หรือคลิกเมนูเพื่อดูแผนโครงสร้างฐานข้อมูล</span>
        </div>
      </div>

      {/* Info Modal for Coming Soon/In Progress Menus */}
      <Dialog open={selectedAction !== null} onOpenChange={() => setSelectedAction(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold">
              <span className={`p-1.5 rounded ${selectedAction?.bgColor} ${selectedAction?.color}`}>
                {selectedAction?.icon}
              </span>
              {selectedAction?.title}
            </DialogTitle>
            <DialogDescription className="text-xs pt-1.5 leading-relaxed">
              {selectedAction?.description}
            </DialogDescription>
          </DialogHeader>
          <div className="bg-muted/60 border rounded-md p-3.5 space-y-2 text-xs font-mono">
            <div className="flex justify-between border-b pb-1.5 border-border">
              <span className="text-muted-foreground">Legacy Table/ID:</span>
              <span className="font-semibold text-foreground">{selectedAction?.legacyCode}</span>
            </div>
            <div className="flex justify-between border-b pb-1.5 border-border">
              <span className="text-muted-foreground">Modern Route:</span>
              <span className="font-semibold text-foreground">/settings/{selectedAction?.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status:</span>
              <span className={`font-semibold ${
                selectedAction?.status === "in_progress" ? "text-blue-500" : "text-amber-500"
              }`}>
                {selectedAction?.status === "in_progress" ? "Under Active Development" : "Planned for Sprint 2"}
              </span>
            </div>
          </div>
          <DialogFooter className="flex sm:justify-between items-center gap-2">
            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
              <ExternalLink className="h-3 w-3" /> ข้อมูลอ้างอิงจากระบบเดิม
            </span>
            <Button size="sm" onClick={() => setSelectedAction(null)} className="h-8 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="text-xs text-muted-foreground">กำลังโหลดหน้าจอแดชบอร์ด...</div>}>
      <DashboardContent />
    </Suspense>
  )
}
