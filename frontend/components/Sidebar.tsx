"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  ChevronDown, ChevronRight, Search, Layers, LogOut, Settings,
  Settings2, ShoppingCart, Users, Package, BarChart2, ShoppingBag,
  UserCheck, TrendingUp, BookOpen, Wallet, Car, Shield,
  ClipboardList, Power, Banknote, Landmark, Receipt, UserCog, Building2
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
      // If menu link has no query param, check if pathname matches and there are no active query params in pathname
      return Array.from(searchParams.keys()).length === 0
    }
    const hParams = new URLSearchParams(hQuery)
    for (const [key, val] of hParams.entries()) {
      if (searchParams.get(key) !== val) return false
    }
    return true
  }

  // ===================================================================
  // โครงสร้างเมนูตาม AS/400 Main Menu — ตรงตาม Excel Menu-OB
  // Source: Menu-OB.xlsx (ออกแบบโดยทีม AS/400) · Menu.01 = รายการหลัก
  // ===================================================================
  const menuSections: MenuSection[] = [

    // ─── 1. กำหนดค่าเริ่มต้นระบบ ─── Menu.02-04 ───────────────────────
    {
      id: "setup1",
      number: "1",
      menuCode: "SETMNU",
      label: "กำหนดค่าเริ่มต้นระบบ",
      href: "/setup1",
      icon: <Settings2 className="h-4 w-4 text-rose-400" />,
      children: [
        // ── บันทึกข้อมูล (Menu.03) ──
        { label: "── บันทึกข้อมูล ──",                                   href: "/setup1",         badge: "" },
        { label: "กำหนดข้อมูลรหัสพื้นฐานระบบ",                          href: "/setup1/ssm110",  badge: "SSM110" },
        { label: "กำหนดเลขที่เริ่มต้นของเอกสาร",                        href: "/setup1/ssm111",  badge: "SSM120" },
        { label: "กำหนดรหัสและชื่อของลูกหนี้",                          href: "/setup1/ssm120?tab=customer",  badge: "SSM140" },
        { label: "กำหนดรหัสและชื่อของเจ้าหนี้",                         href: "/setup1/ssm120?tab=vendor",    badge: "SSM150" },
        { label: "กำหนดรหัสและชื่อของสินค้า",                           href: "/setup1/ssm130",  badge: "SSM160" },
        { label: "กำหนดเป้าหมายของยอดขาย",                              href: "/setup1/ssm160",  badge: "SSM170" },
        { label: "กำหนดจำนวนของสินค้าคงเหลือต้นงวด",                    href: "/setup1/ssm170",  badge: "SSM180" },
        { label: "กำหนดรหัสและชื่อของชนิดงาน",                          href: "/setup1/ssm180",  badge: "SSM190" },
        { label: "บันทึกรายละเอียดยอดลูกหนี้คงเหลือ",                   href: "/setup1/ssm200",  badge: "SSM200" },
        { label: "บันทึกรายละเอียดการรับเงินของลูกหนี้ต้นงวด",           href: "/setup1/ssm210",  badge: "SSM210" },
        { label: "บันทึกรายละเอียดยอดเจ้าหนี้คงเหลือ",                  href: "/setup1/ssm220",  badge: "SSM220" },
        { label: "บันทึกรายละเอียดการจ่ายเงินของเจ้าหนี้ต้นงวด",         href: "/setup1/ssm230",  badge: "SSM230" },
        // ── รายงาน (Menu.04) ──
        { label: "── รายงาน ──",                                                    href: "/setup1/reports",             badge: "" },
        { label: "รายงานข้อมูลรหัสพื้นฐานของระบบ",                                href: "/setup1/reports?r=ssr110",    badge: "SSR110" },
        { label: "รายงานรหัสและชื่อของลูกหนี้",                                    href: "/setup1/reports?r=ssr120",    badge: "SSR120" },
        { label: "รายงานรหัสและชื่อของเจ้าหนี้",                                   href: "/setup1/reports?r=ssr140",    badge: "SSR140" },
        { label: "รายงานรหัสและชื่อของสินค้า/วัตถุดิบ",                            href: "/setup1/reports?r=ssr130",    badge: "SSR130" },
        { label: "รายงานเป้าหมายของยอดขาย",                                         href: "/setup1/reports?r=ssr160",    badge: "SSR160" },
        { label: "รายงานสินค้าคงเหลือต้นงวด",                                      href: "/setup1/reports?r=ssr170",    badge: "SSR170" },
        { label: "รายงานรหัสและชื่อของชนิดงาน (Frame No.)",                        href: "/setup1/reports?r=ssr180",    badge: "SSR180" },
        { label: "รายงานยอดค้างชำระลูกหนี้ (AR Outstanding)",                      href: "/setup1/reports?r=ssr220",    badge: "SSR220" },
        { label: "รายงานการรับชำระเงินลูกหนี้",                                    href: "/setup1/reports?r=ssr210",    badge: "SSR210" },
        { label: "รายงานยอดค้างชำระเจ้าหนี้ (AP Outstanding)",                     href: "/setup1/reports?r=ssr240",    badge: "SSR240" },
        { label: "รายงานการจ่ายชำระเงินเจ้าหนี้",                                  href: "/setup1/reports?r=ssr230",    badge: "SSR230" },
      ],
    },

    // ─── 2. ระบบจัดซื้อและรับสินค้า ─── Menu.05-09 ────────────────────
    {
      id: "purord",
      number: "2",
      menuCode: "PURMNU",
      label: "ระบบจัดซื้อและรับสินค้า",
      icon: <ShoppingCart className="h-4 w-4 text-blue-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                         href: "/purchasing",              badge: "" },
        { label: "เปิดและพิมพ์ใบขอเสนอซื้อ",                                   href: "/purchasing/rfq",          badge: "PUM110" },
        { label: "บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",                  href: "/purchasing/po-rfq",       badge: "PUM120" },
        { label: "บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ",               href: "/purchasing/po",           badge: "PUM130" },
        { label: "พิมพ์ใหม่หรือยกเลิกใบสั่งซื้อสินค้า",                        href: "/purchasing/po-cancel",   badge: "PUM140" },
        { label: "บันทึกและพิมพ์ใบรับสินค้า อ้างถึงใบสั่งซื้อ",                href: "/purchasing/receive-po",  badge: "PUM150" },
        { label: "บันทึกและพิมพ์ใบรับสินค้าไม่อ้างใบสั่งซื้อ",                 href: "/purchasing/receive",     badge: "PUM160" },
        { label: "ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย",                    href: "/purchasing/tax-release", badge: "PUM170" },
        { label: "── ประมวลผล ──",                                             href: "/purchasing/process",     badge: "" },
        { label: "รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ",           href: "/purchasing/process",     badge: "PUP110" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                                href: "/purchasing/daily",       badge: "" },
        { label: "รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน",                   href: "/purchasing/daily",       badge: "PUR110" },
        { label: "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบเจ้าหนี้",            href: "/purchasing/daily-ap",    badge: "PUR120" },
        { label: "── รายงาน ──",                                               href: "/purchasing/reports",     badge: "" },
        { label: "รายงานใบสั่งซื้อคงค้าง",                                     href: "/purchasing/reports",     badge: "PUR210" },
        { label: "รายงานการรับสินค้าตามใบสั่งซื้อ",                            href: "/purchasing/reports",     badge: "PUR220" },
        { label: "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน",                   href: "/purchasing/reports",     badge: "PUR230" },
      ],
    },

    // ─── 3. ระบบตั้งเบิกและจ่ายเงิน ─── Menu.10-12 ────────────────────
    {
      id: "disbur",
      number: "3",
      menuCode: "DISMNU",
      label: "ระบบตั้งเบิกและจ่ายเงิน",
      icon: <Banknote className="h-4 w-4 text-emerald-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                   href: "/disbursement",           badge: "" },
        { label: "จัดทำใบอนุมัติการจ่ายเงิน",                           href: "/disbursement/approve",   badge: "DIM110" },
        { label: "ปล่อยใบอนุมัติการจ่ายเงิน",                          href: "/disbursement/release",   badge: "DIM120" },
        { label: "จัดทำใบจ่ายเงินอ้างถึงใบอนุมัติ",                    href: "/disbursement/pay-ref",   badge: "DIM130" },
        { label: "จัดทำใบจ่ายเงินไม่อ้างถึงใบอนุมัติ",                 href: "/disbursement/pay-noref", badge: "DIM140" },
        { label: "จัดทำใบจ่ายเงินสด",                                  href: "/disbursement/cash",      badge: "DIM150" },
        { label: "จัดทำการโอนเงินระหว่างธนาคาร",                       href: "/disbursement/transfer",  badge: "DIM160" },
        { label: "ตัดเช็คที่ถึงกำหนดขึ้นเงินกับธนาคาร",               href: "/disbursement/check",     badge: "DIM170" },
        { label: "ทำการเปลี่ยนหรือแลกเช็ค",                            href: "/disbursement/swap",      badge: "DIM180" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                        href: "/disbursement/daily",     badge: "" },
        { label: "รายงาน ตรวจสอบการจ่ายเงินประจำวัน",                  href: "/disbursement/daily",     badge: "DIR110" },
      ],
    },

    // ─── 4. ระบบเจ้าหนี้การค้า ─── Menu.13-15 ─────────────────────────
    {
      id: "accpay",
      number: "4",
      menuCode: "APMNU",
      label: "ระบบเจ้าหนี้การค้า",
      icon: <Users className="h-4 w-4 text-indigo-400" />,
      children: [
        { label: "── รายงาน ──",                                          href: "/ap/reports",  badge: "" },
        { label: "รายงานเจ้าหนี้คงค้าง",                                  href: "/ap/reports",  badge: "APR110" },
        { label: "รายงานเช็คล่วงหน้าคงค้าง",                             href: "/ap/reports",  badge: "APR120" },
        { label: "รายงานวิเคราะห์อายุเจ้าหนี้",                           href: "/ap/reports",  badge: "APR130" },
        { label: "รายงานรายละเอียดความเคลื่อนไหวเจ้าหนี้",               href: "/ap/reports",  badge: "APR140" },
        { label: "รายงานสรุปความเคลื่อนไหวเจ้าหนี้",                     href: "/ap/reports",  badge: "APR150" },
        { label: "รายงานใบอนุมัติคงค้าง",                                href: "/ap/reports",  badge: "APR160" },
        { label: "รายงานความเคลื่อนไหวใบอนุมัติ",                        href: "/ap/reports",  badge: "APR170" },
        { label: "── สอบถามข้อมูล ──",                                   href: "/ap/inquiry", badge: "" },
        { label: "สอบถามข้อมูลระบบเจ้าหนี้",                             href: "/ap/inquiry", badge: "APQ110" },
      ],
    },

    // ─── 5. ระบบวิเคราะห์จัดซื้อ ─── Menu.16-18 ───────────────────────
    {
      id: "recanl",
      number: "5",
      menuCode: "PAMNU",
      label: "ระบบวิเคราะห์จัดซื้อ",
      icon: <BarChart2 className="h-4 w-4 text-sky-400" />,
      children: [
        { label: "── รายงาน ──",                                          href: "/purchase-analysis/reports",  badge: "" },
        { label: "รายงานการรับสินค้ารายวัน",                               href: "/purchase-analysis/reports",  badge: "PAR110" },
        { label: "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้",         href: "/purchase-analysis/reports",  badge: "PAR120" },
        { label: "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า",           href: "/purchase-analysis/reports",  badge: "PAR130" },
        { label: "รายงานวิเคราะห์อันดับยอดรับสินค้า",                     href: "/purchase-analysis/reports",  badge: "PAR140" },
        { label: "รายงานวิเคราะห์อันดับราคาสั่งซื้อ",                     href: "/purchase-analysis/reports",  badge: "PAR150" },
        { label: "── สอบถามข้อมูล ──",                                   href: "/purchase-analysis/inquiry", badge: "" },
        { label: "สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า",                  href: "/purchase-analysis/inquiry", badge: "PAQ110" },
      ],
    },

    // ─── 6. ระบบสินค้าคงคลัง ─── Menu.19-23 ───────────────────────────
    {
      id: "invent",
      number: "6",
      menuCode: "ICMNU",
      label: "ระบบสินค้าคงคลัง",
      icon: <Package className="h-4 w-4 text-amber-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                    href: "/inventory",              badge: "" },
        { label: "ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท",                   href: "/inventory/receive",      badge: "ICM110" },
        { label: "ขั้นตอนการโอนออกสินค้า ระหว่างสาขา",                  href: "/inventory/transfer-out", badge: "ICM120" },
        { label: "ขั้นตอนการโอนรับสินค้า ระหว่างสาขา",                  href: "/inventory/transfer-in",  badge: "ICM130" },
        { label: "ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง",               href: "/inventory/move",         badge: "ICM140" },
        { label: "พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า",                    href: "/inventory/print",        badge: "ICM150" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                         href: "/inventory/daily",        badge: "" },
        { label: "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า",        href: "/inventory/daily",        badge: "ICR110" },
        { label: "── รายงาน ──",                                         href: "/inventory/reports",      badge: "" },
        { label: "รายงานสินค้าคงเหลือ",                                  href: "/inventory/reports",      badge: "ICR210" },
        { label: "รายงานความเคลื่อนไหวสินค้าประจำเดือน",                 href: "/inventory/reports",      badge: "ICR220" },
        { label: "รายงานวิเคราะห์อายุสินค้าคงคลัง",                      href: "/inventory/reports",      badge: "ICR230" },
        { label: "── สอบถามข้อมูล ──",                                   href: "/inventory/inquiry",      badge: "" },
        { label: "สอบถามข้อมูลระบบสินค้าคงคลัง",                        href: "/inventory/inquiry",      badge: "ICQ110" },
      ],
    },

    // ─── 7. ระบบขายรถยนต์ ─── Menu.24-27 ─────────────────────────────
    {
      id: "carsal",
      number: "7",
      menuCode: "CARMNU",
      label: "ระบบขายรถยนต์",
      icon: <Car className="h-4 w-4 text-red-400" />,
      children: [
        { label: "── บันทึกรหัสลูกค้า ──",                                href: "/car-sales/customer",     badge: "" },
        { label: "บันทึก/แก้ไข ประวัติลูกค้า",                           href: "/car-sales/customer",     badge: "CRM110" },
        { label: "บันทึก/แก้ไข ประวัติผู้ค้ำประกัน",                     href: "/car-sales/guarantor",    badge: "CRM120" },
        { label: "── บันทึกข้อมูล ──",                                   href: "/car-sales",              badge: "" },
        { label: "บันทึก/แก้ไข ใบขอซื้อรถยนต์",                         href: "/car-sales",              badge: "CRM210" },
        { label: "บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง",           href: "/car-sales/accessories",  badge: "CRM220" },
        { label: "บันทึก/แก้ไข เงินรับแทนล่วงหน้า",                     href: "/car-sales/advance",      badge: "CRM230" },
        { label: "บันทึก การอนุมัติขายรถยนต์",                           href: "/car-sales/approve",      badge: "CRM240" },
        { label: "── รายงาน ──",                                         href: "/car-sales/reports",      badge: "" },
        { label: "รายงานใบขอซื้อรถยนต์ประจำวัน",                        href: "/car-sales/reports",      badge: "CRR110" },
        { label: "รายงานการอนุมัติขายรถยนต์ประจำวัน",                    href: "/car-sales/reports",      badge: "CRR120" },
        { label: "รายงานค่าคอมมิสชั่น ตามพนักงานขาย",                   href: "/car-sales/reports",      badge: "CRR130" },
        { label: "รายงานใบขอซื้อรถยนต์คงค้าง",                          href: "/car-sales/reports",      badge: "CRR140" },
      ],
    },

    // ─── 8. ระบบขายสินค้าทั่วไป ─── Menu.28-32 ───────────────────────
    {
      id: "gensale",
      number: "8",
      menuCode: "SLMNU",
      label: "ระบบขายสินค้าทั่วไป",
      icon: <ShoppingBag className="h-4 w-4 text-orange-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                       href: "/sales",              badge: "" },
        { label: "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า",                       href: "/sales",              badge: "SLM110" },
        { label: "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อ",              href: "/sales/approve",      badge: "SLM120" },
        { label: "เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อ",         href: "/sales/invoice-ref",  badge: "SLM130" },
        { label: "เปิดใบส่งสินค้า/ใบกำกับภาษี ไม่อ้างถึงใบคำสั่งซื้อ",      href: "/sales/invoice",      badge: "SLM140" },
        { label: "เปิดใบรับคืน/ส่งคืนสินค้า",                               href: "/sales/return",       badge: "SLM150" },
        { label: "── ประมวลผล ──",                                           href: "/sales/process",      badge: "" },
        { label: "รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย",           href: "/sales/process",      badge: "SLP110" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                             href: "/sales/daily",        badge: "" },
        { label: "รายงาน ตรวจสอบใบคำสั่งซื้อจากลูกค้าประจำวัน",             href: "/sales/daily",        badge: "SLR110" },
        { label: "รายงาน ตรวจสอบใบส่งสินค้าประจำวัน",                      href: "/sales/daily",        badge: "SLR120" },
        { label: "── รายงาน ──",                                             href: "/sales/reports",      badge: "" },
        { label: "รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง",                       href: "/sales/reports",      badge: "SLR210" },
        { label: "รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า",                 href: "/sales/reports",      badge: "SLR220" },
        { label: "รายงานแสดงผลกำไรขาดทุนตามรหัสงาน",                        href: "/sales/reports",      badge: "SLR230" },
      ],
    },

    // ─── 9. ระบบรับเงิน ─────────────────────────────────────────────
    {
      id: "cuspay",
      number: "9",
      menuCode: "PAYMNU",
      label: "ระบบรับเงิน",
      icon: <Wallet className="h-4 w-4 text-teal-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                  href: "/payment",       badge: "" },
        { label: "บันทึกข้อมูลการรับเงิน",                              href: "/payment",       badge: "PAM110" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                        href: "/payment/daily", badge: "" },
        { label: "รายงานตรวจสอบการรับเงินประจำวัน",                     href: "/payment/daily", badge: "PAR110" },
      ],
    },

    // ─── 10. ระบบทะเบียน ────────────────────────────────────────────
    {
      id: "cusreg",
      number: "10",
      menuCode: "REGMNU",
      label: "ระบบทะเบียน",
      icon: <ClipboardList className="h-4 w-4 text-lime-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                  href: "/registration",          badge: "" },
        { label: "บันทึกข้อมูลทะเบียนรถ",                              href: "/registration",          badge: "REM110" },
        { label: "── รายงาน ──",                                         href: "/registration/reports",  badge: "" },
        { label: "รายงานข้อมูลทะเบียนรถ",                               href: "/registration/reports",  badge: "RER110" },
      ],
    },

    // ─── 11. ระบบป้ายแดง ────────────────────────────────────────────
    {
      id: "redpat",
      number: "11",
      menuCode: "RDPMNU",
      label: "ระบบป้ายแดง",
      icon: <Shield className="h-4 w-4 text-rose-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                  href: "/red-plate",          badge: "" },
        { label: "บันทึกข้อมูลป้ายแดง",                                href: "/red-plate",          badge: "RPM110" },
        { label: "── รายงาน ──",                                         href: "/red-plate/reports",  badge: "" },
        { label: "รายงานข้อมูลป้ายแดง",                                 href: "/red-plate/reports",  badge: "RPR110" },
      ],
    },

    // ─── 12. ระบบลูกหนี้การค้า ────────────────────────────────────
    {
      id: "accrec",
      number: "12",
      menuCode: "ARMNU",
      label: "ระบบลูกหนี้การค้า",
      icon: <UserCheck className="h-4 w-4 text-purple-400" />,
      children: [
        { label: "── รายงาน ──",                                         href: "/ar/reports",   badge: "" },
        { label: "รายงานลูกหนี้คงค้าง",                                  href: "/ar/reports",   badge: "ARR110" },
        { label: "รายงานวิเคราะห์อายุลูกหนี้",                           href: "/ar/reports",   badge: "ARR120" },
        { label: "รายงานรายละเอียดความเคลื่อนไหวลูกหนี้",               href: "/ar/reports",   badge: "ARR130" },
        { label: "รายงานสรุปความเคลื่อนไหวลูกหนี้",                     href: "/ar/reports",   badge: "ARR140" },
        { label: "── สอบถามข้อมูล ──",                                   href: "/ar/inquiry",  badge: "" },
        { label: "สอบถามข้อมูลระบบลูกหนี้",                              href: "/ar/inquiry",  badge: "ARQ110" },
      ],
    },

    // ─── 13. ระบบวิเคราะห์ขาย ─────────────────────────────────────
    {
      id: "salanl",
      number: "13",
      menuCode: "SAMNU",
      label: "ระบบวิเคราะห์ขาย",
      icon: <TrendingUp className="h-4 w-4 text-cyan-400" />,
      children: [
        { label: "── รายงาน ──",                                         href: "/sales-analysis/reports", badge: "" },
        { label: "รายงานการขายรายวัน",                                   href: "/sales-analysis/reports", badge: "SAR110" },
        { label: "รายงานยอดขายต่อเดือน/ปี ตามรหัสลูกค้า",               href: "/sales-analysis/reports", badge: "SAR120" },
        { label: "รายงานยอดขายต่อเดือน/ปี ตามรหัสสินค้า",               href: "/sales-analysis/reports", badge: "SAR130" },
        { label: "รายงานวิเคราะห์อันดับยอดขาย",                         href: "/sales-analysis/reports", badge: "SAR140" },
      ],
    },

    // ─── 14. ระบบบัญชี ────────────────────────────────────────────
    {
      id: "glmain",
      number: "14",
      menuCode: "GLMNU",
      label: "ระบบบัญชี",
      icon: <BookOpen className="h-4 w-4 text-blue-400" />,
      children: [
        { label: "── กำหนดค่าเริ่มต้น ──",                              href: "/accounting/setup",       badge: "" },
        { label: "กำหนดค่าเริ่มต้นระบบบัญชี",                           href: "/accounting/setup",       badge: "GLM110" },
        { label: "── บันทึกข้อมูล ──",                                  href: "/accounting",             badge: "" },
        { label: "บันทึกเอกสารบัญชี",                                   href: "/accounting",             badge: "GLM210" },
        { label: "── รายงาน ──",                                         href: "/accounting/reports",     badge: "" },
        { label: "รายงานบัญชีและงบการเงิน",                              href: "/accounting/reports",     badge: "GLR110" },
        { label: "── สอบถามข้อมูล ──",                                   href: "/accounting/inquiry",     badge: "" },
        { label: "สอบถามข้อมูลบัญชี",                                   href: "/accounting/inquiry",     badge: "GLQ110" },
        { label: "── การปิดสิ้นเดือน ──",                               href: "/accounting/month-end",   badge: "" },
        { label: "ปิดสิ้นเดือนระบบบัญชี",                               href: "/accounting/month-end",   badge: "GLP110" },
        { label: "── การปิดสิ้นปี ──",                                  href: "/accounting/year-end",    badge: "" },
        { label: "ปิดสิ้นปีระบบบัญชี",                                  href: "/accounting/year-end",    badge: "GLP120" },
      ],
    },

    // ─── 15. ระบบการเงิน ──────────────────────────────────────────
    {
      id: "finance",
      number: "15",
      menuCode: "FNMNU",
      label: "ระบบการเงิน",
      icon: <Landmark className="h-4 w-4 text-violet-400" />,
      children: [
        { label: "── กำหนดรูปแบบรายงาน ──",                             href: "/finance/setup",      badge: "" },
        { label: "กำหนดรูปแบบรายงานการเงิน",                            href: "/finance/setup",      badge: "FNM110" },
        { label: "── คำนวณ ──",                                          href: "/finance/calculate",  badge: "" },
        { label: "คำนวณงบการเงิน",                                      href: "/finance/calculate",  badge: "FNP110" },
        { label: "── รูปแบบรายงาน ──",                                  href: "/finance/reports",    badge: "" },
        { label: "รายงานงบการเงิน",                                     href: "/finance/reports",    badge: "FNR110" },
        { label: "── ปิดสิ้นเดือน ──",                                  href: "/finance/month-end",  badge: "" },
        { label: "ปิดสิ้นเดือนระบบการเงิน",                             href: "/finance/month-end",  badge: "FNP210" },
        { label: "── ปิดสิ้นปี ──",                                     href: "/finance/year-end",   badge: "" },
        { label: "ปิดสิ้นปีระบบการเงิน",                                href: "/finance/year-end",   badge: "FNP220" },
      ],
    },

    // ─── 16. ระบบทรัพย์สิน ────────────────────────────────────────
    {
      id: "assets",
      number: "16",
      menuCode: "ASSMNU",
      label: "ระบบทรัพย์สิน",
      icon: <Building2 className="h-4 w-4 text-amber-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                  href: "/assets",          badge: "" },
        { label: "บันทึกข้อมูลทรัพย์สิน",                               href: "/assets",          badge: "ASM110" },
        { label: "── รายงาน ──",                                         href: "/assets/reports",  badge: "" },
        { label: "รายงานทรัพย์สิน",                                     href: "/assets/reports",  badge: "ASR110" },
      ],
    },

    // ─── 17. ระบบภาษี ─────────────────────────────────────────────
    {
      id: "taxsys",
      number: "17",
      menuCode: "TAXMNU",
      label: "ระบบภาษี",
      icon: <Receipt className="h-4 w-4 text-pink-400" />,
      children: [
        { label: "── ระบบจัดซื้อ ──",                                   href: "/tax/purchasing", badge: "" },
        { label: "ภาษีซื้อ",                                            href: "/tax/purchasing", badge: "TXP110" },
        { label: "── ระบบขาย ──",                                        href: "/tax/sales",      badge: "" },
        { label: "ภาษีขาย",                                             href: "/tax/sales",      badge: "TXS110" },
        { label: "── รายงานตรวจสอบ ──",                                  href: "/tax/reports",    badge: "" },
        { label: "รายงานตรวจสอบภาษี",                                   href: "/tax/reports",    badge: "TXR110" },
      ],
    },

    // ─── 18. กำหนดสิทธิผู้ใช้โปรแกรม ─────────────────────────────
    {
      id: "usrset",
      number: "18",
      menuCode: "USRMNU",
      label: "กำหนดสิทธิผู้ใช้โปรแกรม",
      icon: <UserCog className="h-4 w-4 text-slate-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                  href: "/user-rights",  badge: "" },
        { label: "กำหนดสิทธิผู้ใช้งานระบบ",                             href: "/user-rights",  badge: "USM110" },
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
          const hasActiveChild = section.children?.some((c) => c.href && isLinkActive(c.href))

          const isActive = isLinkActive(section.href)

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

              {/* Sub items — แบ่ง group ตาม divider และทำ collapsible */}
              {section.children && isExp && (() => {
                // สร้าง groups: แต่ละ group เริ่มต้นด้วย divider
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
                    // รายการก่อน divider แรก — ใส่ group แบบไม่มี header
                    if (groups.length === 0) groups.push({ divider: { label: "" }, items: [] })
                    groups[0].items.push(child)
                  }
                }

                return (
                  <div className="pl-4 ml-2 border-l border-slate-200 space-y-0.5 transition-all">
                    {groups.map((group) => {
                      const subKey = `${section.id}|${group.divider.label}`
                      const isSubExp = subExpanded[subKey] !== false // default = true
                      const hasDivider = group.divider.label !== ""
                      const anyChildActive = group.items.some(c => isLinkActive(c.href))

                      return (
                        <div key={subKey}>
                          {/* Sub-section header (divider) — คลิกย่อ/ขยาย */}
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

                          {/* Items ใน group */}
                          {(!hasDivider || isSubExp) && group.items.map((child) => {
                            const isActive = isLinkActive(child.href)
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
                      )
                    })}
                  </div>
                )
              })()}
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
