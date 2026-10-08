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
  Filter,
  Eye,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { GLJournalVoucherModal, GLAccountDetailModal } from "./GLVoucherModals"

export interface GLReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status" | "number" | "percent" | "debit_credit"
  className?: string
}

export interface GLSortTab {
  id: string
  label: string
}

export interface GLReportViewProps {
  programCode: string
  programTitle: string
  as400Source?: string
  endpoint: string
  columns: GLReportColumn[]
  sortTabs?: GLSortTab[]
  defaultSortTab?: string
  showPeriodSelector?: boolean
  showCompanySelector?: boolean
  amountKey?: string
  debitKey?: string
  creditKey?: string
  sortKey?: string
}

const PAGE_SIZE = 10

export function GLReportView({
  programCode,
  programTitle,
  as400Source = "ISZLIB/GLSRC",
  endpoint,
  columns,
  sortTabs = [],
  defaultSortTab = "",
  showPeriodSelector = false,
  showCompanySelector = false,
  amountKey = "amount",
  debitKey = "debit_amount",
  creditKey = "credit_amount",
  sortKey = "account_code",
}: GLReportViewProps) {
  const router = useRouter()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [activeTab, setActiveTab] = useState(defaultSortTab || (sortTabs[0]?.id ?? ""))
  const [period, setPeriod] = useState<number>(1)
  const [companyCode, setCompanyCode] = useState<string>("99")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<number | null>(null)

  // Modals for Row Double Click
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [modalData, setModalData] = useState<any>(null)

  const handleRowDoubleClick = (row: any) => {
    if (!row) return
    setModalData(row)
    const hasDoc = row.doc_no || row.DNOGT1 || row.DNOGMM
    if (
      hasDoc ||
      programCode === "GLR210" ||
      programCode === "GLR220" ||
      programCode === "GLR310" ||
      programCode === "GLR320" ||
      programCode === "GLR410"
    ) {
      setVoucherModalOpen(true)
    } else {
      setAccountModalOpen(true)
    }
  }

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      let url = `${endpoint}${endpoint.includes("?") ? "&" : "?"}limit=500`
      if (showPeriodSelector && period) {
        url += `&period=${period}`
      }
      if (showCompanySelector && companyCode) {
        url += `&company_code=${companyCode}`
      }
      if (activeTab) {
        url += `&sort_by=${activeTab}`
      }
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const items = Array.isArray(json) ? json : json.items || []
      setData(items)
      if (items.length > 0) setSelectedRow(0)
    } catch (err) {
      console.error(`Error loading ${programCode}:`, err)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [endpoint, showPeriodSelector, period, showCompanySelector, companyCode, activeTab, programCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Search filter & AS/400 sorting
  const filteredData = useMemo(() => {
    let result = [...data]
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((row) =>
        Object.values(row).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      )
    }
    // AS/400 natural sort
    if (sortKey) {
      result.sort((a, b) => as400SortCompare(String(a[sortKey] || ""), String(b[sortKey] || "")))
    }
    return result
  }, [data, search, sortKey])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  // Totals
  const totals = useMemo(() => {
    let totAmt = 0
    let totDr = 0
    let totCr = 0
    filteredData.forEach((row) => {
      if (row[amountKey] !== undefined) totAmt += Number(row[amountKey]) || 0
      if (row[debitKey] !== undefined) totDr += Number(row[debitKey]) || 0
      if (row[creditKey] !== undefined) totCr += Number(row[creditKey]) || 0
      if (row.debit_credit === "D") totDr += Number(row[amountKey] || row.amount || 0)
      if (row.debit_credit === "C") totCr += Number(row[amountKey] || row.amount || 0)
    })
    return { totAmt, totDr, totCr }
  }, [filteredData, amountKey, debitKey, creditKey])

  const handleExport = () => {
    if (filteredData.length === 0) return
    exportReportToExcel({
      reportCode: programCode,
      reportTitle: programTitle,
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)",
        ...(showPeriodSelector ? { "งวดที่": String(period) } : {}),
      },
      headers: ["ลำดับ", ...columns.map((c) => c.header)],
      rows: filteredData.map((item, idx) => [
        idx + 1,
        ...columns.map((col) => {
          const val = item[col.key]
          if (col.format === "currency" || col.format === "number") return Number(val) || 0
          return val !== null && val !== undefined ? String(val) : ""
        }),
      ]),
      summary:
        totals.totDr > 0
          ? { "รวมเดบิต": formatCurrency(totals.totDr), "รวมเครดิต": formatCurrency(totals.totCr) }
          : totals.totAmt > 0
          ? { "ยอดรวมทั้งสิ้น": formatCurrency(totals.totAmt) }
          : undefined,
    })
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        window.print()
      } else if (e.key === "F7") {
        e.preventDefault()
        handleExport()
      } else if (e.key === "Enter" && selectedRow !== null) {
        const item = paginatedData[selectedRow % PAGE_SIZE]
        if (item) {
          e.preventDefault()
          handleRowDoubleClick(item)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, handleExport, selectedRow, paginatedData])

  return (
    <div className="flex flex-col h-full space-y-2 text-xs">
      {/* Top Banner */}
      <div className="flex items-center justify-between bg-card border border-border px-3 py-2 rounded-md shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground tracking-tight">
                {programCode} — {programTitle}
              </span>
              <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                {as400Source}
              </Badge>
              <Badge variant="outline" className="font-semibold text-xs text-foreground bg-muted/40 border-border hidden sm:inline-flex">
                99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              ระบบบัญชีแยกประเภททั่วไป (General Ledger) • อ้างอิงพิมพ์เขียว IBM AS/400
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {showPeriodSelector && (
            <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border mr-1">
              <span className="text-[11px] text-muted-foreground">งวด (Period):</span>
              <select
                value={period}
                onChange={(e) => {
                  setPeriod(Number(e.target.value))
                  setPage(1)
                }}
                className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
                  <option key={p} value={p} className="bg-popover text-popover-foreground">
                    งวดที่ {p} (เดือน {p})
                  </option>
                ))}
              </select>
            </div>
          )}

          {showCompanySelector && (
            <div className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded border border-border mr-1">
              <span className="text-[11px] text-muted-foreground">บริษัท:</span>
              <select
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value)
                  setPage(1)
                }}
                className="bg-transparent font-bold font-mono text-xs outline-none cursor-pointer text-foreground"
              >
                <option value="99" className="bg-popover text-popover-foreground">99 - บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)</option>
                <option value="88" className="bg-popover text-popover-foreground">88 - บ.อีซูซุระยอง มินิโชว์รูม จก.</option>
                <option value="77" className="bg-popover text-popover-foreground">77 - บริษัท อีซูซุระยอง จำกัด</option>
                <option value="11" className="bg-popover text-popover-foreground">11 - บริษัท เอ.ที.พร็อพเพอตี้ แลนด์</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Filter / Sort Tabs bar */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="ค้นหาข้อมูลในรายงาน (รหัสบัญชี, ชื่อ, เลขที่เอกสาร, คำอธิบาย)..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-7 text-xs"
            />
          </div>
          {search && (
            <Button variant="ghost" size="sm" onClick={() => setSearch("")} className="h-7 text-xs px-2">
              ล้าง
            </Button>
          )}
        </div>

        {sortTabs.length > 0 && (
          <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded border border-border">
            {sortTabs.map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                variant={activeTab === tab.id ? "default" : "ghost"}
                className={cn(
                  "h-6 text-[11px] px-2.5",
                  activeTab === tab.id && "bg-emerald-600 hover:bg-emerald-700 text-white"
                )}
                onClick={() => {
                  setActiveTab(tab.id)
                  setPage(1)
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto border border-border rounded-md bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
            <TableRow className="h-7 hover:bg-transparent">
              <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
              {columns.map((col, idx) => (
                <TableHead
                  key={idx}
                  style={{ width: col.width }}
                  className={cn(
                    "text-[11px] font-semibold py-1 px-2.5 text-foreground",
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
                <TableCell colSpan={columns.length + 1} className="h-64 text-center text-xs text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                    <span>กำลังโหลดข้อมูลจากฐานข้อมูล iszdta...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length + 1} className="h-64 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลตามเงื่อนไขที่ระบุ
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((row, rIdx) => {
                const globalIdx = (page - 1) * PAGE_SIZE + rIdx
                const isSelected = selectedRow === globalIdx
                return (
                  <TableRow
                    key={rIdx}
                    onClick={() => setSelectedRow(globalIdx)}
                    onDoubleClick={() => handleRowDoubleClick(row)}
                    title="ดับเบิลคลิกเพื่อดูรายละเอียดและสั่งพิมพ์เอกสาร"
                    className={cn(
                      "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                      isSelected
                        ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium"
                        : "hover:bg-muted/40",
                      rIdx % 2 === 1 && !isSelected && "bg-muted/15"
                    )}
                  >
                    <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                      {globalIdx + 1}
                    </TableCell>
                    {columns.map((col, cIdx) => {
                      const val = row[col.key]
                      let displayVal = val

                      if (col.format === "currency") {
                        displayVal = val !== null && val !== undefined ? formatCurrency(Number(val)) : "-"
                      } else if (col.format === "date") {
                        displayVal = val ? String(val) : "-"
                      } else if (col.format === "number") {
                        displayVal = val !== null && val !== undefined ? Number(val).toLocaleString() : "-"
                      } else if (col.format === "badge") {
                        return (
                          <TableCell key={cIdx} className="py-1 px-2.5 text-center">
                            <Badge variant="outline" className="font-mono text-[10px] py-0 px-1.5">
                              {val || "-"}
                            </Badge>
                          </TableCell>
                        )
                      } else if (col.format === "debit_credit") {
                        return (
                          <TableCell key={cIdx} className="py-1 px-2.5 text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-mono font-bold text-[10px] py-0 px-1.5",
                                val === "D"
                                  ? "text-emerald-600 bg-emerald-500/10 border-emerald-500/30"
                                  : "text-indigo-600 bg-indigo-500/10 border-indigo-500/30"
                              )}
                            >
                              {val || "-"}
                            </Badge>
                          </TableCell>
                        )
                      }

                      const isPrimaryCode = col.key === "account_code" || col.key === "doc_no" || col.key === "prefix_code"

                      return (
                        <TableCell
                          key={cIdx}
                          className={cn(
                            "py-1 px-2.5 truncate max-w-[260px]",
                            col.align === "right" && "text-right font-mono",
                            col.align === "center" && "text-center",
                            isPrimaryCode && "font-mono font-bold text-red-700 dark:text-red-400"
                          )}
                        >
                          {displayVal ?? "-"}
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

      {/* Footer — Pinned Action Bar & Pagination (SSM111 / AGENTS.md Gold Standard) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination & Totals Row */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="text-muted-foreground">
              ทั้งหมด: <strong className="text-foreground font-mono">{filteredData.length.toLocaleString()}</strong> รายการ
            </span>
            {totals.totDr > 0 && (
              <span className="text-muted-foreground">
                รวมเดบิต (Dr): <strong className="text-emerald-600 font-mono font-bold">฿{formatCurrency(totals.totDr)}</strong>
              </span>
            )}
            {totals.totCr > 0 && (
              <span className="text-muted-foreground">
                รวมเครดิต (Cr): <strong className="text-indigo-600 font-mono font-bold">฿{formatCurrency(totals.totCr)}</strong>
              </span>
            )}
            {totals.totAmt > 0 && totals.totDr === 0 && totals.totCr === 0 && (
              <span className="text-muted-foreground">
                ยอดเงินรวม: <strong className="text-foreground font-mono font-bold">฿{formatCurrency(totals.totAmt)}</strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Function Keys Row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button variant="outline" size="sm" onClick={fetchData} className="h-7 text-[11px] px-2.5">
            <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="h-7 text-[11px] px-2.5 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="mr-1 h-3.5 w-3.5" /> ส่งออก Excel (F7)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const item = paginatedData[selectedRow !== null ? selectedRow % PAGE_SIZE : 0]
              if (item) handleRowDoubleClick(item)
            }}
            className="h-7 text-[11px] px-2.5 text-slate-800 dark:text-slate-200 border-slate-300 hover:bg-slate-50"
          >
            <Eye className="mr-1 h-3.5 w-3.5 text-emerald-600" /> ดูรายละเอียด (Enter)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-7 text-[11px] px-2.5 text-blue-700 dark:text-blue-400 border-blue-500/30 hover:bg-blue-50"
          >
            <Printer className="mr-1 h-3 w-3" /> พิมพ์รายงาน (F6)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => router.push("/gl")}
          >
            <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
          </Button>
        </div>
      </div>

      {/* Detail / Voucher Modals */}
      <GLJournalVoucherModal
        open={voucherModalOpen}
        onOpenChange={setVoucherModalOpen}
        voucherData={modalData}
        programCode={programCode}
      />

      <GLAccountDetailModal
        open={accountModalOpen}
        onOpenChange={setAccountModalOpen}
        accountData={modalData}
        programCode={programCode}
      />
    </div>
  )
}
