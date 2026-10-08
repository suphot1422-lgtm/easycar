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
  Eye,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { SalVoucherModal } from "./SalLookupModals"

export interface SalReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status" | "number" | "percent"
  className?: string
}

export interface SalSortTab {
  id: string
  label: string
}

export interface SalReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: SalReportColumn[]
  sortTabs?: SalSortTab[]
  defaultSortTab?: string
  amountKey?: string
  sortKey?: string
  defaultSortBy?: string
}

const PAGE_SIZE = 10

export function SalReportView({
  programCode,
  programTitle,
  as400Source,
  endpoint,
  columns,
  sortTabs,
  defaultSortTab,
  amountKey = "sales_amount",
  sortKey = "doc_no",
}: SalReportViewProps) {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [activeSortTab, setActiveSortTab] = useState<string>(
    defaultSortTab || (sortTabs && sortTabs.length > 0 ? sortTabs[0].id : "")
  )
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Voucher detail modal state
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<any>(null)

  const handleOpenVoucher = (row: any) => {
    if (!row) return
    setSelectedVoucher(row)
    setVoucherModalOpen(true)
  }

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (fromDate.trim()) q.set("from_date", fromDate.trim())
      if (toDate.trim()) q.set("to_date", toDate.trim())
      if (activeSortTab) q.set("sort_by", activeSortTab)
      q.set("limit", "500")

      const res = await fetch(`${endpoint}?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP error " + res.status)
      const data = await res.json()
      const list = data.items || data || []
      setItems(list)
    } catch (err) {
      console.error(`Error loading ${programCode}:`, err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, search, fromDate, toDate, activeSortTab, programCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // AS/400 EBCDIC Natural Sorting (letters before numbers)
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const valA = String(a[sortKey] || "")
      const valB = String(b[sortKey] || "")
      return as400SortCompare(valA, valB)
    })
  }, [items, sortKey])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Sum total amount
  const totalAmountSum = useMemo(() => {
    return items.reduce((acc, curr) => acc + (Number(curr[amountKey]) || 0), 0)
  }, [items, amountKey])

  // Keyboard Shortcuts: Enter to view voucher, F5 refresh, F3 exit
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (voucherModalOpen) return
      if (e.key === "Enter") {
        if (selectedRowIndex !== null && paginatedItems.length > 0) {
          const localIdx = selectedRowIndex - (page - 1) * PAGE_SIZE
          if (localIdx >= 0 && localIdx < paginatedItems.length) {
            e.preventDefault()
            handleOpenVoucher(paginatedItems[localIdx])
          }
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/sales-analysis")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [voucherModalOpen, selectedRowIndex, page, paginatedItems, fetchData, router])

  // Export to Excel
  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: { "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)", ...(activeSortTab ? { "เรียงตาม": activeSortTab } : {}) },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: sortedItems.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary: totalAmountSum > 0 ? { "ยอดรวมทั้งสิ้น": formatCurrency(totalAmountSum) } : undefined,
    })
  }

  // Print
  const handlePrint = () => {
    window.print()
  }

  const renderCellContent = (item: any, col: SalReportColumn) => {
    const val = item[col.key]

    if (col.format === "currency") {
      const num = Number(val) || 0
      return (
        <span className={cn("font-mono", num < 0 && "text-red-600 dark:text-red-400 font-semibold")}>
          {formatCurrency(num)}
        </span>
      )
    }

    if (col.format === "percent") {
      return <span className="font-mono text-emerald-600 font-medium">{String(val || "0.00%")}</span>
    }

    if (col.format === "number") {
      return <span className="font-mono">{Number(val || 0).toLocaleString()}</span>
    }

    if (col.format === "date") {
      return <span className="font-mono text-slate-700 dark:text-slate-300">{val || "-"}</span>
    }

    if (col.format === "badge") {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0.2 bg-blue-50 text-blue-700 border-blue-200">
          {val || "-"}
        </Badge>
      )
    }

    if (col.format === "status") {
      const isGood = val === "Active" || val === "ปกติ" || val === "ไม่มีหนี้ค้าง" || val === "บรรลุเป้า"
      return (
        <Badge
          variant="outline"
          className={cn(
            "text-[10px] px-1.5 py-0.2 font-normal",
            isGood
              ? "bg-emerald-50 text-emerald-700 border-emerald-300"
              : "bg-red-50 text-red-700 border-red-300"
          )}
        >
          {val || "-"}
        </Badge>
      )
    }

    const isCode =
      col.key.includes("code") ||
      col.key.includes("doc_no") ||
      col.key.includes("serial_no") ||
      col.key.includes("chassis_no")

    return (
      <span
        className={cn(
          isCode && "font-mono font-bold text-red-700 dark:text-red-400",
          col.className
        )}
      >
        {val !== null && val !== undefined ? String(val) : "-"}
      </span>
    )
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      {/* ── 1. Top Bar / Program Title ── */}
      <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.push("/sales-analysis")}
            className="h-7 px-2 text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            <span className="text-xs">กลับหน้าหลัก</span>
          </Button>
          <span className="font-mono text-xs font-bold px-1.5 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded border border-blue-200 dark:border-blue-800">
            {programCode}
          </span>
          <span className="text-xs text-slate-400">|</span>
          <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {programTitle}
          </h1>
          <Badge variant="outline" className="font-mono text-[11px] bg-slate-100 text-slate-800 border-slate-300 ml-1 hidden md:inline-flex">
            99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
          </Badge>
          {as400Source && (
            <span className="text-[10px] text-slate-400 font-mono hidden lg:inline">
              ({as400Source})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-7 text-xs border-slate-300 px-2"
          >
            <RefreshCw className={cn("w-3 h-3 mr-1", loading && "animate-spin")} />
            <span>รีเฟรช (F5)</span>
          </Button>
        </div>
      </div>

      {/* ── 2. Sort Tabs (AS/400 Sub-file View) ── */}
      {sortTabs && sortTabs.length > 0 && (
        <div className="flex items-center gap-1 px-4 pt-2 bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <span className="text-xs font-semibold text-slate-500 mr-2">การจัดเรียง:</span>
          {sortTabs.map((tab) => {
            const isActive = activeSortTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveSortTab(tab.id)
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-t border-t border-x transition-colors",
                  isActive
                    ? "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-400 border-b-white dark:border-b-slate-900 -mb-px z-10 font-bold"
                    : "bg-slate-200/60 dark:bg-slate-800/40 border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      )}

      {/* ── 3. Filters Bar ── */}
      <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหารหัส, ชื่อสินค้า, ลูกค้า, เลขที่เอกสาร..."
              className="h-7 text-xs pl-7 bg-white dark:bg-slate-800 border-slate-300"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">จากวันที่:</span>
            <AS400DatePicker
              value={fromDate}
              onChange={(v) => {
                setFromDate(v)
                setPage(1)
              }}
              className="h-7 w-28 text-xs font-mono"
            />
            <span className="text-slate-400 font-bold">-</span>
            <span className="text-slate-500 font-medium">ถึงวันที่:</span>
            <AS400DatePicker
              value={toDate}
              onChange={(v) => {
                setToDate(v)
                setPage(1)
              }}
              className="h-7 w-28 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {/* ── 4. Main Data Table ── */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900">
        <Table>
          <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800/90 z-10 shadow-sm">
            <TableRow className="h-8">
              <TableHead className="w-10 text-center text-xs font-bold text-slate-700 dark:text-slate-300">
                #
              </TableHead>
              {columns.map((col) => (
                <TableHead
                  key={col.key}
                  style={col.width ? { width: col.width } : undefined}
                  className={cn(
                    "text-xs font-bold text-slate-700 dark:text-slate-300 py-1",
                    col.align === "right" && "text-right",
                    col.align === "center" && "text-center",
                    col.align === "left" && "text-left"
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
                  className="text-center py-12 text-xs text-slate-400"
                >
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                  กำลังโหลดข้อมูลจากฐานข้อมูล AS/400 (iszdta)...
                </TableCell>
              </TableRow>
            ) : paginatedItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 1}
                  className="text-center py-12 text-xs text-slate-400"
                >
                  ไม่พบข้อมูลตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              paginatedItems.map((item, idx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + idx
                const isSelected = selectedRowIndex === globalIdx
                return (
                  <TableRow
                    key={idx}
                    onClick={() => setSelectedRowIndex(globalIdx)}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      setSelectedRowIndex(globalIdx)
                      handleOpenVoucher(item)
                    }}
                    title="ดับเบิลคลิก หรือกด Enter เพื่อดูรายละเอียดและพิมพ์เอกสาร"
                    className={cn(
                      "h-8 py-1 cursor-pointer transition-colors border-b border-slate-200 dark:border-slate-800 text-xs",
                      isSelected
                        ? "bg-blue-50/90 dark:bg-blue-950/60 font-medium"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <TableCell className="text-center text-slate-400 py-1">
                      {globalIdx + 1}
                    </TableCell>
                    {columns.map((col) => (
                      <TableCell
                        key={col.key}
                        className={cn(
                          "py-1",
                          col.align === "right" && "text-right",
                          col.align === "center" && "text-center",
                          col.align === "left" && "text-left"
                        )}
                      >
                        {renderCellContent(item, col)}
                      </TableCell>
                    ))}
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ── 5. Single-Line Sticky Footer (APM120 Gold Standard) ── */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-300 dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs shrink-0 z-20">
        <div className="flex items-center gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100 font-mono">{items.length}</strong> รายการ
          </span>
          {totalAmountSum > 0 && (
            <span className="text-slate-600 dark:text-slate-400">
              ยอดรวม:{" "}
              <strong className="text-blue-700 dark:text-blue-400 font-mono text-sm">
                {formatCurrency(totalAmountSum)}
              </strong>{" "}
              บาท
            </span>
          )}
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-6 w-6 p-0 border-slate-300"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="font-mono text-slate-700 dark:text-slate-300 px-1 text-xs">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-6 w-6 p-0 border-slate-300"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (selectedRowIndex !== null) {
                const localIdx = selectedRowIndex - (page - 1) * PAGE_SIZE
                if (localIdx >= 0 && localIdx < paginatedItems.length) {
                  handleOpenVoucher(paginatedItems[localIdx])
                  return
                }
              }
              if (paginatedItems.length > 0) {
                handleOpenVoucher(paginatedItems[0])
              }
            }}
            className="h-7 text-xs border-blue-300 text-blue-700 hover:bg-blue-50 flex items-center gap-1"
          >
            <Eye className="w-3.5 h-3.5 text-blue-600" />
            <span>ดูรายละเอียด (Enter)</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-7 text-xs border-slate-300 flex items-center gap-1"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>พิมพ์รายงาน</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 text-xs border-slate-300 flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>ส่งออก Excel (.xlsx)</span>
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => router.push("/sales-analysis")}
            className="h-7 text-xs bg-slate-800 hover:bg-slate-900 text-white flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </Button>
        </div>
      </div>

      {/* Detail / Voucher Modal with Isolated Print Engine */}
      <SalVoucherModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        data={selectedVoucher}
        programCode={programCode}
      />
    </div>
  )
}
