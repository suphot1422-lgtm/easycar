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
        { label: "รายงานข้อมูลรหัสพื้นฐานของระบบ",                                  href: "/setup1/reports?r=ssr110",    badge: "SSR110" },
        { label: "รายงานรหัสและชื่อของลูกหนี้",                                     href: "/setup1/reports?r=ssr120",    badge: "SSR120" },
        { label: "  - เรียงตามรหัสลูกหนี้",                                         href: "/setup1/reports?r=ssr120",    badge: "SSR120" },
        { label: "  - เรียงตามรหัสลูกหนี้และแผนก",                                   href: "/setup1/reports?r=ssr121",    badge: "SSR121" },
        { label: "รายงานรหัสและชื่อของเจ้าหนี้",                                    href: "/setup1/reports?r=ssr140",    badge: "SSR140" },
        { label: "  - เรียงตามรหัสเจ้าหนี้",                                        href: "/setup1/reports?r=ssr140",    badge: "SSR140" },
        { label: "  - เรียงตามรหัสเจ้าหนี้และแผนก",                                  href: "/setup1/reports?r=ssr141",    badge: "SSR141" },
        { label: "  - เรียงตามชื่อของเจ้าหนี้",                                     href: "/setup1/reports?r=ssr142",    badge: "SSR142" },
        { label: "รายงานรหัสและชื่อของสินค้า",                                      href: "/setup1/reports?r=ssr130",    badge: "SSR130" },
        { label: "รายงานเป้าหมายของยอดขาย",                                         href: "/setup1/reports?r=ssr160",    badge: "SSR160" },
        { label: "  - เรียงตามรหัสสินค้า",                                          href: "/setup1/reports?r=ssr160",    badge: "SSR160" },
        { label: "  - เรียงตามรหัสลูกค้าและรหัสสินค้า",                              href: "/setup1/reports?r=ssr161",    badge: "SSR161" },
        { label: "รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า",              href: "/setup1/reports?r=ssr150",    badge: "SSR150" },
        { label: "  - สินค้าประเภททั่วไป",                                         href: "/setup1/reports?r=ssr150",    badge: "SSR150" },
        { label: "  - สินค้าประเภททรัพย์สิน",                                       href: "/setup1/reports?r=ssr151",    badge: "SSR151" },
        { label: "รายงานสินค้าคงเหลือต้นงวด",                                       href: "/setup1/reports?r=ssr170",    badge: "SSR170" },
        { label: "รายงานรหัสและชื่อของชนิดงาน",                                     href: "/setup1/reports?r=ssr180",    badge: "SSR180" },
        { label: "รายงานความเคลื่อนไหวระบบลูกหนี้",                                 href: "/setup1/reports?r=ssr210",    badge: "SSR210" },
        { label: "รายงานความเคลื่อนไหวระบบเจ้าหนี้",                                href: "/setup1/reports?r=ssr230",    badge: "SSR230" },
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
        { label: "── บันทึกข้อมูล ──",                                              href: "/purchasing",              badge: "" },
        { label: "เปิดและพิมพ์ใบขอเสนอซื้อ",                                        href: "/purchasing/rfq",          badge: "PUM110" },
        { label: "บันทึกและพิมพ์ใบสั่งซื้อ อ้างใบขอเสนอซื้อ",                       href: "/purchasing/po-rfq",       badge: "PUM120" },
        { label: "บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ",                    href: "/purchasing/po",           badge: "PUM130" },
        { label: "พิมพ์ใหม่หรือยกเลิกใบสั่งซื้อสินค้า",                             href: "/purchasing/po-cancel",   badge: "PUM140" },
        { label: "บันทึกและพิมพ์ใบรับสินค้า อ้างถึงใบสั่งซื้อ",                     href: "/purchasing/receive-po",  badge: "PUM150" },
        { label: "บันทึกและพิมพ์ใบรับสินค้าไม่อ้างใบสั่งซื้อ",                      href: "/purchasing/receive",     badge: "PUM160" },
        { label: "ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย",                         href: "/purchasing/tax-release", badge: "PUM170" },
        { label: "── ประมวลผล ──",                                                  href: "/purchasing/process",     badge: "" },
        { label: "รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ",                href: "/purchasing/process",     badge: "PUP110" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                                     href: "/purchasing/daily",       badge: "" },
        { label: "รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน",                        href: "/purchasing/daily",       badge: "PUR110" },
        { label: "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบเจ้าหนี้",                 href: "/purchasing/daily-ap",    badge: "PUR120" },
        { label: "รายงาน ตรวจสอบใบกำกับภาษีประจำวัน",                               href: "/purchasing/daily",       badge: "" },
        { label: "  - เรียงตามรหัสคลังสินค้า",                                      href: "/purchasing/daily?r=pur130", badge: "PUR130" },
        { label: "  - เรียงตามรหัสเจ้าหนี้",                                        href: "/purchasing/daily?r=pur131", badge: "PUR131" },
        { label: "รายงาน ตรวจสอบใบรับสินค้าประจำวัน",                               href: "/purchasing/daily",       badge: "" },
        { label: "  - เรียงตามรหัสคลังสินค้า",                                      href: "/purchasing/daily?r=pur140", badge: "PUR140" },
        { label: "  - เรียงตามรหัสเจ้าหนี้",                                        href: "/purchasing/daily?r=pur141", badge: "PUR141" },
        { label: "  - รายงานสรุป",                                                 href: "/purchasing/daily?r=pur142", badge: "PUR142" },
        { label: "── รายงาน ──",                                                    href: "/purchasing/reports",     badge: "" },
        { label: "รายงานใบสั่งซื้อคงค้าง",                                          href: "/purchasing/reports",     badge: "" },
        { label: "  - เรียงตามเลขที่ใบสั่งซื้อ",                                    href: "/purchasing/reports?r=pur210", badge: "PUR210" },
        { label: "  - เรียงตามรหัสเจ้าหนี้",                                        href: "/purchasing/reports?r=pur211", badge: "PUR211" },
        { label: "  - เรียงตามรหัสงาน",                                             href: "/purchasing/reports?r=pur212", badge: "PUR212" },
        { label: "รายงานการรับสินค้าตามใบสั่งซื้อ",                                 href: "/purchasing/reports",     badge: "" },
        { label: "  - เรียงตามเลขที่ใบสั่งซื้อ",                                    href: "/purchasing/reports?r=pur220", badge: "PUR220" },
        { label: "  - เรียงตามรหัสเจ้าหนี้",                                        href: "/purchasing/reports?r=pur221", badge: "PUR221" },
        { label: "  - เรียงตามรหัสงาน",                                             href: "/purchasing/reports?r=pur222", badge: "PUR222" },
        { label: "รายงานปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน",                        href: "/purchasing/reports?r=pur230", badge: "PUR230" },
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
      href: "/ap/apq110",
      icon: <Users className="h-4 w-4 text-indigo-400" />,
      children: [
        { label: "── สอบถามข้อมูล ──",                                               href: "/ap/apq110", badge: "" },
        { label: "สอบถามข้อมูลระบบเจ้าหนี้",                                          href: "/ap/apq110", badge: "APQ110" },
        { label: "── รายงาน ──",                                                      href: "/ap/reports",  badge: "" },
        { label: "รายงานเจ้าหนี้คงค้าง (เรียงตามวันที่ใบกำกับภาษี)",                  href: "/ap/reports?r=apr110",  badge: "APR110" },
        { label: "รายงานเจ้าหนี้คงค้าง (เรียงตามวันครบกำหนด)",                       href: "/ap/reports?r=apr111",  badge: "APR111" },
        { label: "รายงานเจ้าหนี้คงค้าง (เรียงตามรหัสเจ้าหนี้)",                      href: "/ap/reports?r=apr112",  badge: "APR112" },
        { label: "รายงานเช็คลงวันที่ล่วงหน้าคงค้าง (เรียงตามเลขที่เช็ค)",            href: "/ap/reports?r=apr120",  badge: "APR120" },
        { label: "รายงานเช็คลงวันที่ล่วงหน้าคงค้าง (เรียงตามวันที่จ่าย)",            href: "/ap/reports?r=apr121",  badge: "APR121" },
        { label: "รายงานเช็คลงวันที่ล่วงหน้าคงค้าง (เรียงตามวันครบกำหนด)",          href: "/ap/reports?r=apr122",  badge: "APR122" },
        { label: "รายงานวิเคราะห์อายุเจ้าหนี้",                                       href: "/ap/reports?r=apr130",  badge: "APR130" },
        { label: "รายงานแสดงรายละเอียดวิเคราะห์อายุเจ้าหนี้",                        href: "/ap/reports?r=apr131",  badge: "APR131" },
        { label: "รายงานรายละเอียดความเคลื่อนไหวเจ้าหนี้",                           href: "/ap/reports?r=apr140",  badge: "APR140" },
        { label: "รายงานสรุปความเคลื่อนไหวเจ้าหนี้",                                 href: "/ap/reports?r=apr150",  badge: "APR150" },
        { label: "รายงานใบอนุมัติคงค้าง",                                             href: "/ap/reports?r=apr160",  badge: "APR160" },
        { label: "รายงานความเคลื่อนไหวใบอนุมัติ",                                    href: "/ap/reports?r=apr170",  badge: "APR170" },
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
        { label: "── รายงาน ──",                                                      href: "/purchase-analysis/reports",  badge: "" },
        { label: "รายงานการรับสินค้ารายวัน",                                          href: "/purchase-analysis/reports",  badge: "" },
        { label: "  - เรียงตามรหัสสินค้า",                                            href: "/purchase-analysis/reports?r=par110", badge: "PAR110" },
        { label: "  - เรียงตามวันรับสินค้า",                                          href: "/purchase-analysis/reports?r=par111", badge: "PAR111" },
        { label: "  - เรียงตามรหัสงาน",                                              href: "/purchase-analysis/reports?r=par112", badge: "PAR112" },
        { label: "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้",                   href: "/purchase-analysis/reports?r=par120", badge: "PAR120" },
        { label: "รายงานยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า",                     href: "/purchase-analysis/reports?r=par130", badge: "PAR130" },
        { label: "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า",         href: "/purchase-analysis/reports?r=par140", badge: "PAR140" },
        { label: "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า",                        href: "/purchase-analysis/reports?r=par150", badge: "PAR150" },
        { label: "รายงานยอดรับสินค้าต่อปี ภายใต้รหัสงาน",                           href: "/purchase-analysis/reports?r=par160", badge: "PAR160" },
        { label: "รายงานวิเคราะห์อันดับยอดรับสินค้า",                               href: "/purchase-analysis/reports",  badge: "" },
        { label: "  - เรียงตามรหัสเจ้าหนี้",                                        href: "/purchase-analysis/reports?r=par170", badge: "PAR170" },
        { label: "  - เรียงตามรหัสสินค้า",                                          href: "/purchase-analysis/reports?r=par171", badge: "PAR171" },
        { label: "  - เรียงตามรหัสงาน",                                             href: "/purchase-analysis/reports?r=par172", badge: "PAR172" },
        { label: "รายงานวิเคราะห์อันดับราคาสั่งซื้อ ภายใต้รหัสเจ้าหนี้",            href: "/purchase-analysis/reports?r=par180", badge: "PAR180" },
        { label: "รายงานประวัติการส่งสินค้า เทียบจากวันสั่ง",                       href: "/purchase-analysis/reports?r=par190", badge: "PAR190" },
        { label: "รายงานประวัติการส่งคืนสินค้า",                                     href: "/purchase-analysis/reports?r=par200", badge: "PAR200" },
        { label: "── สอบถามข้อมูล ──",                                               href: "/purchase-analysis/inquiry", badge: "" },
        { label: "สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า",                             href: "/purchase-analysis/inquiry", badge: "PAQ110" },
      ],
    },

    // ─── 6. ระบบสินค้าคงคลัง ─── Menu.19-23 ───────────────────────────
    {
      id: "invent",
      number: "6",
      menuCode: "ICMNU",
      label: "ระบบสินค้าคงคลัง (INVSRC)",
      href: "/inventory/icm110",
      icon: <Package className="h-4 w-4 text-amber-400" />,
      children: [
        { label: "── ข้อมูลสินค้า & สต็อก ──",                                    href: "/inventory/icm110",              badge: "" },
        { label: "แฟ้มข้อมูลสินค้าและอะไหล่",                                   href: "/inventory/icm110",      badge: "ICM110" },
        { label: "ตรวจสอบสต็อกคงเหลือ & Serial No.",                            href: "/inventory/icm110", badge: "ICM120" },
        { label: "โอนย้ายสินค้าระหว่างคลัง/สาขา",                               href: "/inventory/icm110",  badge: "ICM210" },
        { label: "ประเมินมูลค่าสินค้าคงคลัง",                                  href: "/inventory/icm110",         badge: "ICQ110" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                                 href: "/inventory/daily",        badge: "" },
        { label: "รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า",               href: "/inventory/daily",        badge: "ICR110" },
        { label: "รายงาน ค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า",          href: "/inventory/daily",        badge: "ICR120" },
        { label: "── รายงาน ──",                                                 href: "/inventory/reports",      badge: "" },
        { label: "รายงานสินค้าคงเหลือ",                                         href: "/inventory/reports",      badge: "" },
        { label: "  - เรียงตามรหัสสินค้า",                                      href: "/inventory/reports?r=icr210", badge: "ICR210" },
        { label: "  - เรียงตามคลังสินค้า",                                      href: "/inventory/reports?r=icr211", badge: "ICR211" },
        { label: "  - เรียงตามรหัสงาน",                                         href: "/inventory/reports?r=icr212", badge: "ICR212" },
        { label: "  - เรียงตามสินค้า / ล๊อต",                                    href: "/inventory/reports?r=icr213", badge: "ICR213" },
        { label: "  - เรียงตามคลัง / ล๊อต",                                      href: "/inventory/reports?r=icr214", badge: "ICR214" },
        { label: "  - เรียงตามงาน  / ล๊อต",                                     href: "/inventory/reports?r=icr215", badge: "ICR215" },
        { label: "รายงานความเคลื่อนไหวสินค้าประจำเดือน",                         href: "/inventory/reports",      badge: "" },
        { label: "  - เรียงตามรหัสสินค้า",                                      href: "/inventory/reports?r=icr220", badge: "ICR220" },
        { label: "  - เรียงตามรหัสสินค้า / ล๊อต",                                href: "/inventory/reports?r=icr221", badge: "ICR221" },
        { label: "รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน",                    href: "/inventory/reports",      badge: "" },
        { label: "  - เรียงตามรหัสสินค้า",                                      href: "/inventory/reports?r=icr225", badge: "ICR225" },
        { label: "  - เรียงตามคลังสินค้า",                                      href: "/inventory/reports?r=icr226", badge: "ICR226" },
        { label: "รายงานการเบิกใช้วัตถุดิบภายใต้รหัสงาน",                       href: "/inventory/reports?r=icr230", badge: "ICR230" },
        { label: "รายงานวิเคราะห์อายุสินค้าคงคลัง",                             href: "/inventory/reports",      badge: "" },
        { label: "  - สรุปความเคลื่อนไหว",                                      href: "/inventory/reports?r=icr240", badge: "ICR240" },
        { label: "  - รายละเอียดตามล็อต",                                      href: "/inventory/reports?r=icr241", badge: "ICR241" },
        { label: "รายงานสินค้าคงเหลือปลายงวดต่อปี",                             href: "/inventory/reports?r=icr250", badge: "ICR250" },
        { label: "รายงานยอดรับและเบิกวัตถุดิบประจำเดือน",                       href: "/inventory/reports?r=icr260", badge: "ICR260" },
        { label: "── สอบถามข้อมูล ──",                                         href: "/inventory/inquiry",      badge: "" },
        { label: "สอบถามข้อมูลระบบสินค้าคงคลัง",                               href: "/inventory/inquiry",      badge: "ICQ110" },
      ],
    },

    // ─── 7. ระบบขายรถยนต์ ─── Menu.24-27 ─────────────────────────────
    {
      id: "carsal",
      number: "7",
      menuCode: "CARMNU",
      label: "ระบบขายรถยนต์",
      href: "/car-sales/crm110",
      icon: <Car className="h-4 w-4 text-red-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                              href: "/car-sales/crm110",              badge: "" },
        { label: "บันทึก/แก้ไข ใบขอซื้อรถยนต์",                                    href: "/car-sales/crm110",              badge: "CRM110" },
        { label: "บันทึก/แก้ไข การรับเงินมัดจำค่ารถยนต์",                          href: "/car-sales/crm110",              badge: "CRM120" },
        { label: "บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์",                       href: "/car-sales/gift",         badge: "CRM130" },
        { label: "รายงาน รายละเอียดประวัติลูกค้า",                                  href: "/car-sales/customer",     badge: "CRR010" },
        { label: "รายงาน รายละเอียดประวัติผู้ค้ำประกัน",                            href: "/car-sales/guarantor",    badge: "CRR011" },
        { label: "รายงาน สถานะลูกค้า แยกตามประเภท",                               href: "/car-sales/customer",     badge: "CRR012" },
        { label: "── บันทึกข้อมูล ──",                                              href: "/car-sales",              badge: "" },
        { label: "บันทึก/แก้ไข ใบขอซื้อรถยนต์",                                    href: "/car-sales",              badge: "CRM210" },
        { label: "บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง",               href: "/car-sales/install",      badge: "CRM220" },
        { label: "บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง",                      href: "/car-sales/accessories",  badge: "CRM230" },
        { label: "บันทึก/แก้ไข เงินรับแทนล่วงหน้า",                               href: "/car-sales/advance",      badge: "CRM240" },
        { label: "บันทึก การอนุมัติขายรถยนต์",                                      href: "/car-sales/approve",      badge: "CRM250" },
        { label: "บันทึก/แก้ไข รับเงินอื่นๆ",                                      href: "/car-sales/other-income", badge: "CRM260" },
        { label: "บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์",                  href: "/car-sales/coupon",       badge: "CRM270" },
        { label: "บันทึก การปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข",             href: "/car-sales/override",     badge: "CRM280" },
        { label: "── รายงาน ──",                                                    href: "/car-sales/reports",      badge: "" },
        { label: "รายงานใบขอซื้อรถยนต์ประจำวัน",                                   href: "/car-sales/reports",      badge: "CRR110" },
        { label: "รายงานการรับ/ยกเลิก เงินมัดจำประจำวัน",                          href: "/car-sales/reports",      badge: "CRR120" },
        { label: "รายงานการอนุมัติขายรถยนต์ประจำวัน",                              href: "/car-sales/reports",      badge: "CRR130" },
        { label: "รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน",              href: "/car-sales/reports",      badge: "CRR140" },
        { label: "รายงานใบขอซื้อรถยนต์คงค้าง",                                     href: "/car-sales/reports",      badge: "CRR150" },
        { label: "รายงานการเคลื่อนไหวใบขอซื้อรถยนต์",                              href: "/car-sales/reports",      badge: "CRR160" },
        { label: "รายงานค่าคอมมิสชั่น ตามพนักงานขาย",                              href: "/car-sales/reports",      badge: "CRR170" },
        { label: "รายงานสถานะใบรับเงินล่วงหน้า ก่อนอนุมัติขาย",                   href: "/car-sales/reports",      badge: "CRR180" },
        { label: "รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย",                   href: "/car-sales/reports",      badge: "CRR190" },
        { label: "รายงานตรวจสอบบันทึกการขายรถยนต์",                               href: "/car-sales/reports",      badge: "CRR200" },
        { label: "รายงานสถานะแคมเปญคงค้าง",                                        href: "/car-sales/reports",      badge: "CRR210" },
        { label: "รายงานของแถมจากศูนย์บริการ",                                     href: "/car-sales/reports",      badge: "CRR220" },
      ],
    },

    // ─── 8. ระบบขายสินค้าทั่วไป ─── Menu.28-32 ───────────────────────
    {
      id: "gensale",
      number: "8",
      menuCode: "SLMNU",
      label: "ระบบขายสินค้าทั่วไป (CUSSRC)",
      href: "/billing/arm110",
      icon: <ShoppingBag className="h-4 w-4 text-orange-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                            href: "/billing/arm110",              badge: "" },
        { label: "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า",                            href: "/billing/arm110",              badge: "ARM110" },
        { label: "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า",         href: "/billing/arm110",      badge: "ARM120" },
        { label: "เปิดใบส่งสินค้า/ใบกำกับภาษี อ้างถึงใบคำสั่งซื้อจากลูกค้า",    href: "/billing/arm110",  badge: "ARM130" },
        { label: "เปิดใบส่งสินค้า/ใบกำกับภาษี ไม่อ้างถึงใบคำสั่งซื้อจากลูกค้า", href: "/billing/arm110",      badge: "ARM140" },
        { label: "เปิดใบรับคืน/ส่งคืนสินค้า อ้างถึงเลขที่ใบกำกับภาษี",          href: "/billing/arm110",       badge: "ARM150" },
        { label: "── การวางบิล ──",                                                href: "/billing/arm110",      badge: "" },
        { label: "พิมพ์และตรวจสอบใบวางบิลลูกค้า",                               href: "/billing/arm110",      badge: "BLR210" },
        { label: "รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย",               href: "/sales/process",      badge: "SLP110" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                                 href: "/sales/daily",        badge: "" },
        { label: "รายงาน ตรวจสอบใบคำสั่งซื้อจากลูกค้าประจำวัน",                href: "/sales/daily?r=slr110", badge: "SLR110" },
        { label: "รายงาน ตรวจสอบการอนุมัติใบคำสั่งซื้อจากลูกค้า",              href: "/sales/daily?r=slr120", badge: "SLR120" },
        { label: "รายงาน ตรวจสอบใบส่งสินค้าประจำวัน ภายใต้ลูกหนี้",             href: "/sales/daily",        badge: "" },
        { label: "  - เรียงตามวันที่ใบส่งสินค้า",                              href: "/sales/daily?r=slr130", badge: "SLR130" },
        { label: "  - เรียงตามวันที่ถึงกำหนดส่ง",                              href: "/sales/daily?r=slr131", badge: "SLR131" },
        { label: "  - เรียงตามรหัสลูกค้า",                                      href: "/sales/daily?r=slr132", badge: "SLR132" },
        { label: "── รายงาน ──",                                                 href: "/sales/reports",      badge: "" },
        { label: "รายงานใบคำสั่งซื้อจากลูกค้าคงค้าง",                            href: "/sales/reports",      badge: "" },
        { label: "  - เรียงตามเลขที่ใบคำสั่งซื้อ",                              href: "/sales/reports?r=slr210", badge: "SLR210" },
        { label: "  - เรียงตามรหัสลูกค้า",                                      href: "/sales/reports?r=slr211", badge: "SLR211" },
        { label: "  - เรียงตามรหัสงาน",                                         href: "/sales/reports?r=slr212", badge: "SLR212" },
        { label: "รายงานการส่งของตามใบคำสั่งซื้อจากลูกค้า",                      href: "/sales/reports",      badge: "" },
        { label: "  - เรียงตามเลขที่ใบคำสั่งซื้อ",                              href: "/sales/reports?r=slr220", badge: "SLR220" },
        { label: "  - เรียงตามรหัสลูกค้า",                                      href: "/sales/reports?r=slr221", badge: "SLR221" },
        { label: "  - เรียงตามรหัสงาน",                                         href: "/sales/reports?r=slr222", badge: "SLR222" },
        { label: "รายงานแสดงผลกำไรขาดทุนตามรหัสงาน",                           href: "/sales/reports?r=slr230", badge: "SLR230" },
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
        { label: "── บันทึกข้อมูล ──",                                        href: "/payment",          badge: "" },
        { label: "ออกใบวางบิล อ้างถึงใบกำกับภาษี",                           href: "/payment",          badge: "PAM110" },
        { label: "ออกใบเสร็จรับเงิน อ้างถึงใบกำกับภาษี",                     href: "/payment",          badge: "PAM120" },
        { label: "นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด",                         href: "/payment/check",    badge: "PAM130" },
        { label: "เคลียริ่งใบนำฝากเช็คที่เป็นต่างจังหวัด",                   href: "/payment/clear",    badge: "PAM140" },
        { label: "ทำการเปลี่ยนหรือแลกเช็ค",                                  href: "/payment/swap",     badge: "PAM150" },
        { label: "── รายงานตรวจสอบประจำวัน ──",                              href: "/payment/daily",   badge: "" },
        { label: "รายงานตรวจสอบใบวางบิลประจำวัน",                            href: "/payment/daily",   badge: "PAR110" },
        { label: "รายงานตรวจสอบใบรับเงินประจำวัน",                           href: "/payment/daily",   badge: "PAR120" },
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
        { label: "── บันทึกข้อมูล ──",                                          href: "/registration",          badge: "" },
        { label: "ปรับปรุงรหัสเริ่มต้นของระบบ",                               href: "/registration",          badge: "REM110" },
        { label: "รายงาน รหัสเริ่มต้นของระบบ",                                href: "/registration",          badge: "REM111" },
        { label: "บันทึก/แก้ไข เงินรับแทนทะเบียน",                            href: "/registration",          badge: "REM120" },
        { label: "บันทึก/แก้ไข เคลียร์เงินทะเบียน",                           href: "/registration",          badge: "REM130" },
        { label: "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค",            href: "/registration",          badge: "REM140" },
        { label: "── รายงาน ──",                                               href: "/registration/reports",  badge: "" },
        { label: "รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย",               href: "/registration/reports",  badge: "RER110" },
        { label: "รายงาน สถานะค่าจดทะเบียน",                                  href: "/registration/reports",  badge: "RER120" },
        { label: "รายงาน เคลื่อนไหวจดทะเบียน",                                href: "/registration/reports",  badge: "RER130" },
        { label: "รายงาน การจดทะเบียน ประจำเดือน",                            href: "/registration/reports",  badge: "RER140" },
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
        { label: "── บันทึกข้อมูล ──",                                          href: "/red-plate",          badge: "" },
        { label: "กำหนดค่าเริ่มต้น",                                           href: "/red-plate",          badge: "RPM100" },
        { label: "บันทึก/แก้ไข รับเงินมัดจำป้ายแดง",                          href: "/red-plate",          badge: "RPM110" },
        { label: "บันทึก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง",           href: "/red-plate",          badge: "RPM120" },
        { label: "บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง",           href: "/red-plate",          badge: "RPM130" },
        { label: "บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค",            href: "/red-plate",          badge: "RPM140" },
        { label: "── รายงาน ──",                                               href: "/red-plate/reports",  badge: "" },
        { label: "รายงาน ทะเบียนป้ายแดงคงเหลือ",                              href: "/red-plate/reports",  badge: "RPR110" },
        { label: "รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง",                    href: "/red-plate/reports",  badge: "RPR120" },
        { label: "รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย",         href: "/red-plate/reports",  badge: "RPR130" },
        { label: "รายงาน สถานะใบรับเงินมัดจำป้ายแดง",                        href: "/red-plate/reports",  badge: "RPR140" },
        { label: "รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง",                        href: "/red-plate/reports",  badge: "RPR150" },
      ],
    },

    // ─── 12. ระบบลูกหนี้การค้า ────────────────────────────────────
    {
      id: "accrec",
      number: "12",
      menuCode: "ARMNU",
      label: "ระบบลูกหนี้การค้า",
      href: "/ar/arq110",
      icon: <UserCheck className="h-4 w-4 text-purple-400" />,
      children: [
        { label: "── สอบถามข้อมูล ──",                                             href: "/ar/arq110",  badge: "" },
        { label: "สอบถามข้อมูลระบบลูกหนี้",                                        href: "/ar/arq110",  badge: "ARQ110" },
        { label: "── รายงาน ──",                                                     href: "/ar/reports",   badge: "" },
        { label: "รายงานลูกหนี้คงค้าง (เรียงตามวันที่ใบกำกับภาษี)",                href: "/ar/reports?r=arr110",   badge: "ARR110" },
        { label: "รายงานลูกหนี้คงค้าง (เรียงตามวันครบกำหนด)",                     href: "/ar/reports?r=arr111",   badge: "ARR111" },
        { label: "รายงานลูกหนี้คงค้าง (เรียงตามรหัสลูกหนี้)",                     href: "/ar/reports?r=arr112",   badge: "ARR112" },
        { label: "รายงานทะเบียนเช็ค (เรียงตามเลขที่เช็ค)",                        href: "/ar/reports?r=arr120",   badge: "ARR120" },
        { label: "รายงานทะเบียนเช็ค (เรียงตามวันที่รับ)",                          href: "/ar/reports?r=arr121",   badge: "ARR121" },
        { label: "รายงานทะเบียนเช็ค (เรียงตามวันครบกำหนด)",                       href: "/ar/reports?r=arr122",   badge: "ARR122" },
        { label: "รายงานความเคลื่อนไหวลูกหนี้",                                    href: "/ar/reports?r=arr130",   badge: "ARR130" },
        { label: "รายงานสรุปความเคลื่อนไหวลูกหนี้",                               href: "/ar/reports?r=arr140",   badge: "ARR140" },
        { label: "รายงานวิเคราะห์อายุลูกหนี้",                                     href: "/ar/reports?r=arr150",   badge: "ARR150" },
        { label: "รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้",                      href: "/ar/reports?r=arr160",   badge: "ARR160" },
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
        { label: "── รายงาน ──",                                                      href: "/sales-analysis/reports", badge: "" },
        { label: "รายงานการขายสินค้ารายวัน (เรียงตามรหัสสินค้า)",                   href: "/sales-analysis/reports", badge: "SAR110" },
        { label: "รายงานการขายสินค้ารายวัน (เรียงตามวันส่งสินค้า)",                href: "/sales-analysis/reports", badge: "SAR111" },
        { label: "รายงานการขายสินค้ารายวัน (เรียงตามรหัสงาน)",                     href: "/sales-analysis/reports", badge: "SAR112" },
        { label: "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า",                   href: "/sales-analysis/reports", badge: "SAR120" },
        { label: "รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า",                   href: "/sales-analysis/reports", badge: "SAR125" },
        { label: "รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า",                   href: "/sales-analysis/reports", badge: "SAR130" },
        { label: "รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่",                      href: "/sales-analysis/reports", badge: "SAR140" },
        { label: "รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย",               href: "/sales-analysis/reports", badge: "SAR150" },
        { label: "รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย (รหัสสินค้า)",  href: "/sales-analysis/reports", badge: "SAR160" },
        { label: "รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย (ลูกค้าและสินค้า)", href: "/sales-analysis/reports", badge: "SAR161" },
        { label: "รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า",                  href: "/sales-analysis/reports", badge: "SAR170" },
        { label: "รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า",                 href: "/sales-analysis/reports", badge: "SAR180" },
        { label: "รายงานวิเคราะห์อันดับยอดขายสินค้า (เรียงตามรหัสลูกค้า)",       href: "/sales-analysis/reports", badge: "SAR190" },
        { label: "รายงานวิเคราะห์อันดับยอดขายสินค้า (เรียงตามรหัสสินค้า)",       href: "/sales-analysis/reports", badge: "SAR191" },
        { label: "รายงานวิเคราะห์อันดับยอดขายสินค้า (เรียงตามรหัสงาน)",          href: "/sales-analysis/reports", badge: "SAR192" },
      ],
    },

    // ─── 14. ระบบบัญชีแยกประเภททั่วไป (GLSRC) ──────────────────────
    {
      id: "glmain",
      number: "14",
      menuCode: "GLMNU",
      label: "ระบบบัญชีแยกประเภท (GLSRC)",
      href: "/gl/glm110",
      icon: <BookOpen className="h-4 w-4 text-blue-400" />,
      children: [
        { label: "── ผังบัญชี & รายวัน ──",                                    href: "/gl/glm110",       badge: "" },
        { label: "บันทึกและตรวจสอบผังบัญชี",                                   href: "/gl/glm110",       badge: "GLM110" },
        { label: "บันทึกสมุดรายวันทั่วไป (JV/RV/PV)",                          href: "/gl/glm110",       badge: "GLM130" },
        { label: "สอบถามยอดบัญชีแยกประเภท",                                    href: "/gl/glm110",       badge: "GLQ110" },
        { label: "── รายงาน & งบทดลอง ──",                                      href: "/gl/glm110",     badge: "" },
        { label: "รายงานงบทดลองตามงวดบัญชี (Trial Balance)",                   href: "/gl/glm110",     badge: "GLR110" },
        { label: "ขั้นตอนของการห้ามแก้ไขข้อมูล",                                  href: "/accounting",             badge: "GLP310" },
        { label: "── รายงาน ──",                                                   href: "/accounting/reports",     badge: "" },
        { label: "รายงานบัญชีแยกประเภทประจำเดือน (รหัสบัญชีและแผนก)",            href: "/accounting/reports",     badge: "GLR110" },
        { label: "รายงานบัญชีแยกประเภทประจำเดือน (รหัสบัญชี)",                   href: "/accounting/reports",     badge: "GLR111" },
        { label: "รายงานบัญชีแยกประเภทประจำเดือน (รหัสเจ้าหนี้/ลูกหนี้)",        href: "/accounting/reports",     badge: "GLR120" },
        { label: "รายงานบัญชีแยกประเภทประจำเดือน (แยกตามสมุดรายวัน)",            href: "/accounting/reports",     badge: "GLR130" },
        { label: "รายงานงบทดลองแยกตามแผนกและรหัสบัญชี",                          href: "/accounting/reports",     badge: "GLR140" },
        { label: "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี (รายละเอียด)",           href: "/accounting/reports",     badge: "GLR150" },
        { label: "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี (สรุป)",                 href: "/accounting/reports",     badge: "GLR151" },
        { label: "รายงานงบทดลองแยกตามบริษัท (การจัดกลุ่มแผนก)",                 href: "/accounting/reports",     badge: "GLR160" },
        { label: "── สอบถามข้อมูล ──",                                            href: "/accounting/inquiry",     badge: "" },
        { label: "สอบถามข้อมูลระบบบัญชี",                                         href: "/accounting/inquiry",     badge: "GLQ110" },
        { label: "── การปิดสิ้นเดือน ──",                                         href: "/accounting/month-end",   badge: "" },
        { label: "โอนข้อมูลระบบบัญชีแยกประเภทไปงบทดลอง",                        href: "/accounting/month-end",   badge: "GLP110" },
        { label: "โอนข้อมูลสินค้าคงเหลือปลายงวดไปงบทดลอง",                      href: "/accounting/month-end",   badge: "GLP120" },
        { label: "── การปิดสิ้นปี ──",                                            href: "/accounting/year-end",    badge: "" },
        { label: "ปิดสิ้นปีระบบบัญชี",                                            href: "/accounting/year-end",    badge: "GLP210" },
        { label: "รายงานบัญชีแยกประเภททั้งปี (รหัสบัญชีและแผนก)",               href: "/accounting/year-end",    badge: "GLR510" },
        { label: "รายงานบัญชีแยกประเภททั้งปี (รหัสบัญชี)",                       href: "/accounting/year-end",    badge: "GLR511" },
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
        { label: "── กำหนดรูปแบบรายงาน ──",                                        href: "/finance/setup",      badge: "" },
        { label: "บันทึกข้อความหน้ารูปแบบรายงาน",                                  href: "/finance/setup",      badge: "FNM110" },
        { label: "บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน",                      href: "/finance/setup",      badge: "FNM120" },
        { label: "บันทึกบรรทัดสรุปรายงาน (ยอดรวม)",                               href: "/finance/setup",      badge: "FNM130" },
        { label: "คัดลอกสูตรจากหน้างบแรกไปเป็นวิเคราะห์รูปแบบต่อไป",             href: "/finance/setup",      badge: "FNM140" },
        { label: "บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย",                      href: "/finance/setup",      badge: "FNM150" },
        { label: "รายงานข้อความหน้ารูปแบบรายงาน",                                  href: "/finance/setup",      badge: "FNR010" },
        { label: "รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน",                      href: "/finance/setup",      badge: "FNR020" },
        { label: "รายงานบรรทัดสรุปรายงาน (ยอดรวม)",                               href: "/finance/setup",      badge: "FNR030" },
        { label: "── คำนวณ ──",                                                    href: "/finance/calculate",  badge: "" },
        { label: "กำหนดรูปแบบรายงานที่ต้องการคำนวณ",                              href: "/finance/calculate",  badge: "FNP110" },
        { label: "รายงานรูปแบบรายงานที่ต้องการคำนวณ",                              href: "/finance/calculate",  badge: "FNR110" },
        { label: "เตรียมสร้างรูปแบบรายงานก่อนคำนวณ",                              href: "/finance/calculate",  badge: "FNP120" },
        { label: "คัดลอกงบทดลองจริงไปยังกระดาษทำการ",                            href: "/finance/calculate",  badge: "FNP130" },
        { label: "ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ",                             href: "/finance/calculate",  badge: "FNP140" },
        { label: "รายงานงบทดลองภายหลังปรับปรุง (รายละเอียด)",                    href: "/finance/calculate",  badge: "FNR120" },
        { label: "รายงานงบทดลองภายหลังปรับปรุง (สรุป)",                          href: "/finance/calculate",  badge: "FNR121" },
        { label: "คำนวณงบทดลองหลังปรับปรุง สู่รูปแบบรายงานที่กำหนด",            href: "/finance/calculate",  badge: "FNP150" },
        { label: "── รูปแบบรายงาน ──",                                            href: "/finance/reports",    badge: "" },
        { label: "ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว",                          href: "/finance/reports",    badge: "FNR210" },
        { label: "เดือนปัจจุบัน,งบประมาณ,ผลต่าง,% / สะสมทั้งปี",                href: "/finance/reports",    badge: "FNR220" },
        { label: "เดือนปัจจุบัน,% / สะสมทั้งปี,%",                               href: "/finance/reports",    badge: "FNR230" },
        { label: "เดือนปัจจุบัน1,2,ผลต่าง,% / สะสมทั้งปี1,2,ผลต่าง,%",          href: "/finance/reports",    badge: "FNR240" },
        { label: "เดือนปัจจุบัน-งบประมาณ,% / สะสมทั้งปี-ปัจจุบัน,%",            href: "/finance/reports",    badge: "FNR250" },
        { label: "%จำนวนเงิน1-5",                                                href: "/finance/reports",    badge: "FNR260" },
        { label: "สะสม,% / สะสม-ต้นงวด,% / สะสมปีที่แล้ว,%",                    href: "/finance/reports",    badge: "FNR270" },
        { label: "สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่าง%",                          href: "/finance/reports",    badge: "FNR280" },
        { label: "เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่าง%",                  href: "/finance/reports",    badge: "FNR290" },
        { label: "── ปิดสิ้นเดือน ──",                                            href: "/finance/month-end",  badge: "" },
        { label: "คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำเดือนแต่ละชุด",             href: "/finance/month-end",  badge: "FNP210" },
        { label: "คัดลอกสูตรการคำนวณของรายงานเข้าสู่ Diskette",                  href: "/finance/month-end",  badge: "FNP220" },
        { label: "── ปิดสิ้นปี ──",                                               href: "/finance/year-end",   badge: "" },
        { label: "คัดลอกรูปแบบรายงานเข้าสู่แฟ้มประจำปี",                        href: "/finance/year-end",   badge: "FNP310" },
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
        { label: "── บันทึกข้อมูล ──",                                          href: "/assets",          badge: "" },
        { label: "บันทึก ยอดค่าเสื่อมสะสมคงค้างของระบบทรัพย์สิน",              href: "/assets",          badge: "ASM110" },
        { label: "บันทึก/แก้ไข การตัดทรัพย์สินเสียหาย",                       href: "/assets",          badge: "ASM120" },
        { label: "บันทึก/แก้ไข การขายทรัพย์สิน",                              href: "/assets",          badge: "ASM130" },
        { label: "บันทึก/แก้ไข การบริจาคทรัพย์สิน",                           href: "/assets",          badge: "ASM140" },
        { label: "บันทึก/แก้ไข การโอนทรัพย์สินระหว่างสาขา",                  href: "/assets",          badge: "ASM150" },
        { label: "── รายงาน ──",                                               href: "/assets/reports",  badge: "" },
        { label: "รายงาน ทะเบียนทรัพย์สิน",                                   href: "/assets/reports",  badge: "ASR110" },
        { label: "รายงาน สรุปค่าเสื่อมสะสม",                                  href: "/assets/reports",  badge: "ASR120" },
        { label: "รายงาน รายละเอียดค่าเสื่อมสะสม",                            href: "/assets/reports",  badge: "ASR130" },
        { label: "รายงาน ประเภทเคลื่อนไหวทรัพย์สิน",                          href: "/assets/reports",  badge: "ASR140" },
        { label: "รายงาน ผลกำไร/ขาดทุน การขายทรัพย์สิน",                     href: "/assets/reports",  badge: "ASR150" },
        { label: "ประมวลผล ระบบทรัพย์สิน เข้าระบบบัญชี - สิ้นเดือน",        href: "/assets/reports",  badge: "ASP110" },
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
        { label: "── ระบบจัดซื้อ ──",                                              href: "/tax/purchasing",  badge: "" },
        { label: "บันทึกการเปลี่ยนใบแจ้งหนี้เป็นใบกำกับภาษี",                    href: "/tax/purchasing",  badge: "TXP110" },
        { label: "บันทึกแก้ไขรายละเอียดของใบกำกับภาษี (Default)",               href: "/tax/purchasing",  badge: "TXP120" },
        { label: "เลือกใบกำกับภาษีที่ต้องการทำการยื่น",                          href: "/tax/purchasing",  badge: "TXP130" },
        { label: "รายงานแบบฟอร์มยื่นภาษีซื้อ",                                   href: "/tax/purchasing",  badge: "TXR110" },
        { label: "รายงานภาษีซื้อ",                                                href: "/tax/purchasing",  badge: "TXR120" },
        { label: "รายงานภาษีซื้อที่ยังไม่ถึงกำหนด",                             href: "/tax/purchasing",  badge: "TXR130" },
        { label: "รายงานภาษีเงินได้หัก ณ.ที่จ่าย (ภ.ง.ด.3/ภ.ง.ด.53)",          href: "/tax/purchasing",  badge: "TXR140" },
        { label: "── ระบบขาย ──",                                                  href: "/tax/sales",       badge: "" },
        { label: "บันทึกแก้ไขรายละเอียดของใบกำกับภาษี (Default)",               href: "/tax/sales",       badge: "TXS110" },
        { label: "เลือกใบกำกับภาษีที่ต้องการทำการยื่น",                          href: "/tax/sales",       badge: "TXS120" },
        { label: "รายงานภาษีขาย",                                                 href: "/tax/sales",       badge: "TXR210" },
        { label: "แก้ไขหนังสือรับรองการหักภาษี ณ.ที่จ่าย",                       href: "/tax/sales",       badge: "TXS130" },
        { label: "รายงานหนังสือรับรองการหักภาษี ณ.ที่จ่าย",                      href: "/tax/sales",       badge: "TXR220" },
        { label: "── รายงานตรวจสอบ ──",                                           href: "/tax/reports",     badge: "" },
        { label: "รายงาน ตรวจสอบภาษีมูลค่าเพิ่ม",                               href: "/tax/reports",     badge: "TXR310" },
        { label: "รายงานภาษีซื้อ",                                                href: "/tax/reports",     badge: "TXR320" },
        { label: "รายงานภาษีขาย",                                                 href: "/tax/reports",     badge: "TXR330" },
      ],
    },

    // ─── 18. กำหนดสิทธิผู้ใช้โปรแกรม ─────────────────────────────
    {
      id: "usrset",
      number: "18",
      menuCode: "AUTMNU",
      label: "กำหนดสิทธิผู้ใช้โปรแกรม (AUTSRC)",
      href: "/aut",
      icon: <UserCog className="h-4 w-4 text-purple-400" />,
      children: [
        { label: "── บันทึกข้อมูล ──",                                          href: "/aut",  badge: "" },
        { label: "บันทึกแฟ้มข้อมูลชุดรหัสโปรแกรมภายใต้ระบบงาน",               href: "/aut",  badge: "AUTM01" },
        { label: "บันทึกข้อมูลรหัสผู้ใช้งาน",                                  href: "/aut",  badge: "AUT010" },
        { label: "บันทึกสิทธิการใช้ระบบงาน ภายใต้รหัสผู้ใช้",                href: "/aut",  badge: "AUT020" },
        { label: "ลบข้อมูลรหัสผู้ใช้งาน",                                     href: "/aut",  badge: "AUT030" },
        { label: "บันทึกเปลี่ยนแปลง Password ของรหัสผู้ใช้งาน",               href: "/aut",  badge: "AUT040" },
        { label: "บันทึกสิทธิวงเงินการอนุมัติจ่าย ในระบบจ่ายเงิน",            href: "/aut",  badge: "AUT050" },
        { label: "คัดลอกสิทธิการใช้ระบบงานของรหัสผู้ใช้ ให้แก่รหัสผู้ใช้คนอื่น", href: "/aut",  badge: "AUT060" },
      ],
    },

    // ─── 19. ระบบงานประจำวันและการปิดสิ้นวัน (DAYSRC) ──────────────
    {
      id: "dayops",
      number: "19",
      menuCode: "DAYMNU",
      label: "งานประจำวัน & ปิดสิ้นวัน (DAYSRC)",
      href: "/daily",
      icon: <CalendarCheck className="h-4 w-4 text-amber-400" />,
      children: [
        { label: "── สรุปการดำเนินงาน ──",                                        href: "/daily",  badge: "" },
        { label: "สรุปภาพรวมการดำเนินงานประจำวัน",                              href: "/daily",  badge: "DAY010" },
        { label: "ตรวจสอบยอดขายและบิลประจำวัน",                                href: "/daily",  badge: "BIL120" },
        { label: "ตรวจสอบรายการจ่ายชำระเจ้าหนี้ประจำวัน",                     href: "/daily",  badge: "APR120" },
        { label: "ตรวจสอบความเคลื่อนไหวสินค้าประจำวัน",                        href: "/daily",  badge: "ICR110" },
        { label: "── การปิดสิ้นวัน ──",                                            href: "/daily",  badge: "" },
        { label: "ประมวลผลการปิดสิ้นวัน (End Of Day Batch)",                    href: "/daily",  badge: "EOD100" },
      ],
    },

    // ─── 20. ระบบงานศูนย์บริการและผู้รับเหมาช่วง (IDEASRC) ─────────
    {
      id: "ideasrc",
      number: "20",
      menuCode: "IDEMNU",
      label: "งานศูนย์บริการ & ผู้รับเหมา (IDEASRC)",
      href: "/idea",
      icon: <Wrench className="h-4 w-4 text-pink-400" />,
      children: [
        { label: "── ข้อมูลผู้รับเหมาช่วง ──",                                    href: "/idea",  badge: "" },
        { label: "บันทึกและเชื่อมโยงผู้รับเหมาช่วง",                           href: "/idea",  badge: "IDM110" },
        { label: "กระจายงานบริการและเบิกจ่ายอะไหล่",                          href: "/idea",  badge: "IDP110" },
        { label: "รายงานสรุปงานศูนย์บริการและผู้รับเหมา",                      href: "/idea",  badge: "IDR110" },
      ],
    },

    // ─── 21. ระบบควบคุมเงินคืนและส่วนลดการค้า (KBSRC) ─────────────
    {
      id: "kbsrc",
      number: "21",
      menuCode: "KBMNU",
      label: "เงินคืน & คอมมิชชั่น (KBSRC)",
      href: "/kickback/kbm110",
      icon: <Banknote className="h-4 w-4 text-emerald-400" />,
      children: [
        { label: "── รายการเงินคืน & คอมมิชชั่น ──",                             href: "/kickback/kbm110",  badge: "" },
        { label: "รายการเงินคืนและคอมมิชชั่น",                                 href: "/kickback/kbm110",  badge: "KBM110" },
        { label: "อนุมัติการจ่ายเงินคืนและคอมมิชชั่น",                           href: "/kickback/kbm110",  badge: "KBM210" },
        { label: "รายงานสรุปยอดเงินคืนตามผู้รับเงิน",                           href: "/kickback/kbm110",  badge: "KBR110" },
      ],
    },

    // ─── 22. ระบบงานประจำเดือนและปิดงวดบัญชี (MONSRC) ─────────────
    {
      id: "monsrc",
      number: "22",
      menuCode: "MONMNU",
      label: "งานประจำเดือน & ปิดงวด (MONSRC)",
      href: "/monthly/icm200",
      icon: <CalendarCheck className="h-4 w-4 text-indigo-400" />,
      children: [
        { label: "── การปิดงวดบัญชีประจำเดือน ──",                               href: "/monthly/icm200",  badge: "" },
        { label: "ตรวจนับสต็อกประจำงวด",                                       href: "/monthly/icm200",  badge: "ICM200" },
        { label: "ประมวลผลปิดงวดบัญชีประจำเดือน (EOM)",                          href: "/monthly/icm200",  badge: "ICP120" },
        { label: "กระทบยอดสต็อกกับบัญชีแยกประเภท",                             href: "/monthly/icm200",  badge: "ICR310" },
      ],
    },

    // ─── 23. ระบบเงินเดือนและค่าตอบแทน (PAYSRC) ───────────────────
    {
      id: "paysrc",
      number: "23",
      menuCode: "PAYMNU",
      label: "เงินเดือน & ค่าตอบแทน (PAYSRC)",
      href: "/payroll/prm110",
      icon: <Wallet className="h-4 w-4 text-blue-400" />,
      children: [
        { label: "── ทะเบียนเงินเดือน ──",                                        href: "/payroll/prm110",  badge: "" },
        { label: "ทะเบียนประวัติพนักงานและเงินเดือน",                            href: "/payroll/prm110",  badge: "PRM110" },
        { label: "ประมวลผลคำนวณเงินเดือนประจำงวด",                              href: "/payroll/prm110",  badge: "PRC201" },
        { label: "ตารางภาษีและค่าลดหย่อน",                                     href: "/payroll/prm110",  badge: "PAYTAB" },
      ],
    },

    // ─── 24. ระบบส่งเสริมการขายและรับชำระเงิน (PMTSRC) ─────────────
    {
      id: "pmtsrc",
      number: "24",
      menuCode: "PMTMNU",
      label: "โปรโมชั่น & รับชำระ (PMTSRC)",
      href: "/promotions/pmm110",
      icon: <Sparkles className="h-4 w-4 text-purple-400" />,
      children: [
        { label: "── โปรโมชั่น & รับชำระ ──",                                    href: "/promotions/pmm110",  badge: "" },
        { label: "แคมเปญส่งเสริมการขาย",                                      href: "/promotions/pmm110",  badge: "PMM110" },
        { label: "คำขอรับชำระเงินและตัดใบเสร็จ",                               href: "/promotions/pmm110",  badge: "PMM120" },
        { label: "รายงานสรุปการรับชำระเงินลูกค้า",                             href: "/promotions/pmm110",  badge: "PMR110" },
      ],
    },

    // ─── 25. ระบบจัดซื้อและตรวจรับสินค้า (PURSRC) ─────────────────
    {
      id: "pursrc",
      number: "25",
      menuCode: "PURMNU",
      label: "จัดซื้อ & ตรวจรับ (PURSRC)",
      href: "/purchasing/pur210",
      icon: <ShoppingBag className="h-4 w-4 text-emerald-400" />,
      children: [
        { label: "── ใบสั่งซื้อ & ตรวจรับ ──",                                    href: "/purchasing/pur210",  badge: "" },
        { label: "รายการใบสั่งซื้อสินค้าและอะไหล่",                             href: "/purchasing/pur210",  badge: "PUR210" },
        { label: "ตรวจรับสินค้าเข้าคลังตามใบสั่งซื้อ",                          href: "/purchasing/pur210",  badge: "APM130" },
        { label: "รายงานวิเคราะห์ยอดจัดซื้อสะสม",                              href: "/purchasing/pur210",  badge: "PUR230" },
      ],
    },

    // ─── 26. ระบบวิเคราะห์การรับสินค้าและอะไหล่ (RECSRC) ─────────
    {
      id: "recsrc",
      number: "26",
      menuCode: "RECMNU",
      label: "วิเคราะห์การรับสินค้า (RECSRC)",
      href: "/receipts/paq110",
      icon: <Boxes className="h-4 w-4 text-indigo-400" />,
      children: [
        { label: "── ตรวจรับ & วิเคราะห์ ──",                                  href: "/receipts/paq110",  badge: "" },
        { label: "ประวัติการตรวจรับสินค้าเข้าคลัง",                           href: "/receipts/paq110",  badge: "PAQ110" },
        { label: "รายงานประสิทธิภาพการส่งมอบของผู้จำหน่าย",                   href: "/receipts/paq110",  badge: "PAR120" },
        { label: "รายงานวิเคราะห์ส่วนต่างราคามาตรฐาน",                        href: "/receipts/paq110",  badge: "PAR130" },
      ],
    },

    // ─── 27. ระบบควบคุมและติดตามทะเบียนป้ายแดง (REDSRC) ───────────
    {
      id: "redsrc",
      number: "27",
      menuCode: "REDMNU",
      label: "ทะเบียนป้ายแดง (REDSRC)",
      href: "/red-plates/rpm110",
      icon: <Tag className="h-4 w-4 text-rose-400" />,
      children: [
        { label: "── ทะเบียนป้ายแดง ──",                                       href: "/red-plates/rpm110",  badge: "" },
        { label: "ทะเบียนคลังป้ายแดงและสถานะ",                                href: "/red-plates/rpm110",  badge: "RPM110" },
        { label: "บันทึกการเบิก/ยืมป้ายแดง",                                   href: "/red-plates/rpm110",  badge: "RPM210" },
        { label: "รายงานสรุปสถานะและเงินมัดจำป้ายแดง",                        href: "/red-plates/rpm110",  badge: "RPR310" },
      ],
    },

    // ─── 28. ระบบงานทะเบียนและภาษีรถยนต์ (REGSRC) ─────────────────
    {
      id: "regsrc",
      number: "28",
      menuCode: "REGMNU",
      label: "งานทะเบียน & พรบ. (REGSRC)",
      href: "/registration/rgm210",
      icon: <FileCheck2 className="h-4 w-4 text-teal-400" />,
      children: [
        { label: "── ทะเบียน & พรบ. ──",                                      href: "/registration/rgm210",  badge: "" },
        { label: "รายการจดทะเบียนและภาษีรถยนต์",                               href: "/registration/rgm210",  badge: "RGM210" },
        { label: "บันทึกงานจดทะเบียน/ต่อภาษีใหม่",                             href: "/registration/rgm210",  badge: "RGM220" },
        { label: "รายงานสรุปยอดภาษีและค่าธรรมเนียม",                           href: "/registration/rgm210",  badge: "RGR310" },
      ],
    },

    // ─── 29. ระบบวิเคราะห์การขายและสถิติ (SALSRC) ────────────────
    {
      id: "salsrc",
      number: "29",
      menuCode: "SALMNU",
      label: "วิเคราะห์การขาย (SALSRC)",
      href: "/sales-analysis/saq110",
      icon: <BarChart className="h-4 w-4 text-blue-400" />,
      children: [
        { label: "── สถิติ & วิเคราะห์ ──",                                    href: "/sales-analysis/saq110",  badge: "" },
        { label: "ประวัติและรายการสั่งขายทั้งหมด",                             href: "/sales-analysis/saq110",  badge: "SAQ110" },
        { label: "รายงานวิเคราะห์ยอดขายแยกตามสินค้า",                          href: "/sales-analysis/saq110",  badge: "SAR110" },
        { label: "รายงานจัดอันดับยอดซื้อตามลูกค้า",                            href: "/sales-analysis/saq110",  badge: "SAR210" },
        { label: "รายงานภาพรวมสถิติและกำไรขั้นต้น",                            href: "/sales-analysis/saq110",  badge: "SAR290" },
      ],
    },

    // ─── 30. ระบบศูนย์บริการและอะไหล่ (SERVSRC) ─────────────────
    {
      id: "servsrc",
      number: "30",
      menuCode: "SERVMNU",
      label: "ศูนย์บริการ & อะไหล่ (SERVSRC)",
      href: "/service/mrm110",
      icon: <Wrench className="h-4 w-4 text-amber-400" />,
      children: [
        { label: "── งานบริการ & ซ่อมบำรุง ──",                               href: "/service/mrm110",  badge: "" },
        { label: "รายการใบสั่งซ่อมและประวัติงานบริการ",                       href: "/service/mrm110",  badge: "MRM110" },
        { label: "เปิดใบสั่งซ่อมและรับรถเข้าศูนย์ใหม่",                        href: "/service/mrm110",  badge: "MRM120" },
        { label: "รายการเบิกจ่ายอะไหล่และค่าแรงช่าง",                          href: "/service/mrm110",  badge: "MRM130" },
        { label: "รายงานรายได้และประสิทธิภาพงานบริการ",                        href: "/service/mrm110",  badge: "MRR210" },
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
                            const isSubItem = child.label.trim().startsWith("-")
                            return (
                              <Link
                                key={child.label}
                                href={child.href || "#"}
                                className={cn(
                                  "flex items-center justify-between px-2 py-1 rounded text-[11px] transition-colors group",
                                  isSubItem ? "pl-5 text-slate-500 font-normal" : "",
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
