"use client"

import { useState, useEffect, useCallback, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Printer, FileSpreadsheet, ArrowLeft, Search, Loader2, FileText, RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

const fmtAmt = (n: any) => {
  if (n === null || n === undefined || isNaN(Number(n))) return "0.00"
  return Number(n).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
const fmtDate = (d: string | null) => d ? d.split("T")[0] : "—"

interface ReportConfig {
  value: string
  label: string
  endpoint: string
  headers: string[]
  sumFields: string[]
}

const SSR_REPORTS = new Set(["ssr110","ssr120","ssr121","ssr130","ssr140","ssr141","ssr142","ssr150","ssr151","ssr160","ssr161","ssr170","ssr180","ssr210","ssr220","ssr230","ssr240"])

// รายงานตาม Menu.YY ใน Menu-OB.xlsx (กำหนดค่าเริ่มต้นระบบ)
const REPORT_TYPES: ReportConfig[] = [
  // ─── กลุ่มที่ 1: รหัสพื้นฐาน ─────────────────────────────────────────────
  {
    value: "ssr110",
    label: "SSR110 — รายงานข้อมูลรหัสพื้นฐานของระบบ",
    endpoint: "/api/v1/reports/ssr110",
    headers: ["สถานะ", "Format", "รหัสหลัก", "รหัสย่อย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "อักษรย่อ"],
    sumFields: []
  },
  // ─── กลุ่มที่ 2: ลูกหนี้ ─────────────────────────────────────────────────
  {
    value: "ssr120",
    label: "SSR120 — รายงานรหัสและชื่อของลูกหนี้ (เรียงตามรหัสลูกหนี้)",
    endpoint: "/api/v1/reports/ssr120",
    headers: ["รหัสลูกค้า", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ผู้ทำเอกสาร", "สกุลเงิน", "วิธีจัดส่ง", "สถานะ"],
    sumFields: []
  },
  {
    value: "ssr121",
    label: "SSR121 — รายงานรหัสและชื่อของลูกหนี้ (เรียงตามรหัสลูกหนี้และแผนก)",
    endpoint: "/api/v1/reports/ssr121",
    headers: ["รหัสลูกค้า", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ผู้ทำเอกสาร", "สกุลเงิน", "วิธีจัดส่ง", "สถานะ"],
    sumFields: []
  },
  // ─── กลุ่มที่ 3: เจ้าหนี้ ─────────────────────────────────────────────────
  {
    value: "ssr140",
    label: "SSR140 — รายงานรหัสและชื่อของเจ้าหนี้ (เรียงตามรหัสเจ้าหนี้)",
    endpoint: "/api/v1/reports/ssr140",
    headers: ["รหัสผู้ขาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ไปรษณีย์", "ประเภทผู้ขาย", "สถานะ"],
    sumFields: []
  },
  {
    value: "ssr141",
    label: "SSR141 — รายงานรหัสและชื่อของเจ้าหนี้ (เรียงตามรหัสเจ้าหนี้และแผนก)",
    endpoint: "/api/v1/reports/ssr141",
    headers: ["รหัสผู้ขาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ไปรษณีย์", "ประเภทผู้ขาย", "สถานะ"],
    sumFields: []
  },
  {
    value: "ssr142",
    label: "SSR142 — รายงานรหัสและชื่อของเจ้าหนี้ (เรียงตามชื่อของเจ้าหนี้)",
    endpoint: "/api/v1/reports/ssr142",
    headers: ["รหัสผู้ขาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ไปรษณีย์", "ประเภทผู้ขาย", "สถานะ"],
    sumFields: []
  },
  // ─── กลุ่มที่ 4: สินค้า ──────────────────────────────────────────────────
  {
    value: "ssr130",
    label: "SSR130 — รายงานรหัสและชื่อของสินค้า/วัตถุดิบ",
    endpoint: "/api/v1/reports/ssr130",
    headers: ["สถานะ", "รหัสหลัก", "รหัสย่อย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "อักษรย่อ"],
    sumFields: []
  },
  // ─── กลุ่มที่ 5: เป้าหมายยอดขาย ─────────────────────────────────────────
  {
    value: "ssr160",
    label: "SSR160 — รายงานเป้าหมายของยอดขาย (เรียงตามรหัสสินค้า)",
    endpoint: "/api/v1/reports/ssr160",
    headers: ["สถานะ", "รหัสเป้าหมาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "มูลค่าเป้าหมาย 1", "มูลค่าเป้าหมาย 2", "อักษรย่อ"],
    sumFields: []
  },
  {
    value: "ssr161",
    label: "SSR161 — รายงานเป้าหมายของยอดขาย (เรียงตามรหัสลูกค้าและรหัสสินค้า)",
    endpoint: "/api/v1/reports/ssr161",
    headers: ["สถานะ", "บริษัท", "สาขา", "รหัสลูกค้า", "ชื่อลูกค้า", "รหัสสินค้า", "เป้าหมาย ม.ค.", "เป้าหมาย ก.พ.", "เป้าหมาย มี.ค.", "เป้าหมาย เม.ย.", "เป้าหมาย พ.ค.", "เป้าหมาย มิ.ย.", "เป้าหมาย ก.ค.", "เป้าหมาย ส.ค.", "เป้าหมาย ก.ย.", "เป้าหมาย ต.ค.", "เป้าหมาย พ.ย.", "เป้าหมาย ธ.ค."],
    sumFields: []
  },
  // ─── กลุ่มที่ 6: สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า ─────────────
  {
    value: "ssr150",
    label: "SSR150 — รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (สินค้าประเภททั่วไป)",
    endpoint: "/api/v1/reports/ssr150",
    headers: ["สถานะ", "บริษัท", "รหัสสินค้า", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "หน่วยนับ", "ทุนมาตรฐาน", "ทุนเฉลี่ย", "ราคาขาย", "คลังสินค้าหลัก"],
    sumFields: []
  },
  {
    value: "ssr151",
    label: "SSR151 — รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (สินค้าประเภททรัพย์สิน)",
    endpoint: "/api/v1/reports/ssr151",
    headers: ["สถานะ", "บริษัท", "รหัสสินค้า", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "หน่วยนับ", "ทุนมาตรฐาน", "ทุนเฉลี่ย", "ราคาขาย", "คลังสินค้าหลัก"],
    sumFields: []
  },
  // ─── กลุ่มที่ 7: สินค้าคงคลังต้นงวด ──────────────────────────────────────
  {
    value: "ssr170",
    label: "SSR170 — รายงานสินค้าคงเหลือต้นงวด",
    endpoint: "/api/v1/reports/ssr170",
    headers: [
      "สถานะ", "บริษัท", "สาขา", "รหัสสินค้า",
      "Qty ม.ค.", "Qty ก.พ.", "Qty มี.ค.", "Qty เม.ย.", "Qty พ.ค.", "Qty มิ.ย.",
      "Qty ก.ค.", "Qty ส.ค.", "Qty ก.ย.", "Qty ต.ค.", "Qty พ.ย.", "Qty ธ.ค.",
      "Amt ม.ค.", "Amt ก.พ.", "Amt มี.ค.", "Amt เม.ย.", "Amt พ.ค.", "Amt มิ.ย.",
      "Amt ก.ค.", "Amt ส.ค.", "Amt ก.ย.", "Amt ต.ค.", "Amt พ.ย.", "Amt ธ.ค."
    ],
    sumFields: []
  },
  // ─── กลุ่มที่ 8: ชนิดงาน / Frame No. ────────────────────────────────────
  {
    value: "ssr180",
    label: "SSR180 — รายงานรหัสและชื่อของชนิดงาน (Frame No.)",
    endpoint: "/api/v1/reports/ssr180",
    headers: ["สถานะ", "เลขเครื่อง/ตัวถัง", "รายละเอียดเครื่องยนต์ EN", "รายละเอียดเครื่องยนต์ TH", "ชื่อลูกค้า EN", "ชื่อลูกค้า TH", "รหัสลูกค้า", "บัญชี", "ลำดับ"],
    sumFields: []
  },
  // ─── กลุ่มที่ 9: ความเคลื่อนไหว AR/AP ───────────────────────────────────
  {
    value: "ssr220",
    label: "SSR220 — รายงานความเคลื่อนไหวระบบลูกหนี้ (AR Outstanding)",
    endpoint: "/api/v1/reports/ssr220",
    headers: ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสลูกค้า", "ประเภทเอกสาร", "เลขที่เอกสาร", "ลำดับ", "ยอดเงินต้น", "ยอดคงเหลือ", "วันที่เอกสาร", "ครบกำหนด", "แผนก", "วิธีชำระ"],
    sumFields: ["orig_amt", "balance"]
  },
  {
    value: "ssr210",
    label: "SSR210 — รายงานการรับชำระเงินของระบบลูกหนี้",
    endpoint: "/api/v1/reports/ssr210",
    headers: ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสลูกค้า", "เลขที่เอกสาร", "ลำดับ", "วันที่ชำระ", "ประเภทเอกสาร", "อ้างอิงเอกสารเดิม", "ยอดรับชำระ", "ยอดปรับปรุง/ส่วนลด", "วิธีการชำระเงิน", "ธนาคาร", "เลขที่เช็ค"],
    sumFields: ["pay_amt", "adj_amt"]
  },
  {
    value: "ssr240",
    label: "SSR240 — รายงานความเคลื่อนไหวระบบเจ้าหนี้ (AP Outstanding)",
    endpoint: "/api/v1/reports/ssr240",
    headers: ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสเจ้าหนี้", "เลขที่เอกสาร", "ประเภทเอกสาร", "ยอดเงินต้น", "ยอดคงเหลือ", "วันที่เอกสาร", "ครบกำหนด", "แผนก", "ประเภทผู้ขาย", "P.O. No.", "เลขตัวถัง"],
    sumFields: ["orig_amt", "balance"]
  },
  {
    value: "ssr230",
    label: "SSR230 — รายงานการจ่ายชำระเงินของระบบเจ้าหนี้",
    endpoint: "/api/v1/reports/ssr230",
    headers: ["สถานะ", "ปี", "บริษัท", "สาขา", "ประเภทเอกสาร", "เลขที่ใบสำคัญ", "ลำดับ", "วันที่จ่ายชำระ", "รหัสเจ้าหนี้", "ยอดเงินที่จ่าย", "หมายเหตุ", "ประเภทการชำระ"],
    sumFields: ["pay_amt"]
  }
]

export function ReportsPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { clearGuard } = useNavigationGuard()

  const handleExitF3 = useCallback(() => {
    clearGuard()
    router.push("/setup1")
  }, [clearGuard, router])

  const [mounted, setMounted] = useState<boolean>(false)
  const [reportType, setReportType] = useState<string>(() => {
    // init จาก query param ?r= (sidebar link)
    return "ssr110"
  })
  const [company, setCompany] = useState<string>("99")
  const [branch, setBranch] = useState<string>("00")
  const [claimed, setClaimed] = useState<string>("")
  const [balanceOnly, setBalanceOnly] = useState<boolean>(false)
  const [search, setSearch] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState<number>(0)
  const [error, setError] = useState<string>("")

  // อ่าน ?r= จาก sidebar link และตั้ง reportType
  useEffect(() => {
    const r = searchParams.get("r")
    if (r && REPORT_TYPES.find(rt => rt.value === r)) {
      setReportType(r)
    }
  }, [searchParams])
  const currentReport = REPORT_TYPES.find(r => r.value === reportType) || REPORT_TYPES[0]

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params = new URLSearchParams()
      params.set("page", "1")
      params.set("page_size", "100")
      if (company) params.set("company", company)
      if (branch) params.set("branch", branch)
      if (search) params.set("search", search)
      if (claimed && reportType === "input-tax-outstanding") params.set("claimed", claimed)
      if (balanceOnly && (reportType === "ssr220" || reportType === "ssr240")) {
        params.set("balance_only", "true")
      }

      const res = await fetch(`${API}${currentReport.endpoint}?${params}`)
      if (!res.ok) throw new Error("โหลดตัวอย่างรายงานล้มเหลว")
      
      const data = await res.json()
      setItems(data.data || data.items || [])
      setTotal(data.total || 0)
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [currentReport, company, branch, claimed, search, reportType, balanceOnly])

  useEffect(() => {
    setMounted(true)
    fetchPreview()
  }, [fetchPreview])

  // Keyboard Shortcuts (F3, F5, F12, Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        handleExitF3()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchPreview()
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        setSearch("")
        setCompany("99")
        setBranch("00")
        setClaimed("")
        setBalanceOnly(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchPreview])

  const handleExportExcel = () => {
    const params = new URLSearchParams()
    if (company) params.set("company", company)
    if (branch) params.set("branch", branch)
    if (search) params.set("search", search)
    if (claimed && reportType === "input-tax-outstanding") params.set("claimed", claimed)
    if (balanceOnly && (reportType === "ssr220" || reportType === "ssr240")) params.set("balance_only", "true")
    const url = `${API}${currentReport.endpoint}/export?${params.toString()}`
    window.open(url, "_blank")
  }

  const handlePrint = () => {
    window.print()
  }

  const renderRowCells = (item: any) => {
    switch (reportType) {
      case "ssr110":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.format || "—"}</TableCell>
            <TableCell className="font-mono font-semibold text-primary">{item.main_code}</TableCell>
            <TableCell className="font-mono">{item.sub_code}</TableCell>
            <TableCell>{item.name_en || "—"}</TableCell>
            <TableCell>{item.name_th || "—"}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.abbr || "—"}</TableCell>
          </>
        )
      case "ssr120":
      case "ssr121":
        return (
          <>
            <TableCell className="font-mono font-semibold">{item.cust_no}</TableCell>
            <TableCell>{item.name_en || "—"}</TableCell>
            <TableCell>{item.name_th || "—"}</TableCell>
            <TableCell className="max-w-[150px] truncate text-muted-foreground">{item.address1 || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.region || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.area || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.amphoe || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.detailer || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.currency || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.ship || "—"}</TableCell>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
          </>
        )
      case "ssr130":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono font-semibold text-primary">{item.main_code}</TableCell>
            <TableCell className="font-mono">{item.sub_code}</TableCell>
            <TableCell>{item.name_en || "—"}</TableCell>
            <TableCell>{item.name_th || "—"}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.abbr || "—"}</TableCell>
          </>
        )
      case "ssr140":
      case "ssr141":
      case "ssr142":
        return (
          <>
            <TableCell className="font-mono font-semibold">{item.vend_no}</TableCell>
            <TableCell>{item.name_en || "—"}</TableCell>
            <TableCell>{item.name_th || "—"}</TableCell>
            <TableCell className="max-w-[150px] truncate text-muted-foreground">{item.address || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.region || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.area || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.amphoe || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.zip || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.vend_type || "—"}</TableCell>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
          </>
        )
      case "ssr160":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono font-semibold">{item.code}</TableCell>
            <TableCell>{item.name_en || "—"}</TableCell>
            <TableCell>{item.name_th || "—"}</TableCell>
            <TableCell className="font-mono text-right">{item.val1 || "—"}</TableCell>
            <TableCell className="font-mono text-right">{item.val2 || "—"}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.abbr || "—"}</TableCell>
          </>
        )
      case "ssr161":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono">{item.company}</TableCell>
            <TableCell className="font-mono">{item.branch}</TableCell>
            <TableCell className="font-mono font-semibold">{item.cust_no}</TableCell>
            <TableCell className="truncate max-w-[120px]">{item.cust_name || "—"}</TableCell>
            <TableCell className="font-mono font-semibold text-primary">{item.product}</TableCell>
            {(item.qty || []).map((q: number, idx: number) => (
              <TableCell key={idx} className="font-mono text-right">{q || 0}</TableCell>
            ))}
          </>
        )
      case "ssr150":
      case "ssr151":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono">{item.company}</TableCell>
            <TableCell className="font-mono font-semibold text-primary">{item.item_no}</TableCell>
            <TableCell>{item.thai_name || "—"}</TableCell>
            <TableCell>{item.eng_name || "—"}</TableCell>
            <TableCell className="text-center">{item.unit || "—"}</TableCell>
            <TableCell className="font-mono text-right">{fmtAmt(item.std_cost)}</TableCell>
            <TableCell className="font-mono text-right">{fmtAmt(item.avg_cost)}</TableCell>
            <TableCell className="font-mono text-right">{fmtAmt(item.price)}</TableCell>
            <TableCell className="font-mono text-center">{item.def_whs || "—"}</TableCell>
          </>
        )
      case "ssr170":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono text-center">{item.company}</TableCell>
            <TableCell className="font-mono text-center">{item.branch}</TableCell>
            <TableCell className="font-mono font-semibold">{item.product}</TableCell>
            {(item.qty || []).map((q: number, i: number) => (
              <TableCell key={`qty-${i}`} className="text-right font-mono text-xs">{q.toLocaleString("th-TH")}</TableCell>
            ))}
            {(item.amt || []).map((a: number, i: number) => (
              <TableCell key={`amt-${i}`} className="text-right font-mono text-xs">{fmtAmt(a)}</TableCell>
            ))}
          </>
        )
      case "ssr180":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono font-semibold">{item.frame_no}</TableCell>
            <TableCell>{item.eng_at || "—"}</TableCell>
            <TableCell>{item.thai_at || "—"}</TableCell>
            <TableCell>{item.cust_en || "—"}</TableCell>
            <TableCell>{item.cust_th || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.cust_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.acc || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.seq || "—"}</TableCell>
          </>
        )
      case "ssr210":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono text-center">{item.year}</TableCell>
            <TableCell className="font-mono text-center">{item.company}</TableCell>
            <TableCell className="font-mono text-center">{item.branch}</TableCell>
            <TableCell className="font-mono font-semibold">{item.cust_no}</TableCell>
            <TableCell className="font-mono">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center">{item.seq}</TableCell>
            <TableCell className="font-mono text-center">{item.rec_date || "—"}</TableCell>
            <TableCell className="text-center">{item.doc_type || "—"}</TableCell>
            <TableCell className="font-mono">{item.orig_doc_no || "—"}</TableCell>
            <TableCell className="text-right font-mono font-bold text-emerald-600">{fmtAmt(item.pay_amt)}</TableCell>
            <TableCell className="text-right font-mono text-muted-foreground">{fmtAmt(item.adj_amt)}</TableCell>
            <TableCell className="text-center">{item.pay_method || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.bank || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.cheque || "—"}</TableCell>
          </>
        )
      case "ssr230":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono text-center">{item.year}</TableCell>
            <TableCell className="font-mono text-center">{item.company}</TableCell>
            <TableCell className="font-mono text-center">{item.branch}</TableCell>
            <TableCell className="text-center">{item.doc_type || "—"}</TableCell>
            <TableCell className="font-mono">{item.doc_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.seq}</TableCell>
            <TableCell className="font-mono text-center">{item.pay_date || "—"}</TableCell>
            <TableCell className="font-mono font-semibold">{item.vend_no}</TableCell>
            <TableCell className="text-right font-mono font-bold text-violet-600">{fmtAmt(item.pay_amt)}</TableCell>
            <TableCell className="text-muted-foreground">{item.note || "—"}</TableCell>
            <TableCell className="text-center">{item.pay_type || "—"}</TableCell>
          </>
        )
      case "ssr220":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono text-center">{item.year}</TableCell>
            <TableCell className="font-mono text-center">{item.company}</TableCell>
            <TableCell className="font-mono text-center">{item.branch}</TableCell>
            <TableCell className="font-mono font-semibold">{item.cust_no}</TableCell>
            <TableCell className="font-mono text-center">{item.doc_type || "—"}</TableCell>
            <TableCell className="font-mono">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center">{item.seq}</TableCell>
            <TableCell className="text-right font-mono">{fmtAmt(item.orig_amt)}</TableCell>
            <TableCell className={cn("text-right font-mono font-bold", item.balance > 0 ? "text-rose-600" : "text-muted-foreground")}>{fmtAmt(item.balance)}</TableCell>
            <TableCell className="font-mono text-center">{item.doc_date || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.due_date || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.dep_code || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.pay_method || "—"}</TableCell>
          </>
        )
      case "ssr240":
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono text-center">{item.year}</TableCell>
            <TableCell className="font-mono text-center">{item.company}</TableCell>
            <TableCell className="font-mono text-center">{item.branch}</TableCell>
            <TableCell className="font-mono font-semibold">{item.vend_no}</TableCell>
            <TableCell className="font-mono">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center">{item.doc_type || "—"}</TableCell>
            <TableCell className="text-right font-mono">{fmtAmt(item.orig_amt)}</TableCell>
            <TableCell className={cn("text-right font-mono font-bold", item.balance > 0 ? "text-rose-600" : "text-muted-foreground")}>{fmtAmt(item.balance)}</TableCell>
            <TableCell className="font-mono text-center">{item.doc_date || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.due_date || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.dep_code || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.vend_type || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.po_no || "—"}</TableCell>
            <TableCell className="font-mono">{item.chassis_no || "—"}</TableCell>
          </>
        )
      default:
        return null
    }
  }

  const renderSummaryRow = () => {
    if (items.length === 0 || currentReport.sumFields.length === 0) return null
    
    const sums: { [key: string]: number } = {}
    currentReport.sumFields.forEach(f => {
      sums[f] = items.reduce((s, item) => s + (Number(item[f]) || 0), 0)
    })

    if (reportType === "ssr210") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={10} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right text-emerald-600">{fmtAmt(sums["pay_amt"])}</TableCell>
          <TableCell className="text-right text-muted-foreground">{fmtAmt(sums["adj_amt"])}</TableCell>
          <TableCell colSpan={3}></TableCell>
        </TableRow>
      )
    }
    if (reportType === "ssr230") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={9} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right text-violet-600">{fmtAmt(sums["pay_amt"])}</TableCell>
          <TableCell colSpan={2}></TableCell>
        </TableRow>
      )
    }
    if (reportType === "ssr220") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={8} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right text-emerald-600">{fmtAmt(sums["orig_amt"])}</TableCell>
          <TableCell className="text-right text-rose-600">{fmtAmt(sums["balance"])}</TableCell>
          <TableCell colSpan={4}></TableCell>
        </TableRow>
      )
    }
    if (reportType === "ssr240") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={7} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right text-emerald-600">{fmtAmt(sums["orig_amt"])}</TableCell>
          <TableCell className="text-right text-rose-600">{fmtAmt(sums["balance"])}</TableCell>
          <TableCell colSpan={6}></TableCell>
        </TableRow>
      )
    }
    return null
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* CSS overrides for browser window printing */}
      <style jsx global>{`
        @media print {
          aside, header, nav, .no-print, button, select, input, .flex.gap-2, .flex.items-center {
            display: none !important;
          }
          main, .space-y-5, .card, .card-content {
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            background: transparent !important;
            box-shadow: none !important;
            width: 100% !important;
          }
          #printable-area {
            display: block !important;
            width: 100% !important;
            border: none !important;
            padding: 0 !important;
          }
          table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 10px !important;
          }
          th {
            background-color: #f3f4f6 !important;
            color: #000000 !important;
            font-weight: bold !important;
            border: 1px solid #d1d5db !important;
          }
          td {
            border: 1px solid #e5e7eb !important;
            padding: 4px 6px !important;
          }
          .print-signature-block {
            display: flex !important;
            justify-content: space-between !important;
            margin-top: 40px !important;
            padding: 10px !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Header — Setup Reports */}
      <div className="border-b bg-card px-4 py-2 shrink-0 no-print">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">Setup Reports</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold text-foreground">พิมพ์รายงานการตั้งค่าระบบ</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(System Setup Reports Exporter)</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchPreview}>
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4">
        {/* Controls Card — no-print */}
        <Card className="border-none shadow-sm no-print bg-card">
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">ประเภทรายงาน</Label>
                <select 
                  className="h-8 text-xs border rounded-md px-2 w-full bg-background"
                  value={reportType}
                  onChange={e => { 
                    setReportType(e.target.value)
                    setSearch("")
                    setItems([])
                    setTotal(0)
                  }}
                >
                  {REPORT_TYPES.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">รหัสบริษัท</Label>
                <select 
                  className="h-8 text-xs border rounded-md px-2 w-full bg-background font-mono"
                  value={company}
                  onChange={e => setCompany(e.target.value)}
                >
                  <option value="">ทั้งหมด</option>
                  <option value="88">88 (หลัก)</option>
                  <option value="99">99 (สำรอง)</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">รหัสสาขา</Label>
                <select 
                  className="h-8 text-xs border rounded-md px-2 w-full bg-background font-mono"
                  value={branch}
                  onChange={e => setBranch(e.target.value)}
                >
                  <option value="">ทั้งหมด</option>
                  <option value="00">00 (สำนักงานใหญ่)</option>
                  <option value="01">01 (สาขา 1)</option>
                  <option value="02">02 (สาขา 2)</option>
                </select>
              </div>

              {reportType === "input-tax-outstanding" && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">สถานะใช้สิทธิ์ภาษี</Label>
                  <select 
                    className="h-8 text-xs border rounded-md px-2 w-full bg-background"
                    value={claimed}
                    onChange={e => setClaimed(e.target.value)}
                  >
                    <option value="">ทั้งหมด</option>
                    <option value="N">ยังไม่ใช้สิทธิ์</option>
                    <option value="Y">ใช้สิทธิ์แล้ว</option>
                  </select>
                </div>
              )}
              {(reportType === "ssr220" || reportType === "ssr240") && (
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">ตัวกรองยอดคงเหลือ</Label>
                  <div className="flex items-center h-8 gap-2">
                    <input
                      id="balance-only"
                      type="checkbox"
                      checked={balanceOnly}
                      onChange={e => setBalanceOnly(e.target.checked)}
                      className="h-3.5 w-3.5"
                    />
                    <label htmlFor="balance-only" className="text-xs cursor-pointer">
                      แสดงเฉพาะที่มียอดค้าง &gt; 0
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input 
                  placeholder="พิมพ์ค้นหา..." 
                  className="pl-8 h-8 text-xs" 
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") fetchPreview() }}
                />
              </div>
              
              <div className="ml-auto flex gap-1.5">
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-8 text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 border-emerald-200"
                  onClick={handleExportExcel}
                  disabled={loading}
                >
                  <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> ส่งออก Excel
                </Button>
                <Button 
                  size="sm" 
                  className="h-8 text-xs font-medium"
                  onClick={handlePrint}
                  disabled={loading || items.length === 0}
                >
                  <Printer className="mr-1.5 h-3.5 w-3.5" /> พิมพ์รายงาน (PDF)
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main Printable Area */}
        <div id="printable-area" className="bg-card border rounded-md p-6 shadow-sm min-h-[500px]">
          {/* Printable-only header block */}
          <div className="hidden print:block text-center space-y-1.5 pb-4 mb-4 border-b">
            <h1 className="text-base font-bold tracking-tight text-foreground">{currentReport.label}</h1>
            <p className="text-[9px] text-muted-foreground">
              ตัวกรอง: บริษัท={company || "ทั้งหมด"} | สาขา={branch || "ทั้งหมด"}{" "}
              {reportType === "input-tax-outstanding" && `| ใช้สิทธิ์=${claimed || "ทั้งหมด"}`}{" "}
              {search && `| ค้นหา="${search}"`}{" "}
              (ยอดพรีวิว 100 รายการแรก จากจำนวนค้างทั้งหมด {total} รายการ)
            </p>
            <p className="text-[9px] text-muted-foreground/80">
              พิมพ์โดย: {mounted ? "SYSTEM_USER" : ""} | วันที่พิมพ์: {mounted ? new Date().toLocaleString("th-TH") : ""}
            </p>
          </div>

          {error && (
            <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2.5 no-print">{error}</p>
          )}

          <div className="space-y-4">
            <div className="flex justify-between items-center no-print">
              <span className="text-[11px] font-semibold text-muted-foreground">ตัวอย่างรายงาน 100 รายการแรก (ทั้งหมด {total} รายการค้างในระบบ)</span>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </div>

            <div className="rounded-md border max-h-[500px] overflow-auto">
              <Table className="text-xs">
                <TableHeader className="bg-muted sticky top-0 z-10 shadow-sm">
                  <TableRow>
                    {currentReport.headers.map((h, idx) => (
                      <TableHead 
                        key={idx} 
                        className={`font-semibold ${
                          h.includes("ยอด") || h.includes("รวม") || h.includes("ต้นทุน") || h.includes("จำนวน") || h.includes("VAT") || h.includes("ฐานภาษี") 
                          ? "text-right" 
                          : h.includes("วันที่") || h.includes("สถานะ") || h.includes("สิทธิ์") || h.includes("วิธี")
                          ? "text-center"
                          : "text-left"
                        }`}
                      >
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={currentReport.headers.length} className="text-center py-10 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> กำลังโหลดตัวอย่างรายงาน...
                      </TableCell>
                    </TableRow>
                  ) : items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={currentReport.headers.length} className="text-center py-10 text-muted-foreground">
                        ไม่พบข้อมูลรายงานตามตัวกรองที่เลือก
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {items.map((item, idx) => (
                        <TableRow key={idx} className="hover:bg-muted/20 transition-colors">
                          {renderRowCells(item)}
                        </TableRow>
                      ))}
                      {renderSummaryRow()}
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Printable-only signature footer block */}
          <div className="hidden print:flex print-signature-block text-xs mt-12 border-t pt-6">
            <div className="text-center w-1/3 space-y-12">
              <p>ผู้จัดทำ: ________________________</p>
              <p>( ________________________ )</p>
              <p>วันที่: _____ / _____ / _________</p>
            </div>
            <div className="text-center w-1/3 space-y-12">
              <p>ผู้ตรวจสอบ: ________________________</p>
              <p>( ________________________ )</p>
              <p>วันที่: _____ / _____ / _________</p>
            </div>
            <div className="text-center w-1/3 space-y-12">
              <p>ผู้อนุมัติ: ________________________</p>
              <p>( ________________________ )</p>
              <p>วันที่: _____ / _____ / _________</p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer F-Keys — no-print */}
      <div className="border-t bg-muted/5 p-3 flex items-center gap-2 no-print shrink-0">
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={handleExitF3}>
          ออก (F3)
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={fetchPreview}>
          <RefreshCw className="mr-1 h-3 w-3" />รีเฟรช (F5)
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => { setSearch(""); setCompany("99"); setBranch("00"); setClaimed(""); setBalanceOnly(false) }}>
          ล้างค่า (F12)
        </Button>
      </div>
    </div>
  )
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">โหลดรายงาน...</div>}>
      <ReportsPageInner />
    </Suspense>
  )
}
