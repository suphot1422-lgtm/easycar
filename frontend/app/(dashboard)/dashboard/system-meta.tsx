import React from "react"
import {
  Settings2, ShoppingCart, CreditCard, Users, TrendingUp, Package,
  Car, ShoppingBag, Receipt, FileCheck2, Tag, UserCheck, BarChart2,
  BookOpen, Landmark, Building2, Calculator, ShieldCheck, Layers, Wrench, Coins, Sparkles,
} from "lucide-react"

export interface SystemVisualMeta {
  icon: React.ReactNode
  color: string
  bgColor: string
  description: string
}

export const SYSTEM_VISUAL_META: Record<string, SystemVisualMeta> = {
  setup: {
    icon: <Settings2 className="h-5 w-5" />,
    color: "text-rose-600 dark:text-rose-400",
    bgColor: "bg-rose-500/10",
    description: "กำหนดรหัสพื้นฐาน เลขที่เอกสาร ทะเบียนเจ้าหนี้/ลูกหนี้ สินค้า และยอดยกมาต้นงวด",
  },
  purchasing: {
    icon: <ShoppingCart className="h-5 w-5" />,
    color: "text-blue-600 dark:text-blue-400",
    bgColor: "bg-blue-500/10",
    description: "บันทึกใบสั่งซื้อ ใบรับสินค้า ใบลดหนี้/เพิ่มหนี้ และรายงานตรวจสอบการจัดซื้อ",
  },
  payment_disbursement: {
    icon: <CreditCard className="h-5 w-5" />,
    color: "text-emerald-600 dark:text-emerald-400",
    bgColor: "bg-emerald-500/10",
    description: "จัดทำใบจ่ายเงินสด ใบอนุมัติจ่าย ใบจ่ายเงิน และตัดเช็คถึงกำหนดขึ้นเงิน",
  },
  ap: {
    icon: <Users className="h-5 w-5" />,
    color: "text-indigo-600 dark:text-indigo-400",
    bgColor: "bg-indigo-500/10",
    description: "สอบถามยอดเจ้าหนี้ วิเคราะห์อายุหนี้ และรายงานการเคลื่อนไหวเจ้าหนี้การค้า",
  },
  purchase_analysis: {
    icon: <TrendingUp className="h-5 w-5" />,
    color: "text-cyan-600 dark:text-cyan-400",
    bgColor: "bg-cyan-500/10",
    description: "วิเคราะห์ยอดจัดซื้อแยกตามผู้จำหน่าย สินค้า ช่วงเวลา และเลขตัวถัง",
  },
  inventory: {
    icon: <Package className="h-5 w-5" />,
    color: "text-amber-600 dark:text-amber-400",
    bgColor: "bg-amber-500/10",
    description: "ควบคุมรับ-จ่าย โอนย้าย ปรับปรุงสต็อกสินค้า และสอบถามยอดคงเหลือคลัง",
  },
  car_sales: {
    icon: <Car className="h-5 w-5" />,
    color: "text-red-600 dark:text-red-400",
    bgColor: "bg-red-500/10",
    description: "บันทึกข้อมูลลูกค้า จองรถ สัญญาขาย ส่งมอบรถยนต์ และรายงานการขายรถ",
  },
  general_sales: {
    icon: <ShoppingBag className="h-5 w-5" />,
    color: "text-orange-600 dark:text-orange-400",
    bgColor: "bg-orange-500/10",
    description: "เปิดใบสั่งขาย ใบส่งสินค้า ใบกำกับภาษี ใบลดหนี้/เพิ่มหนี้ สำหรับสินค้าทั่วไป",
  },
  receipts: {
    icon: <Receipt className="h-5 w-5" />,
    color: "text-teal-600 dark:text-teal-400",
    bgColor: "bg-teal-500/10",
    description: "บันทึกรับเงินมัดจำ ใบเสร็จรับเงิน ตัดยอดลูกหนี้ และตรวจสอบเช็ครับ",
  },
  registration: {
    icon: <FileCheck2 className="h-5 w-5" />,
    color: "text-blue-700 dark:text-blue-400",
    bgColor: "bg-blue-600/10",
    description: "จัดการงานจดทะเบียนรถยนต์ เบิกจ่ายค่าธรรมเนียม และติดตามสถานะเล่มทะเบียน",
  },
  red_plates: {
    icon: <Tag className="h-5 w-5" />,
    color: "text-rose-600 dark:text-rose-400",
    bgColor: "bg-rose-500/10",
    description: "ลงทะเบียนป้ายแดง บันทึกการยืม-คืน เงินมัดจำ และรายงานป้ายแดงคงค้าง",
  },
  ar: {
    icon: <UserCheck className="h-5 w-5" />,
    color: "text-purple-600 dark:text-purple-400",
    bgColor: "bg-purple-500/10",
    description: "สอบถามยอดลูกหนี้ วิเคราะห์อายุหนี้ และรายงานการเคลื่อนไหวลูกหนี้การค้า",
  },
  sales_analysis: {
    icon: <BarChart2 className="h-5 w-5" />,
    color: "text-violet-600 dark:text-violet-400",
    bgColor: "bg-violet-500/10",
    description: "รายงานวิเคราะห์ยอดขาย เปรียบเทียบเป้าหมาย และสรุปผลงานตามแผนก/พนักงาน",
  },
  gl: {
    icon: <BookOpen className="h-5 w-5" />,
    color: "text-sky-700 dark:text-sky-400",
    bgColor: "bg-sky-500/10",
    description: "ผังบัญชี สมุดรายวันทั่วไป งบทดลอง สอบถามบัญชี และปิดบัญชีสิ้นเดือน/สิ้นปี",
  },
  finance: {
    icon: <Landmark className="h-5 w-5" />,
    color: "text-emerald-700 dark:text-emerald-400",
    bgColor: "bg-emerald-600/10",
    description: "กำหนดรูปแบบงบการเงิน ประมวลผลคำนวณงบดุล/งบกำไรขาดทุน และปิดงวด",
  },
  assets: {
    icon: <Building2 className="h-5 w-5" />,
    color: "text-slate-700 dark:text-slate-300",
    bgColor: "bg-slate-500/10",
    description: "ทะเบียนทรัพย์สินถาวร คำนวณค่าเสื่อมราคา การจำหน่าย และรายงานทรัพย์สิน",
  },
  tax: {
    icon: <Calculator className="h-5 w-5" />,
    color: "text-amber-700 dark:text-amber-400",
    bgColor: "bg-amber-600/10",
    description: "รายงานภาษีซื้อ ภาษีขาย หนังสือรับรองหัก ณ ที่จ่าย และตรวจสอบภาษีประจำวัน",
  },
  service_center: {
    icon: <Wrench className="h-5 w-5" />,
    color: "text-orange-600 dark:text-orange-400",
    bgColor: "bg-orange-500/10",
    description: "รับเงินศูนย์บริการ มัดจำ เจ้าหนี้ค่าอะไหล่/บริการ ประมวลผล และรายงานประจำเดือน",
  },
  security: {
    icon: <ShieldCheck className="h-5 w-5" />,
    color: "text-indigo-700 dark:text-indigo-400",
    bgColor: "bg-indigo-600/10",
    description: "จัดการบัญชีผู้ใช้งาน กลุ่มผู้ใช้ และกำหนดสิทธิ์การเข้าถึงเมนูแต่ละระบบ",
  },
  kickback: {
    icon: <Coins className="h-5 w-5" />,
    color: "text-amber-600 dark:text-amber-400",
    bgColor: "bg-amber-500/10",
    description: "โอนข้อมูล ประมวลผลตั้งลูกหนี้และบัญชี ใบแจ้งหนี้ ใบเสร็จรับเงิน และรายงานเงินจ่ายคืน",
  },
  ai_insights: {
    icon: <Sparkles className="h-5 w-5" />,
    color: "text-indigo-600 dark:text-indigo-400",
    bgColor: "bg-indigo-500/10",
    description: "ต้นแบบ AI วิเคราะห์ Dead Stock พยากรณ์กระแสเงินสด และแผนพัฒนา 2 ส่วน",
  },
}

export const DEFAULT_SYSTEM_META: SystemVisualMeta = {
  icon: <Layers className="h-5 w-5" />,
  color: "text-slate-600 dark:text-slate-400",
  bgColor: "bg-slate-500/10",
  description: "ระบบงานหลักสำหรับบันทึกข้อมูล สอบถาม และออกรายงาน",
}
