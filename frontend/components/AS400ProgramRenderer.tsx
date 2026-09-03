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
  Pencil,
  Printer,
  FileSpreadsheet,
  Layers,
  ChevronLeft,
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
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 18
  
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

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredRows.slice(start, start + PAGE_SIZE)
  }, [filteredRows, page])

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
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* 1. Header — Compact Header (shrink-0) ตามมาตรฐาน SSM111 */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          {/* Left: Breadcrumbs & Program Code & Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href={`/${systemFolder}`}
              className="text-xs text-muted-foreground hover:text-rose-600 transition-colors shrink-0 flex items-center gap-1"
            >
              <span>{systemName}</span>
              <ChevronRight className="h-3 w-3 text-slate-400" />
            </Link>
            <span className="font-mono text-xs font-bold text-foreground tracking-wide shrink-0">
              {programCode}
            </span>
            <div className="h-4 w-px bg-border shrink-0" />
            <h1 className="text-xs font-semibold text-foreground truncate" title={programTitle}>
              {programTitle}
            </h1>
            <Badge
              variant="outline"
              className="font-mono text-[10px] hidden md:inline-flex shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300"
            >
              {as400Table}
            </Badge>
            {isReport ? (
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] shrink-0 h-4 px-1.5">
                PRTF
              </Badge>
            ) : progType === "CLP" ? (
              <Badge className="bg-purple-600 hover:bg-purple-700 text-white text-[9px] shrink-0 h-4 px-1.5">
                CLP
              </Badge>
            ) : progType === "INQUIRY" ? (
              <Badge className="bg-cyan-600 hover:bg-cyan-700 text-white text-[9px] shrink-0 h-4 px-1.5">
                INQUIRY
              </Badge>
            ) : (
              <Badge className="bg-blue-600 hover:bg-blue-700 text-white text-[9px] shrink-0 h-4 px-1.5">
                DSPF
              </Badge>
            )}
          </div>

          {/* Right: Quick search & Refresh */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหาข้อมูลในตาราง..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                className="pl-8 h-7 text-xs w-44 sm:w-56"
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => {
                setLoading(true)
                setTimeout(() => setLoading(false), 300)
              }}
              title="รีเฟรช (F5)"
              disabled={loading}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* 2. แถบสรุปตัวเลขและพิมพ์เขียว AS/400 แบบย่อกระชับ (shrink-0) */}
      <div className="px-4 py-1 bg-muted/20 border-b flex items-center justify-between text-xs shrink-0 flex-wrap gap-2">
        <div className="flex items-center gap-3 text-muted-foreground text-[11px]">
          <span className="flex items-center gap-1">
            <Database className="h-3 w-3 text-rose-500" />
            ตาราง AS/400: <span className="font-mono font-semibold text-foreground">{as400Table}</span>
          </span>
          <span className="hidden sm:inline text-border">|</span>
          <span className="hidden sm:flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            Active & Schema-Ready ({filteredRows.length} รายการ)
          </span>
        </div>

        {totalAmount > 0 && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-muted-foreground">{isReport ? "ยอดรวมในรายงาน:" : "มูลค่ารวมทั้งสิ้น:"}</span>
            <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs">
              {fmtAmt(totalAmount)}
            </span>
            <span className="text-muted-foreground text-[10px]">บาท</span>
          </div>
        )}
      </div>

      {/* 3. เงื่อนไขรายงาน (ถ้าเป็นโปรแกรม PRTF / รายงาน) — shrink-0 */}
      {isReport && (
        <div className="px-4 py-1.5 bg-rose-50/40 dark:bg-rose-950/20 border-b border-rose-100 dark:border-rose-900/30 text-xs shrink-0">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-bold text-slate-800 dark:text-slate-200 text-[11px] flex items-center gap-1">
                <Filter className="h-3.5 w-3.5 text-rose-600" />
                เงื่อนไข:
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground font-medium">จากวันที่:</span>
                <Input
                  value={paramFromDate}
                  onChange={(e) => setParamFromDate(e.target.value)}
                  placeholder="01/01/2026"
                  className="h-6 text-[11px] font-mono w-24 bg-card border-border"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground font-medium">ถึงวันที่:</span>
                <Input
                  value={paramToDate}
                  onChange={(e) => setParamToDate(e.target.value)}
                  placeholder="31/12/2026"
                  className="h-6 text-[11px] font-mono w-24 bg-card border-border"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground font-medium">สาขา:</span>
                <Input
                  value={paramBranch}
                  onChange={(e) => setParamBranch(e.target.value)}
                  className="h-6 text-[11px] w-28 bg-card border-border"
                />
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-muted-foreground font-medium">เรียง:</span>
                <Button
                  size="sm"
                  type="button"
                  variant={paramSortBy === "1" ? "default" : "outline"}
                  className="h-6 text-[10px] px-2 py-0"
                  onClick={() => setParamSortBy("1")}
                >
                  ตามรหัส
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant={paramSortBy === "2" ? "default" : "outline"}
                  className="h-6 text-[10px] px-2 py-0"
                  onClick={() => setParamSortBy("2")}
                >
                  ตามวันที่
                </Button>
              </div>
            </div>
            <Button
              size="sm"
              type="button"
              className="h-6 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1 px-2.5"
              onClick={() => {
                setLoading(true)
                setTimeout(() => setLoading(false), 250)
              }}
            >
              <Search className="h-3 w-3" />
              แสดงรายงาน (F5)
            </Button>
          </div>
        </div>
      )}

      {/* แบนเนอร์พิเศษสำหรับ APM120 (พิมพ์ซ้ำ/ยกเลิก) */}
      {programCode.includes("120") && !isReport && (
        <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800/40 text-xs shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-200 text-[11px]">
            <Ban className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            <span>โหมดพิมพ์ซ้ำและยกเลิกเอกสาร (Reprint / Cancel): เลือกรายการเพื่อดำเนินการ</span>
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="destructive" className="h-6 text-[10px]" onClick={() => alert("ยกเลิกเอกสารเรียบร้อยแล้ว")}>
              <Ban className="h-3 w-3 mr-1" /> ยกเลิกเอกสาร
            </Button>
            <Button size="sm" className="h-6 text-[10px] bg-slate-900 text-white" onClick={handleExportPDF}>
              <Printer className="h-3 w-3 mr-1" /> พิมพ์ใหม่ (PDF)
            </Button>
          </div>
        </div>
      )}

      {/* 4. Subfile Table — flex-1 min-h-0 overflow-auto (Scroll ภายใน) */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="min-w-full">
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10 border-b">
            <TableRow className="border-b hover:bg-transparent">
              <TableHead className="w-7 px-1 text-[10px] text-center"></TableHead>
              {effectiveColumns.map((col) => (
                <TableHead
                  key={col.key}
                  className={cn(
                    "text-[11px] font-semibold py-1.5 px-2",
                    col.align === "right" && "text-right",
                    col.align === "center" && "text-center",
                    col.width
                  )}
                >
                  {col.label}
                  {col.as400Field && (
                    <span className="block text-[9px] font-mono text-muted-foreground font-normal">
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
                <TableCell colSpan={effectiveColumns.length + 1} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลดข้อมูลจาก Schema iszdta...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : filteredRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={effectiveColumns.length + 1} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา{searchQuery ? ` "${searchQuery}"` : ""}
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((row, idx) => {
                const isSelected = selectedRowIndex === (page - 1) * PAGE_SIZE + idx

                return (
                  <TableRow
                    key={row._id || idx}
                    onClick={() => setSelectedRowIndex((page - 1) * PAGE_SIZE + idx)}
                    onDoubleClick={() => {
                      setSelectedRowIndex((page - 1) * PAGE_SIZE + idx)
                      if (!isReport) setDialogOpen(true)
                    }}
                    className={cn(
                      "cursor-pointer text-xs border-b transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40"
                    )}
                  >
                    {/* OPT indicator */}
                    <TableCell className="text-center text-[11px] py-1 px-1 font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>

                    {effectiveColumns.map((col) => {
                      const val = row[col.key]

                      if (col.format === "status") {
                        return (
                          <TableCell key={col.key} className="text-center py-1 px-1.5">
                            <Badge
                              variant={val === "A" ? (isSelected ? "outline" : "active") : "inactive"}
                              className={cn(
                                "text-[9px] px-1 py-0 h-4 font-mono",
                                isSelected ? "border-primary-foreground/40 text-primary-foreground" : ""
                              )}
                            >
                              {val || "A"}
                            </Badge>
                          </TableCell>
                        )
                      }

                      if (col.format === "badge") {
                        return (
                          <TableCell key={col.key} className="py-1 px-2">
                            <Badge variant="outline" className={cn("text-[10px]", isSelected ? "text-primary-foreground border-primary-foreground/40" : "")}>
                              {val || "—"}
                            </Badge>
                          </TableCell>
                        )
                      }

                      if (col.format === "amount") {
                        return (
                          <TableCell
                            key={col.key}
                            className={cn(
                              "font-mono text-right font-semibold py-1 px-2",
                              isSelected ? "text-primary-foreground" : "text-rose-600 dark:text-rose-400"
                            )}
                          >
                            {fmtAmt(val)}
                          </TableCell>
                        )
                      }

                      if (col.format === "number") {
                        return (
                          <TableCell key={col.key} className={cn("font-mono text-right py-1 px-2", isSelected ? "text-primary-foreground" : "")}>
                            {Number(val || 0).toLocaleString()}
                          </TableCell>
                        )
                      }

                      if (col.format === "date") {
                        return (
                          <TableCell key={col.key} className={cn("font-mono py-1 px-2", isSelected ? "text-primary-foreground" : "text-muted-foreground")}>
                            {val || "—"}
                          </TableCell>
                        )
                      }

                      return (
                        <TableCell key={col.key} className={cn("py-1 px-2 truncate max-w-[220px]", isSelected ? "text-primary-foreground" : "")}>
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

      {/* 5. Footer — Function Keys + Pagination (ตรึงติดขอบล่างเสมอ shrink-0) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination Row */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">
            แสดง {paginatedRows.length} จาก {filteredRows.length.toLocaleString()} รายการ
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-5 w-5"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <span className="text-[10px] text-muted-foreground px-1 font-mono">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-5 w-5"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Action Buttons Toolbar — ตาม AS/400 Function Keys (เหมือนรูปภาพที่ 1) */}
        <div className="flex items-center gap-2 px-3 py-2 flex-wrap">
          {!isReport && (
            <Button
              id={`${programCode.toLowerCase()}-add-btn`}
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setDialogOpen(true)}
            >
              <Plus className="h-3 w-3 mr-1" />
              เพิ่มรายการ (F1)
            </Button>
          )}

          {!isReport && (
            <Button
              id={`${programCode.toLowerCase()}-edit-btn`}
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              disabled={selectedRowIndex === null}
              onClick={() => setDialogOpen(true)}
            >
              <Pencil className="h-3 w-3 mr-1" />
              แก้ไข/ดูรายละเอียด (F5)
            </Button>
          )}

          {/* Dual Export (PDF & Excel) */}
          <Button
            variant={isReport ? "default" : "outline"}
            size="sm"
            className={cn("h-7 text-[11px]", isReport && "bg-slate-900 hover:bg-slate-800 text-white")}
            onClick={handleExportPDF}
          >
            <Printer className="h-3 w-3 mr-1" />
            {isReport ? "พิมพ์ / บันทึก PDF (F1)" : "พิมพ์เอกสาร (PDF)"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3 w-3 mr-1 text-emerald-600" />
            ส่งออก Excel (.csv)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px]"
            onClick={() => {
              setLoading(true)
              setTimeout(() => setLoading(false), 300)
            }}
            disabled={loading}
          >
            <RefreshCw className={cn("h-3 w-3 mr-1", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => router.push(`/${systemFolder}`)}
          >
            <ArrowLeft className="h-3 w-3 mr-1" />
            ออก (F3)
          </Button>
        </div>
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
