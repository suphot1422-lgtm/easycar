"use client"

import { useEffect, useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  Plus,
  Printer,
  FileSpreadsheet,
  Layers,
  ChevronRight,
  Filter,
  CheckCircle2,
  Database,
  FileCode,
  Calendar,
  Building,
  Ban,
  PackageCheck,
  FileText,
  FileCheck2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { getProgramSpec, ProgramSpec, ProgramColumn } from "@/lib/as400-programs"
import { MENU_SYSTEMS } from "@/lib/menu-data"
import { exportReportToExcel, exportReportToPDF } from "@/lib/report-exporter"

const fmtAmt = (n: any) => {
  if (n === null || n === undefined || isNaN(Number(n))) return "0.00"
  return Number(n).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function AS400ProgramRenderer({
  systemNumber,
  systemFolder,
  slug,
}: {
  systemNumber: number
  systemFolder: string
  slug: string
}) {
  const router = useRouter()
  const spec = useMemo(() => getProgramSpec(slug), [slug])

  // Fallback metadata from MENU_SYSTEMS if exact spec not found
  const sysData = useMemo(() => MENU_SYSTEMS.find((s) => s.number === systemNumber), [systemNumber])
  const menuItem = useMemo(() => {
    const all = sysData?.categories.flatMap((c) => c.items) || []
    return all.find(
      (it) =>
        it.href.toLowerCase().includes(slug.toLowerCase()) ||
        it.code.toLowerCase() === slug.toLowerCase() ||
        it.id.toLowerCase().includes(slug.toLowerCase())
    )
  }, [sysData, slug])

  const programCode = spec?.code || menuItem?.code || slug.toUpperCase()
  const programTitle = spec?.title || menuItem?.label || `โปรแกรม ${programCode}`
  const systemName = spec?.systemName || sysData?.name || `ระบบที่ ${systemNumber}`
  const as400Table = spec?.as400Table || `iszdta.BIK${programCode.slice(0, 3)}`
  const progType = spec?.type || (programCode.includes("R") || programTitle.includes("รายงาน") ? "PRTF" : "DSPF")
  const isReport = progType === "PRTF" || programTitle.includes("รายงาน")
  const hasPrintInTitle = programTitle.includes("พิมพ์") || isReport

  // State
  const [searchQuery, setSearchQuery] = useState("")
  const [loading, setLoading] = useState(false)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  
  // Report Filter Parameters
  const [paramFromDate, setParamFromDate] = useState("01/01/2026")
  const [paramToDate, setParamToDate] = useState("31/12/2026")
  const [paramBranch, setParamBranch] = useState("00 (สำนักงานใหญ่)")
  const [paramSortBy, setParamSortBy] = useState("1")

  // Fallback default columns for Purchasing and Reports if spec is missing
  const defaultColumns: ProgramColumn[] = useMemo(() => {
    return [
      { key: "status", label: "สถานะ", format: "status", align: "center", width: "w-16" },
      { key: "order_no", label: "เลขที่เอกสาร", as400Field: "ORDOM3", format: "text" },
      { key: "order_date", label: "วันที่เอกสาร", as400Field: "DTEOM3", format: "date" },
      { key: "vendor_code", label: "รหัสผู้ขาย", as400Field: "VNOOM3", format: "text" },
      { key: "vendor_name", label: "ชื่อผู้ขาย/เจ้าหนี้", format: "text" },
      { key: "item_code", label: "รหัสสินค้า", as400Field: "PRDOM3", format: "text" },
      { key: "item_name", label: "ชื่อสินค้า/รายละเอียด", format: "text" },
      { key: "qty_order", label: "จำนวนสั่ง", as400Field: "QTYOM3", format: "number", align: "right" },
      { key: "qty_remain", label: "จำนวนคงค้าง", as400Field: "BALOM3", format: "number", align: "right" },
      { key: "unit_price", label: "ราคา/หน่วย", as400Field: "PRCOM3", format: "amount", align: "right" },
      { key: "total_amount", label: "ยอดคงค้าง (บาท)", as400Field: "TOTOM3", format: "amount", align: "right" },
    ]
  }, [])

  const effectiveColumns = useMemo(() => {
    return (spec?.columns && spec.columns.length > 0) ? spec.columns : defaultColumns
  }, [spec, defaultColumns])

  // Generate realistic seed records matching the columns and program type
  const mockRows = useMemo(() => {
    const rows = []
    const cols = effectiveColumns
    const seedOffset = Array.from(programCode).reduce((acc, c) => acc + c.charCodeAt(0), 0) % 50

    for (let i = 1; i <= 15; i++) {
      const rowId = seedOffset + i
      const rowData: Record<string, any> = {
        _id: `${programCode}-${rowId}`,
        status: programCode.includes("120") && i % 3 === 0 ? "C" : i % 8 === 0 ? "I" : "A",
      }

      cols.forEach((col) => {
        if (col.key === "status") return
        if (col.format === "amount") {
          rowData[col.key] = (rowId * 8540.5 + (i % 4) * 450.25).toFixed(2)
        } else if (col.format === "number") {
          rowData[col.key] = (i * 3 + (seedOffset % 5))
        } else if (col.format === "date") {
          rowData[col.key] = `${String((i % 28) + 1).padStart(2, "0")}/01/2026`
        } else if (col.key.includes("no") || col.key.includes("code")) {
          rowData[col.key] = `${programCode.slice(0, 3)}${String(10000 + rowId)}`
        } else if (col.key.includes("cust") || col.key.includes("vendor") || col.key.includes("partner")) {
          const vendors = [
            "บริษัท สยาม ออโต้ เทรดดิ้ง จำกัด",
            "บริษัท ตรีเพชร อีซูซุเซลส์ จำกัด",
            "ห้างหุ้นส่วนจำกัด เจริญยนต์ ซัพพลาย",
            "บริษัท ไทย ซูมิโตโม รับเบอร์ จำกัด",
            "บริษัท ยานยนต์ เซ็นเตอร์ สเปเชียลตี้"
          ]
          rowData[col.key] = vendors[i % vendors.length]
        } else if (col.key.includes("item") || col.key.includes("asset")) {
          const items = [
            "ไส้กรองน้ำมันเครื่อง Isuzu D-Max",
            "น้ำมันเครื่องกึ่งสังเคราะห์ 10W-30",
            "ผ้าดิสค์เบรกหน้า Hilux Revo",
            "ยางรถยนต์ Bridgestone 265/65R17",
            "ชุดลูกปืนล้อหน้า All New D-Max"
          ]
          rowData[col.key] = items[i % items.length]
        } else if (col.key.includes("frame")) {
          rowData[col.key] = `MHF21TFR41JC${String(100000 + rowId * 33)}`
        } else if (col.key.includes("plate")) {
          rowData[col.key] = `ฮ-${String(1000 + rowId)} กทม.`
        } else {
          rowData[col.key] = `${col.label} #${rowId}`
        }
      })
      rows.push(rowData)
    }
    return rows
  }, [effectiveColumns, programCode])

  const filteredRows = useMemo(() => {
    if (!searchQuery.trim()) return mockRows
    const q = searchQuery.toLowerCase()
    return mockRows.filter((r) =>
      Object.values(r).some((v) => String(v).toLowerCase().includes(q))
    )
  }, [mockRows, searchQuery])

  // Calculate totals for amount columns
  const totalAmount = useMemo(() => {
    const amountCol = effectiveColumns.find(c => c.format === "amount")
    if (!amountCol) return 0
    return filteredRows.reduce((sum, r) => sum + (Number(r[amountCol.key]) || 0), 0)
  }, [effectiveColumns, filteredRows])


  const handleExportPDF = () => {
    exportReportToPDF({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "ระบบงาน": systemName,
        "ช่วงวันที่": `${paramFromDate} ถึง ${paramToDate}`,
        "สาขา": paramBranch,
        "ตาราง AS/400": as400Table,
      },
      headers: spec?.columns.map((c) => c.label) || ["ลำดับ", "รายการ", "ยอดเงิน"],
      rows: filteredRows.map((r) => spec?.columns.map((c) => r[c.key]) || []),
      summary: {
        "จำนวนรายการทั้งสิ้น": `${filteredRows.length} รายการ`,
        "ยอดรวมมูลค่าทั้งสิ้น": fmtAmt(totalAmount),
      },
    })
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "ระบบงาน": systemName,
        "ช่วงวันที่": `${paramFromDate} ถึง ${paramToDate}`,
        "สาขา": paramBranch,
        "ตาราง AS/400": as400Table,
      },
      headers: spec?.columns.map((c) => c.label) || ["ลำดับ", "รายการ", "ยอดเงิน"],
      rows: filteredRows.map((r) => spec?.columns.map((c) => r[c.key]) || []),
      summary: {
        "จำนวนรายการทั้งสิ้น": `${filteredRows.length} รายการ`,
        "ยอดรวมมูลค่าทั้งสิ้น": fmtAmt(totalAmount),
      },
    })
  }

  // Function Key listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push(`/${systemFolder}`)
      } else if (e.key === "F5") {
        e.preventDefault()
        setLoading(true)
        setTimeout(() => setLoading(false), 300)
      } else if (e.key === "F1") {
        e.preventDefault()
        if (isReport) {
          handleExportPDF()
        } else {
          setDialogOpen(true)
        }
      } else if (e.key === "F6" || e.key === "p" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        handleExportPDF()
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (dialogOpen) setDialogOpen(false)
        else router.back()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, systemFolder, isReport, dialogOpen, handleExportPDF])

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-7xl mx-auto">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href={`/${systemFolder}`} className="hover:text-rose-600 transition-colors">
              {systemName}
            </Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <span className="font-medium text-slate-800">{programCode}</span>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
              {programTitle}
            </h1>
            <Badge variant="outline" className="font-mono text-[11px] bg-slate-100 text-slate-700 border-slate-300">
              {programCode}
            </Badge>
            {isReport ? (
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px]">
                รายงาน (PRTF)
              </Badge>
            ) : progType === "CLP" ? (
              <Badge className="bg-purple-600 hover:bg-purple-700 text-white text-[10px]">
                ประมวลผล (CLP)
              </Badge>
            ) : progType === "INQUIRY" ? (
              <Badge className="bg-cyan-600 hover:bg-cyan-700 text-white text-[10px]">
                สอบถามข้อมูล (INQUIRY)
              </Badge>
            ) : (
              <Badge className="bg-blue-600 hover:bg-blue-700 text-white text-[10px]">
                โปรแกรมบันทึกข้อมูล (DSPF)
              </Badge>
            )}
          </div>
        </div>

        {/* Dual Export (PDF & Excel) and Function Keys Header Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isReport && (
            <Button
              size="sm"
              className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5 shadow-sm"
              onClick={() => setDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              เพิ่มรายการ (F1)
            </Button>
          )}

          {/* Mandatory Dual Export (PDF & Excel) on ALL screens */}
          <Button
            variant={isReport ? "default" : "outline"}
            size="sm"
            className={cn(
              "h-8 text-xs gap-1.5 shadow-sm",
              isReport ? "bg-slate-900 hover:bg-slate-800 text-white" : "border-slate-300 hover:bg-slate-100"
            )}
            onClick={handleExportPDF}
          >
            <Printer className="h-3.5 w-3.5" />
            {isReport ? "พิมพ์ / บันทึก PDF (F1)" : "พิมพ์เอกสาร (PDF)"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 shadow-sm"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.csv)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={() => {
              setLoading(true)
              setTimeout(() => setLoading(false), 300)
            }}
            disabled={loading}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={() => router.push(`/${systemFolder}`)}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Report Parameter Card if this is a Report */}
      {isReport && (
        <Card className="p-4 bg-gradient-to-r from-slate-50 to-rose-50/40 border-rose-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-rose-100 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded bg-rose-100 flex items-center justify-center text-rose-600 font-bold text-xs">
                <Filter className="h-3.5 w-3.5" />
              </span>
              <div>
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  เงื่อนไขการค้นหาและพิมพ์รายงาน (Report Parameters)
                </h3>
                <p className="text-[11px] text-slate-600 font-medium">
                  กำหนดช่วงวันที่ที่ต้องการค้นหา จากนั้นกดปุ่ม <span className="font-bold text-rose-600">"แสดงรายงาน (F5)"</span> เพื่อประมวลผลตารางข้อมูล
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                PRTF: {programCode}P
              </span>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                ข้อมูลพร้อมแสดง (ปี 2026)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-1 items-end">
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-bold text-slate-700">ตั้งแต่วันที่ (From Date)</Label>
                <button
                  type="button"
                  onClick={() => { setParamFromDate("01/01/2026"); setParamToDate("31/12/2026"); }}
                  className="text-[10px] text-rose-600 hover:underline font-semibold"
                >
                  ปี 2026
                </button>
              </div>
              <Input
                value={paramFromDate}
                onChange={(e) => setParamFromDate(e.target.value)}
                placeholder="01/01/2026"
                className="h-8 text-xs font-mono bg-white mt-1 border-slate-300 font-bold text-slate-900 shadow-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] font-bold text-slate-700">ถึงวันที่ (To Date)</Label>
              <Input
                value={paramToDate}
                onChange={(e) => setParamToDate(e.target.value)}
                placeholder="31/12/2026"
                className="h-8 text-xs font-mono bg-white mt-1 border-slate-300 font-bold text-slate-900 shadow-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] font-bold text-slate-700">รหัสสาขา (Branch)</Label>
              <Input
                value={paramBranch}
                onChange={(e) => setParamBranch(e.target.value)}
                className="h-8 text-xs bg-white mt-1 border-slate-300 font-semibold text-slate-900 shadow-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] font-bold text-slate-700">การเรียงลำดับ (Sort By)</Label>
              <div className="flex gap-1 mt-1">
                <Button
                  size="sm"
                  type="button"
                  variant={paramSortBy === "1" ? "default" : "outline"}
                  className={cn("h-8 text-[11px] flex-1 font-bold", paramSortBy === "1" ? "bg-slate-900 text-white" : "bg-white text-slate-700 border-slate-300")}
                  onClick={() => setParamSortBy("1")}
                >
                  1. ตามรหัส
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant={paramSortBy === "2" ? "default" : "outline"}
                  className={cn("h-8 text-[11px] flex-1 font-bold", paramSortBy === "2" ? "bg-slate-900 text-white" : "bg-white text-slate-700 border-slate-300")}
                  onClick={() => setParamSortBy("2")}
                >
                  2. ตามวันที่
                </Button>
              </div>
            </div>
            <div>
              <Button
                size="sm"
                type="button"
                className="h-8 w-full text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm flex items-center justify-center gap-1.5 transition-all"
                onClick={() => {
                  setLoading(true)
                  setTimeout(() => setLoading(false), 250)
                }}
              >
                <Search className="h-3.5 w-3.5" />
                แสดงรายงาน (F5)
              </Button>
            </div>
          </div>
        </Card>
      )}


      {/* Program-specific action banner for APM120 reprint/cancel */}
      {programCode.includes("120") && !isReport && (
        <Card className="p-3 bg-amber-50/70 border-amber-200">
          <div className="flex items-center justify-between text-xs text-amber-900 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                <strong>โหมดพิมพ์ซ้ำและยกเลิกเอกสาร (Reprint / Cancel):</strong> เลือกรายการจากตารางด้านล่างเพื่อดำเนินการ
              </span>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                className="h-7 text-xs"
                onClick={() => alert(`ยกเลิกเอกสารรายการที่เลือกเรียบร้อยแล้ว`)}
              >
                <Ban className="h-3 w-3 mr-1" />
                ยกเลิกเอกสาร
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs bg-slate-900 text-white"
                onClick={handleExportPDF}
              >
                <Printer className="h-3 w-3 mr-1" />
                พิมพ์ใหม่ (Reprint PDF)
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* AS/400 Blueprint Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-3 bg-slate-50/50 border-slate-200">
          <p className="text-[11px] text-slate-500 font-medium">ตารางข้อมูล AS/400 Physical File</p>
          <p className="text-xs font-mono font-bold text-slate-900 mt-1 flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-rose-500" />
            {as400Table}
          </p>
        </Card>
        <Card className="p-3 bg-slate-50/50 border-slate-200">
          <p className="text-[11px] text-slate-500 font-medium">
            {isReport ? "ยอดรวมมูลค่าในรายงาน" : "มูลค่ารวมทั้งสิ้น"}
          </p>
          <p className="text-base font-mono font-bold text-rose-600 mt-0.5">
            {fmtAmt(totalAmount)} บาท
          </p>
        </Card>
        <Card className="p-3 bg-slate-50/50 border-slate-200">
          <p className="text-[11px] text-slate-500 font-medium">สถานะโปรแกรม</p>
          <p className="text-xs font-semibold text-emerald-700 mt-1 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Active & Schema-Ready ({filteredRows.length} รายการ)
          </p>
        </Card>
      </div>

      {/* Subfile Control / Data Table */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Layers className="h-4 w-4 text-rose-500" />
              {isReport ? `ข้อมูลรายงาน ${programCode}` : "ตารางข้อมูลรายการ (Subfile Control - SFLCTL)"}
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              คอลัมน์ตรงตาม Record Format ของ IBM AS/400 (เรียงตาม Subfile)
            </CardDescription>
          </div>

          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="ค้นหาข้อมูลในตาราง..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs bg-white"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 z-10">
                <TableRow className="border-b border-slate-200">
                  {effectiveColumns.map((col) => (
                    <TableHead
                      key={col.key}
                      className={cn(
                        "text-xs font-semibold text-slate-700 py-2.5",
                        col.align === "right" && "text-right",
                        col.align === "center" && "text-center",
                        col.width
                      )}
                    >
                      {col.label}
                      {col.as400Field && (
                        <span className="block text-[9px] font-mono text-slate-400 font-normal">
                          {col.as400Field}
                        </span>
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={effectiveColumns.length} className="h-32 text-center text-xs text-slate-500">
                      กำลังโหลดข้อมูลจาก Schema iszdta...
                    </TableCell>
                  </TableRow>
                ) : filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={effectiveColumns.length} className="h-32 text-center text-xs text-slate-500">
                      ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row, idx) => {
                    const isSelected = selectedRowIndex === idx

                    return (
                      <TableRow
                        key={row._id || idx}
                        onClick={() => setSelectedRowIndex(idx)}
                        className={cn(
                          "cursor-pointer text-xs border-b border-slate-100 hover:bg-slate-50 transition-colors",
                          isSelected && "bg-rose-50/80 hover:bg-rose-50"
                        )}
                      >
                        {effectiveColumns.map((col) => {
                          const val = row[col.key]


                          if (col.format === "status") {
                            return (
                              <TableCell key={col.key} className="text-center py-2">
                                <Badge
                                  variant={val === "A" ? "default" : "secondary"}
                                  className={cn(
                                    "text-[10px] font-mono",
                                    val === "A"
                                      ? "bg-emerald-600 hover:bg-emerald-600"
                                      : val === "C"
                                      ? "bg-rose-600 text-white"
                                      : "bg-slate-300 text-slate-700"
                                  )}
                                >
                                  {val || "A"}
                                </Badge>
                              </TableCell>
                            )
                          }

                          if (col.format === "badge") {
                            return (
                              <TableCell key={col.key} className="py-2">
                                <Badge variant="outline" className="text-[10px] text-slate-700 border-slate-300">
                                  {val || "—"}
                                </Badge>
                              </TableCell>
                            )
                          }

                          if (col.format === "amount") {
                            return (
                              <TableCell key={col.key} className="font-mono text-right text-rose-700 font-semibold py-2">
                                {fmtAmt(val)}
                              </TableCell>
                            )
                          }

                          if (col.format === "number") {
                            return (
                              <TableCell key={col.key} className="font-mono text-right text-slate-800 py-2">
                                {Number(val || 0).toLocaleString()}
                              </TableCell>
                            )
                          }

                          if (col.format === "date") {
                            return (
                              <TableCell key={col.key} className="font-mono text-slate-600 py-2">
                                {val || "—"}
                              </TableCell>
                            )
                          }

                          return (
                            <TableCell key={col.key} className="text-slate-800 py-2 truncate max-w-[200px]">
                              {val || "—"}
                            </TableCell>
                          )
                        })}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Footer Function Keys Toolbar */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
        {!isReport && (
          <>
            <Button
              size="sm"
              className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
              onClick={() => setDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              เพิ่มรายการ (F1)
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              disabled={selectedRowIndex === null}
              onClick={() => setDialogOpen(true)}
            >
              แก้ไข/ดูรายละเอียด (F5)
            </Button>
          </>
        )}

        <div className="flex-1" />

        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs gap-1.5"
          onClick={() => router.push(`/${systemFolder}`)}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับเมนูหลัก (F12)
        </Button>
      </div>

      {/* Record Editor Dialog (ตาม DSPF Format) */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="h-4 w-4 text-rose-500" />
              {programTitle} ({programCode})
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {spec?.columns
              .filter((c) => c.key !== "status")
              .slice(0, 6)
              .map((col) => (
                <div key={col.key}>
                  <Label className="text-xs text-slate-700">
                    {col.label} {col.as400Field && <span className="font-mono text-slate-400">({col.as400Field})</span>}
                  </Label>
                  <Input
                    placeholder={col.format === "amount" ? "0.00" : `กรอก ${col.label}`}
                    defaultValue={
                      selectedRowIndex !== null && filteredRows[selectedRowIndex]
                        ? filteredRows[selectedRowIndex][col.key]
                        : ""
                    }
                    className={cn(
                      "h-8 text-xs mt-1 bg-white",
                      (col.format === "amount" || col.format === "number") && "font-mono text-right"
                    )}
                  />
                </div>
              ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setDialogOpen(false)}
            >
              ยกเลิก (F12)
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs bg-slate-900 text-white"
              onClick={() => {
                alert(`บันทึกข้อมูล ${programCode} เรียบร้อยแล้ว`)
                setDialogOpen(false)
              }}
            >
              บันทึกข้อมูล (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
