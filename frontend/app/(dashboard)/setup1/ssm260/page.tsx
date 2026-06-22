"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Printer, FileSpreadsheet, ArrowLeft, Search, Loader2, FileText } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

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

// SSR reports use /api/v1/reports/ssrXXX endpoints (paginated = false, return {data:[]})
// SSM reports use /api/v1/setup1/XXX endpoints (paginated = true, return {items:[]})
const SSR_REPORTS = new Set(["ssr110","ssr120","ssr130","ssr140","ssr160","ssr170","ssr180","ssr210","ssr230"])

const REPORT_TYPES: ReportConfig[] = [
  // ── SSR รายงานกำหนดค่าเริ่มต้นระบบ ───────────────────────────────────────
  {
    value: "ssr110",
    label: "รายงาน รหัสเริ่มต้นของระบบ (SSR110)",
    endpoint: "/api/v1/reports/ssr110",
    headers: ["สถานะ", "Format", "รหัสหลัก", "รหัสย่อย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "อักษรย่อ"],
    sumFields: []
  },
  {
    value: "ssr120",
    label: "รายงาน รหัสและรายละเอียดลูกหนี้ (SSR120)",
    endpoint: "/api/v1/reports/ssr120",
    headers: ["รหัสลูกค้า", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ผู้ทำเอกสาร", "สกุลเงิน", "วิธีจัดส่ง", "สถานะ"],
    sumFields: []
  },
  {
    value: "ssr130",
    label: "รายงาน รหัสและรายละเอียดสินค้า/วัตถุดิบ (SSR130)",
    endpoint: "/api/v1/reports/ssr130",
    headers: ["สถานะ", "รหัสหลัก", "รหัสย่อย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "อักษรย่อ"],
    sumFields: []
  },
  {
    value: "ssr140",
    label: "รายงาน รหัสและรายละเอียดเจ้าหนี้ (SSR140)",
    endpoint: "/api/v1/reports/ssr140",
    headers: ["สถานะ", "บริษัท", "สาขา", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "เลขประจำตัวผู้เสียภาษี"],
    sumFields: []
  },
  {
    value: "ssr160",
    label: "รายงาน เป้ายอดขายระบบวิเคราะห์การขาย (SSR160)",
    endpoint: "/api/v1/reports/ssr160",
    headers: ["สถานะ", "รหัสเป้าหมาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "มูลค่าเป้าหมาย 1", "มูลค่าเป้าหมาย 2", "อักษรย่อ"],
    sumFields: []
  },
  {
    value: "ssr170",
    label: "รายงาน มูลค่าเริ่มต้นของสินค้าคงคลัง (SSR170)",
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
  {
    value: "ssr180",
    label: "รายงาน รหัสและรายละเอียด Frame No. (SSR180)",
    endpoint: "/api/v1/reports/ssr180",
    headers: ["สถานะ", "เลขเครื่อง/ตัวถัง", "รายละเอียดเครื่องยนต์ EN", "รายละเอียดเครื่องยนต์ TH", "ชื่อลูกค้า EN", "ชื่อลูกค้า TH", "รหัสลูกค้า", "บัญชี", "ลำดับ"],
    sumFields: []
  },
  {
    value: "ssr210",
    label: "รายงาน การเคลื่อนไหวของระบบลูกหนี้ (SSR210)",
    endpoint: "/api/v1/reports/ssr210",
    headers: ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสลูกค้า", "เลขที่เอกสาร", "ลำดับ", "วันที่ชำระ", "ประเภทเอกสาร", "อ้างอิงเอกสารเดิม", "ยอดรับชำระ", "ยอดปรับปรุง/ส่วนลด", "วิธีการชำระเงิน", "ธนาคาร", "เลขที่เช็ค"],
    sumFields: ["pay_amt", "adj_amt"]
  },
  {
    value: "ssr230",
    label: "รายงาน การเคลื่อนไหวของระบบเจ้าหนี้ (SSR230)",
    endpoint: "/api/v1/reports/ssr230",
    headers: ["สถานะ", "ปี", "บริษัท", "สาขา", "ประเภทเอกสาร", "เลขที่ใบสำคัญ", "ลำดับ", "วันที่จ่ายชำระ", "รหัสเจ้าหนี้", "ยอดเงินที่จ่าย", "หมายเหตุ", "ประเภทการชำระ"],
    sumFields: ["pay_amt"]
  }
]

export default function SSM260Page() {
  const [mounted, setMounted] = useState<boolean>(false)
  const [reportType, setReportType] = useState<string>("ssr110")
  const [company, setCompany] = useState<string>("88")
  const [branch, setBranch] = useState<string>("00")
  const [claimed, setClaimed] = useState<string>("")
  const [search, setSearch] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState<number>(0)
  const [error, setError] = useState<string>("")
  
  const currentReport = REPORT_TYPES.find(r => r.value === reportType) || REPORT_TYPES[0]

  const fetchPreview = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const isSSR = SSR_REPORTS.has(reportType)
      const params = new URLSearchParams()
      
      if (isSSR) {
        // SSR endpoints: no pagination, filter by company/branch/search where applicable
        if (company) params.set("company", company)
        if (branch) params.set("branch", branch)
        if (search) params.set("search", search)
        if (reportType === "ssr110" || reportType === "ssr130" || reportType === "ssr160") {
          // these support status filter
        }
      } else {
        // SSM endpoints: paginated
        params.set("page", "1")
        params.set("page_size", "100")
        if (company) params.set("company", company)
        if (branch) params.set("branch", branch)
        if (claimed && reportType === "input-tax-outstanding") params.set("claimed", claimed)
        if (search) params.set("search", search)
      }
      
      const res = await fetch(`${API}${currentReport.endpoint}?${params}`)
      if (!res.ok) throw new Error("โหลดตัวอย่างรายงานล้มเหลว")
      
      const data = await res.json()
      // SSR returns {data:[]} — SSM returns {items:[]}
      setItems(isSSR ? (data.data || []) : (data.items || []))
      setTotal(data.total || 0)
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [currentReport, company, branch, claimed, search, reportType])

  useEffect(() => {
    setMounted(true)
    fetchPreview()
  }, [fetchPreview])

  const handleExportExcel = () => {
    const params = new URLSearchParams()
    const isSSR = SSR_REPORTS.has(reportType)
    if (company) params.set("company", company)
    if (branch) params.set("branch", branch)
    if (!isSSR && claimed && reportType === "input-tax-outstanding") params.set("claimed", claimed)
    if (search) params.set("search", search)
    
    // SSR export: /api/v1/reports/ssr110/export
    // SSM export: /api/v1/setup1/reports/opening-inventory/export
    const url = isSSR
      ? `${API}${currentReport.endpoint}/export?${params.toString()}`
      : `${API}/api/v1/setup1/reports/${reportType}/export?${params.toString()}`
    window.open(url, "_blank")
  }

  const handlePrint = () => {
    window.print()
  }

  // Helper to render dynamic row cells based on report type
  const renderRowCells = (item: any) => {
    switch (reportType) {
      // ── SSR Reports ────────────────────────────────────────────────────────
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
        return (
          <>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-500 border-none"}>{item.status || "—"}</Badge>
            </TableCell>
            <TableCell className="font-mono font-semibold">{item.company}</TableCell>
            <TableCell className="font-mono">{item.branch}</TableCell>
            <TableCell>{item.name_en || "—"}</TableCell>
            <TableCell>{item.name_th || "—"}</TableCell>
            <TableCell className="max-w-[150px] truncate text-muted-foreground">{item.address || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.tax_id || "—"}</TableCell>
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
            <TableCell className="text-right font-mono font-bold">{fmtAmt(item.pay_amt)}</TableCell>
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
            <TableCell className="text-right font-mono font-bold">{fmtAmt(item.pay_amt)}</TableCell>
            <TableCell className="text-muted-foreground">{item.note || "—"}</TableCell>
            <TableCell className="text-center">{item.pay_type || "—"}</TableCell>
          </>
        )
      // ── SSM Reports ────────────────────────────────────────────────────────
      case "opening-inventory":
        return (
          <>
            <TableCell className="font-mono font-medium">{item.item_no}</TableCell>
            <TableCell className="text-muted-foreground">{item.item_name || "—"}</TableCell>
            <TableCell className="text-center">{item.unit || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.lot_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.whs_code || "—"}</TableCell>
            <TableCell className="text-right font-mono">{fmtAmt(item.qty)}</TableCell>
            <TableCell className="text-right font-mono text-muted-foreground">{fmtAmt(item.unit_cost)}</TableCell>
            <TableCell className="text-right font-mono font-bold text-foreground">{fmtAmt(item.total_amt)}</TableCell>
          </>
        )
      case "frame-numbers":
        return (
          <>
            <TableCell className="font-mono font-medium">{item.frame_no}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.item_no}</TableCell>
            <TableCell>{item.model_name || "—"}</TableCell>
            <TableCell className="text-center">{item.color_name || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.engine_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{fmtDate(item.import_date)}</TableCell>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-600 border-none"}>
                {item.status === "A" ? "Active" : "Inactive"}
              </Badge>
            </TableCell>
          </>
        )
      case "ar-outstanding":
        return (
          <>
            <TableCell className="font-mono font-medium">{item.cust_no}</TableCell>
            <TableCell className="text-muted-foreground max-w-[150px] truncate">{item.cust_name || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center">{fmtDate(item.doc_date)}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{fmtDate(item.due_date)}</TableCell>
            <TableCell className="text-right font-mono">{fmtAmt(item.orig_amt)}</TableCell>
            <TableCell className="text-right font-mono text-emerald-600">{fmtAmt(item.paid_amt)}</TableCell>
            <TableCell className="text-right font-mono font-bold text-foreground">{fmtAmt(item.balance)}</TableCell>
          </>
        )
      case "ar-payments":
        return (
          <>
            <TableCell className="font-mono text-center">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center text-primary">{item.pay_doc_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.cust_no}</TableCell>
            <TableCell className="font-mono text-center">{fmtDate(item.pay_date)}</TableCell>
            <TableCell className="text-center">{item.pay_method || "—"}</TableCell>
            <TableCell className="text-right font-mono font-bold text-foreground">{fmtAmt(item.pay_amt)}</TableCell>
            <TableCell className="font-mono text-center">{item.cheque_no || "—"}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.bank_code || "—"}</TableCell>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-600 border-none"}>
                {item.status === "A" ? "Active" : "Inactive"}
              </Badge>
            </TableCell>
          </>
        )
      case "ap-outstanding":
        return (
          <>
            <TableCell className="font-mono font-medium">{item.vend_no}</TableCell>
            <TableCell className="text-muted-foreground max-w-[150px] truncate">{item.vend_name || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center">{fmtDate(item.doc_date)}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{fmtDate(item.due_date)}</TableCell>
            <TableCell className="text-right font-mono">{fmtAmt(item.orig_amt)}</TableCell>
            <TableCell className="text-right font-mono text-emerald-600">{fmtAmt(item.paid_amt)}</TableCell>
            <TableCell className="text-right font-mono font-bold text-foreground">{fmtAmt(item.balance)}</TableCell>
          </>
        )
      case "ap-payments":
        return (
          <>
            <TableCell className="font-mono text-center">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-center text-primary">{item.pay_doc_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{item.vend_no}</TableCell>
            <TableCell className="font-mono text-center">{fmtDate(item.pay_date)}</TableCell>
            <TableCell className="text-center">{item.pay_method || "—"}</TableCell>
            <TableCell className="text-right font-mono font-bold text-foreground">{fmtAmt(item.pay_amt)}</TableCell>
            <TableCell className="font-mono text-center">{item.cheque_no || "—"}</TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{item.bank_code || "—"}</TableCell>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.status === "A" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-slate-500/10 text-slate-600 border-none"}>
                {item.status === "A" ? "Active" : "Inactive"}
              </Badge>
            </TableCell>
          </>
        )
      case "input-tax-outstanding":
        return (
          <>
            <TableCell className="font-mono font-medium">{item.vend_no}</TableCell>
            <TableCell className="text-muted-foreground max-w-[120px] truncate">{item.vend_name || "—"}</TableCell>
            <TableCell className="font-mono">{item.doc_no}</TableCell>
            <TableCell className="font-mono text-primary">{item.tax_inv_no || "—"}</TableCell>
            <TableCell className="font-mono text-center">{fmtDate(item.doc_date)}</TableCell>
            <TableCell className="text-right font-mono">{fmtAmt(item.base_amt)}</TableCell>
            <TableCell className="text-right font-mono text-pink-600">{fmtAmt(item.tax_amt)}</TableCell>
            <TableCell className="text-right font-mono font-bold text-foreground">{fmtAmt(item.total_amt)}</TableCell>
            <TableCell className="text-center">
              <Badge variant="outline" className={item.claimed === "Y" ? "bg-emerald-500/10 text-emerald-600 border-none" : "bg-amber-500/10 text-amber-600 border-none"}>
                {item.claimed === "Y" ? "ใช้แล้ว" : "รอใช้สิทธิ์"}
              </Badge>
            </TableCell>
            <TableCell className="font-mono text-center text-muted-foreground">{fmtDate(item.claim_date)}</TableCell>
          </>
        )
      default:
        return null
    }
  }

  // Calculate sum of sumFields dynamically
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
          <TableCell className="text-right">{fmtAmt(sums["pay_amt"])}</TableCell>
          <TableCell className="text-right text-muted-foreground">{fmtAmt(sums["adj_amt"])}</TableCell>
          <TableCell colSpan={3}></TableCell>
        </TableRow>
      )
    }
    if (reportType === "ssr230") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={9} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right text-foreground">{fmtAmt(sums["pay_amt"])}</TableCell>
          <TableCell colSpan={2}></TableCell>
        </TableRow>
      )
    }
    if (reportType === "opening-inventory") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={5} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right">{fmtAmt(sums["qty"])}</TableCell>
          <TableCell></TableCell>
          <TableCell className="text-right">{fmtAmt(sums["total_amt"])}</TableCell>
        </TableRow>
      )
    }
    if (reportType === "ar-outstanding" || reportType === "ap-outstanding") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={5} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right">{fmtAmt(sums["orig_amt"])}</TableCell>
          <TableCell className="text-right text-emerald-600">{fmtAmt(sums["paid_amt"])}</TableCell>
          <TableCell className="text-right text-foreground">{fmtAmt(sums["balance"])}</TableCell>
        </TableRow>
      )
    }
    if (reportType === "ar-payments" || reportType === "ap-payments") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={5} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right text-foreground">{fmtAmt(sums["pay_amt"])}</TableCell>
          <TableCell colSpan={3}></TableCell>
        </TableRow>
      )
    }
    if (reportType === "input-tax-outstanding") {
      return (
        <TableRow className="bg-muted/30 border-t-2 font-bold font-mono">
          <TableCell colSpan={5} className="text-right text-xs font-sans">รวมยอดพรีวิว ({items.length} รายการ)</TableCell>
          <TableCell className="text-right">{fmtAmt(sums["base_amt"])}</TableCell>
          <TableCell className="text-right text-pink-600">{fmtAmt(sums["tax_amt"])}</TableCell>
          <TableCell className="text-right text-foreground">{fmtAmt(sums["total_amt"])}</TableCell>
          <TableCell colSpan={2}></TableCell>
        </TableRow>
      )
    }
    return null
  }

  return (
    <div className="space-y-5">
      {/* CSS overrides for browser window printing */}
      <style jsx global>{`
        @media print {
          /* Hide sidebar, headers, control cards, breadcrumbs and actions */
          aside, header, nav, .no-print, button, select, input, .flex.gap-2, .flex.items-center {
            display: none !important;
          }
          
          /* Main container print reset */
          main, .space-y-5, .card, .card-content {
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            background: transparent !important;
            box-shadow: none !important;
            width: 100% !important;
          }
          
          /* Full page printable area configuration */
          #printable-area {
            display: block !important;
            width: 100% !important;
          }
          
          /* Table print alignment and grid styling */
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
          
          /* Signature panel layout styling */
          .print-signature-block {
            display: flex !important;
            justify-content: space-between !important;
            margin-top: 40px !important;
            padding: 10px !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Breadcrumb - no-print */}
      <div className="flex items-center gap-2 no-print">
        <Link href="/dashboard" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> หน้าหลัก
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <Link href="/setup1" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Setup1</Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-xs font-medium">พิมพ์รายงานการตั้งค่าระบบ</span>
      </div>

      <Card className="border-none shadow-sm no-print">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gray-500/10 border border-gray-500/20 flex items-center justify-center">
              <FileText className="h-4.5 w-4.5 text-gray-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">พิมพ์รายงานการตั้งค่าระบบ</CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">SSM260 — System Setup Reports Exporter</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4 space-y-4">
          
          {/* Controls Panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">ประเภทรายงาน</Label>
              <select 
                className="h-8 text-xs border rounded-md px-2 w-full bg-background"
                value={reportType}
                onChange={e => { 
                  setReportType(e.target.value)
                  setSearch("")
                  setItems([]) // Clear items immediately to prevent render race conditions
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
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input 
                placeholder="พิมพ์ค้นหา (รหัสสินค้า, เลขที่ใบสำคัญ, รหัสผู้ขาย)..." 
                className="pl-8 h-8 text-xs" 
                value={search}
                onChange={e => setSearch(e.target.value)}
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
  )
}
