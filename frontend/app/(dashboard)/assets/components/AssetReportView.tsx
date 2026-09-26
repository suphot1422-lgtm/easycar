"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Layers,
  Filter,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

export interface AssetReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status" | "number" | "percent"
  className?: string
}

export interface AssetReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: AssetReportColumn[]
  showCompanySelector?: boolean
  showGroupSelector?: boolean
  showPeriodSelector?: boolean
  amountKey?: string
  sortKey?: string
}

const PAGE_SIZE = 15

const ASSET_GROUPS = [
  { id: "", label: "ทุกหมวดทรัพย์สิน (All)" },
  { id: "21", label: "21 - สิ่งปลูกสร้างและอาคาร" },
  { id: "23", label: "23 - เครื่องมือและเครื่องจักร" },
  { id: "24", label: "24 - เครื่องตกแต่งและติดตั้ง" },
  { id: "25", label: "25 - ยานพาหนะ" },
  { id: "32", label: "32 - สินทรัพย์ระหว่างก่อสร้าง" },
]

export function AssetReportView({
  programCode,
  programTitle,
  as400Source = "ISZLIB/GLSRC",
  endpoint,
  columns,
  showCompanySelector = true,
  showGroupSelector = true,
  showPeriodSelector = false,
  amountKey = "cost",
  sortKey = "asset_code",
}: AssetReportViewProps) {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [groupCode, setGroupCode] = useState("")
  const [companyCode, setCompanyCode] = useState("77")
  const [period, setPeriod] = useState(1)
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}limit=500`
      if (showCompanySelector && companyCode) {
        url += `&company_code=${companyCode}`
      }
      if (showGroupSelector && groupCode) {
        url += `&group_code=${groupCode}`
      }
      if (showPeriodSelector && period) {
        url += `&period=${period}`
      }

      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = json.items || json.data || []
      setData(items)
      if (items.length > 0 && selectedRow === null) {
        setSelectedRow(0)
      }
    } catch (err) {
      console.error(`Error loading ${programCode} data:`, err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, companyCode, groupCode, period, showCompanySelector, showGroupSelector, showPeriodSelector, programCode, selectedRow])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filter and sort
  const filteredData = useMemo(() => {
    let result = [...data]

    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((row) =>
        Object.values(row).some((val) =>
          String(val || "").toLowerCase().includes(q)
        )
      )
    }

    if (sortKey) {
      result.sort((a, b) => {
        const valA = String(a[sortKey] ?? "")
        const valB = String(b[sortKey] ?? "")
        return as400SortCompare(valA, valB)
      })
    }

    return result
  }, [data, search, sortKey])

  // Total pages
  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedData = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, currentPage])

  // Aggregate totals
  const totalAmount = useMemo(() => {
    if (!amountKey) return 0
    return filteredData.reduce((acc, row) => acc + (Number(row[amountKey]) || 0), 0)
  }, [filteredData, amountKey])

  const handleExportExcel = () => {
    if (filteredData.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "บริษัท": companyCode,
        ...(showGroupSelector && groupCode ? { "หมวด": groupCode } : {}),
        ...(showPeriodSelector ? { "งวดที่": String(period) } : {}),
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: filteredData.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency" || col.format === "number" || col.format === "percent") {
            return Number(val) || 0
          }
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: totalAmount !== 0 ? { "ยอดรวมทั้งสิ้น": formatCurrency(totalAmount) } : undefined,
    })
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ── Top AS/400 Header Bar ── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-slate-300 hover:text-white hover:bg-slate-800 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" />
            กลับไปหน้าหลัก
          </Button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded text-xs">
              {programCode}
            </span>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100">
              {programTitle}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className="border-slate-700 text-slate-300 font-mono text-[11px] bg-slate-800/50"
          >
            {as400Source}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/assets")}
            className="h-7 px-2 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 text-xs"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            F3=ออก
          </Button>
        </div>
      </header>

      {/* ── Action / Filter Toolbar ── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Company Selector */}
          {showCompanySelector && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">บริษัท:</span>
              <select
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value)
                  setPage(1)
                }}
                className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
              >
                <option value="77">77 - บริษัท สยามนิสสันเซลส์ จำกัด</option>
                <option value="99">99 - บจก. พรีเมียร์มอเตอร์ส</option>
              </select>
            </div>
          )}

          {/* Group Selector */}
          {showGroupSelector && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">หมวด:</span>
              <select
                value={groupCode}
                onChange={(e) => {
                  setGroupCode(e.target.value)
                  setPage(1)
                }}
                className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-rose-500 max-w-[220px]"
              >
                {ASSET_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Period Selector */}
          {showPeriodSelector && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">งวดบัญชี:</span>
              <select
                value={period}
                onChange={(e) => {
                  setPeriod(Number(e.target.value))
                  setPage(1)
                }}
                className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    งวดที่ {m} ({m.toString().padStart(2, "0")}/26)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Search Box */}
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหารหัส, ชื่อทรัพย์สิน, บาร์โค้ด..."
              className="h-7 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 focus-visible:ring-rose-500"
            />
          </div>
        </div>

        {/* Buttons: Refresh, Excel, Print */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-7 px-2.5 text-xs border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1 text-slate-600", loading && "animate-spin")} />
            รีเฟรช
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={filteredData.length === 0}
            className="h-7 px-2.5 text-xs border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1" />
            Excel
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-7 px-2.5 text-xs border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-600" />
            พิมพ์
          </Button>
        </div>
      </div>

      {/* ── Table Content ── */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <Table>
          <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 sticky top-0 z-10 shadow-xs backdrop-blur-xs">
            <TableRow className="border-b border-slate-200 dark:border-slate-700 h-8">
              <TableHead className="w-10 text-center text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2">
                #
              </TableHead>
              {columns.map((col) => (
                <TableHead
                  key={col.key}
                  style={{ width: col.width }}
                  className={cn(
                    "text-[11px] font-bold text-slate-700 dark:text-slate-300 py-1 px-2.5",
                    col.align === "right" && "text-right",
                    col.align === "center" && "text-center",
                    col.className
                  )}
                >
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 1}
                  className="h-48 text-center text-xs text-slate-500"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                    <span>กำลังโหลดข้อมูลทรัพย์สินจาก AS/400 (BIKAS1)...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : pagedData.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 1}
                  className="h-48 text-center text-xs text-slate-500"
                >
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <Layers className="h-8 w-8 text-slate-300 dark:text-slate-700" />
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      ไม่พบข้อมูลทรัพย์สินตามเงื่อนไขที่เลือก
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              pagedData.map((row, idx) => {
                const rowIndex = (currentPage - 1) * PAGE_SIZE + idx
                const isSelected = selectedRow === rowIndex
                return (
                  <TableRow
                    key={row.asset_code || row.doc_no || idx}
                    onClick={() => setSelectedRow(rowIndex)}
                    className={cn(
                      "h-8 border-b border-slate-100 dark:border-slate-800/80 cursor-pointer transition-colors text-xs hover:bg-rose-50/40 dark:hover:bg-rose-950/20",
                      isSelected && "bg-rose-50/80 dark:bg-rose-950/40 font-medium"
                    )}
                  >
                    <TableCell className="text-center font-mono text-[10px] text-slate-400 py-1 px-2">
                      {rowIndex + 1}
                    </TableCell>
                    {columns.map((col) => {
                      const val = row[col.key]
                      return (
                        <TableCell
                          key={col.key}
                          className={cn(
                            "py-1 px-2.5",
                            col.align === "right" && "text-right font-mono",
                            col.align === "center" && "text-center",
                            col.key === "asset_code" && "font-mono font-bold text-red-700 dark:text-red-400",
                            col.className
                          )}
                        >
                          {col.format === "currency" ? (
                            typeof val === "number" ? formatCurrency(val) : "-"
                          ) : col.format === "percent" ? (
                            typeof val === "number" ? `${val.toFixed(2)}%` : "-"
                          ) : col.format === "badge" ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] px-1.5 py-0",
                                String(val).includes("กำไร") && "bg-emerald-50 text-emerald-700 border-emerald-300",
                                String(val).includes("ขาดทุน") && "bg-rose-50 text-rose-700 border-rose-300"
                              )}
                            >
                              {val}
                            </Badge>
                          ) : col.format === "status" ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] px-1.5 py-0 font-mono",
                                val === "A" && "bg-emerald-50 text-emerald-700 border-emerald-300",
                                val === "I" && "bg-slate-100 text-slate-600 border-slate-300",
                                val === "D" && "bg-rose-50 text-rose-700 border-rose-300",
                                val === "S" && "bg-blue-50 text-blue-700 border-blue-300"
                              )}
                            >
                              {val === "A" ? "ใช้งานปกติ" : val === "D" ? "ตัดชำรุด" : val === "S" ? "จำหน่ายแล้ว" : val}
                            </Badge>
                          ) : (
                            val ?? "-"
                          )}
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

      {/* ── Sticky Bottom Footer Bar ── */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 flex items-center justify-between text-xs shadow-xs">
        <div className="flex items-center gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            แสดง{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {filteredData.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0}
            </span>{" "}
            -{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {Math.min(currentPage * PAGE_SIZE, filteredData.length)}
            </span>{" "}
            จากทั้งหมด{" "}
            <span className="font-semibold text-rose-600 dark:text-rose-400 font-mono">
              {filteredData.length.toLocaleString()}
            </span>{" "}
            รายการ
          </span>

          {amountKey && totalAmount > 0 && (
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
              <span className="text-slate-500 font-medium">ยอดรวม:</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                ฿{formatCurrency(totalAmount)}
              </span>
            </div>
          )}
        </div>

        {/* Pagination controls */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1 || loading}
            className="h-7 w-7 p-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <span className="px-2 text-xs font-mono font-medium text-slate-700 dark:text-slate-300">
            หน้า {currentPage} / {totalPages}
          </span>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages || loading}
            className="h-7 w-7 p-0"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </footer>
    </div>
  )
}
