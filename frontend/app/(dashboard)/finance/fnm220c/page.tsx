"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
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
  Plus,
  RefreshCw,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  Printer,
  FileSpreadsheet,
  AlertCircle,
  PieChart,
  X,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { printElement } from "@/lib/print-utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { OrgLookupModal, OrgLookupItem } from "../components/OrgLookupModal"
import { AdjustReclassModal } from "./AdjustReclassModal"
import { DistributeModal } from "./DistributeModal"
import { WorkingPaperRow, WorkingPaperTotals } from "./types"

interface CompanyItem {
  code: string
  name: string
}

const PAGE_SIZE = 10

export default function FNM220CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [year, setYear] = useState("26")
  const [period, setPeriod] = useState<number>(1)
  const [prefixFilter, setPrefixFilter] = useState("")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [data, setData] = useState<WorkingPaperRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totals, setTotals] = useState<WorkingPaperTotals>({ debit: 0, credit: 0 })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number>(0)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [distOpen, setDistOpen] = useState(false)
  const [selectedRowForModal, setSelectedRowForModal] = useState<WorkingPaperRow | null>(null)
  const [orgLookupOpen, setOrgLookupOpen] = useState(false)

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const res = await fetch("/api/v1/finance/companies")
        if (res.ok) {
          const list = await res.json()
          if (Array.isArray(list) && list.length > 0) setCompanies(list)
        }
      } catch {
        // ignore
      }
    }
    loadCompanies()
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 200)
    return () => clearTimeout(t)
  }, [search])

  const buildQueryParams = useCallback(
    (limitVal: number, offsetVal: number) => {
      const params = new URLSearchParams({
        company_code: companyCode,
        period: String(period),
        limit: String(limitVal),
        offset: String(offsetVal),
      })
      const yrNum = parseInt(year, 10)
      if (!isNaN(yrNum)) params.set("year", String(yrNum))
      if (prefixFilter.trim()) params.set("prefix_code", prefixFilter.trim().replace(/-/g, ""))
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim())
      return params
    },
    [companyCode, year, period, prefixFilter, debouncedSearch]
  )

  const fetchData = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const params = buildQueryParams(PAGE_SIZE, (page - 1) * PAGE_SIZE)
      const res = await fetch(`/api/v1/finance/working-paper?${params.toString()}`)
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถโหลดข้อมูลกระดาษทำการได้")
      }
      const json = await res.json()
      const items = json.items || []
      setData(items)
      setTotalCount(Number(json.total ?? items.length))
      setTotals(json.totals || { debit: 0, credit: 0 })
      setSelectedIdx(0)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setData([])
      setTotalCount(0)
      setTotals({ debit: 0, credit: 0 })
    } finally {
      setLoading(false)
    }
  }, [buildQueryParams, page])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredData = data
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedData = data

  const showSuccess = (text: string) => {
    setSuccessMsg(text)
    setTimeout(() => setSuccessMsg(null), 3500)
  }

  const handleOpenAdjust = useCallback((row?: WorkingPaperRow) => {
    setSelectedRowForModal(row || null)
    setAdjustOpen(true)
  }, [])

  const handleOpenDistribute = useCallback((row?: WorkingPaperRow) => {
    setSelectedRowForModal(row || null)
    setDistOpen(true)
  }, [])

  const handlePrint = useCallback(() => {
    printElement("working-paper-printable-area", "กระดาษทำการปรับปรุงงบทดลอง")
  }, [])

  const handleExportExcel = useCallback(async () => {
    if (totalCount === 0) return
    let exportRows: WorkingPaperRow[] = data
    try {
      const params = buildQueryParams(10000, 0)
      const res = await fetch(`/api/v1/finance/working-paper?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (Array.isArray(json?.items)) exportRows = json.items
      }
    } catch {
      // fallback to current page rows
    }
    if (exportRows.length === 0) return
    exportReportToExcel({
      reportCode: "กระดาษทำการปรับปรุงงบทดลอง",
      reportTitle: "กระดาษทำการปรับปรุงงบทดลอง",
      params: {
        "บริษัท": companyCode,
        "ปีบัญชี": year,
        "งวดที่": String(period),
        "หน่วยงาน": prefixFilter || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "รหัสบัญชี",
        "ชื่อบัญชี",
        "รหัสหน่วยงาน",
        "ชื่อหน่วยงาน",
        "ยอดยกมาต้นปี",
        "ยอดงวดปัจจุบัน",
        "เดบิต",
        "เครดิต",
      ],
      rows: exportRows.map((r, idx) => [
        idx + 1,
        r.account_code,
        r.account_name,
        r.prefix_formatted,
        r.org_name,
        r.bf_balance,
        r.cur_balance,
        r.debit,
        r.credit,
      ]),
    })
  }, [totalCount, data, buildQueryParams, companyCode, year, period, prefixFilter])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (adjustOpen || distOpen || orgLookupOpen) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdjust(paginatedData[selectedIdx])
      } else if (e.key === "F2") {
        e.preventDefault()
        handleOpenDistribute(paginatedData[selectedIdx])
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrint()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    router,
    adjustOpen,
    distOpen,
    orgLookupOpen,
    paginatedData,
    selectedIdx,
    handleOpenAdjust,
    handleOpenDistribute,
    fetchData,
    handlePrint,
  ])

  const handleSelectOrg = (org: OrgLookupItem) => {
    setPrefixFilter((org.prefix_code || "").slice(0, 6))
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header (Zero Action Buttons) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              บันทึกปรับปรุงโอนย้ายบัญชีแบบสมดุลเดบิต-เครดิต หรือปันส่วนยอดตามสูตรอัตราส่วน
            </p>
          </div>
          <div className="flex items-center gap-2">
            {successMsg && (
              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                {successMsg}
              </Badge>
            )}
            <div className="hidden md:flex items-center gap-3 text-xs font-mono bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded border border-slate-200 dark:border-slate-700">
              <span>
                รวมเดบิต: <strong className="text-blue-700">{formatCurrency(totals.debit || 0)}</strong>
              </span>
              <span>
                รวมเครดิต: <strong className="text-purple-700">{formatCurrency(totals.credit || 0)}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Horizontal Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-medium"
            >
              {companies.length === 0 ? (
                <option value="99">99 — บริษัท ระยองอีซูซุเซลส์ จำกัด</option>
              ) : (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ปีบัญชี</label>
            <Input
              value={year}
              onChange={(e) => {
                setYear(e.target.value.replace(/\D/g, "").slice(0, 2))
                setPage(1)
              }}
              maxLength={2}
              className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">งวด</label>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(Number(e.target.value))
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white font-mono font-semibold"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {String(m).padStart(2, "0")}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">หน่วยงาน</label>
            <Input
              value={prefixFilter}
              onChange={(e) => setPrefixFilter(e.target.value)}
              placeholder="ทั้งหมด"
              className="h-7 flex-1 min-w-0 text-xs font-mono"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => setOrgLookupOpen(true)}
              className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
            </Button>
            {prefixFilter && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrefixFilter("")}
                className="h-7 px-1.5 text-xs shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="รหัส / ชื่อบัญชี..."
                className="h-7 pl-8 text-xs bg-white"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Table & Pagination */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 shrink-0">
          <span>รายการบัญชีในกระดาษทำการ (ดับเบิลคลิกที่แถวเพื่อปรับปรุงโอนย้ายยอด)</span>
          <span className="font-mono">ทั้งหมด {totalCount.toLocaleString()} รายการ</span>
        </div>

        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-auto shadow-sm">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-28 text-[11px] font-bold text-slate-700 py-1">รหัสบัญชี</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 py-1">ชื่อบัญชี</TableHead>
                <TableHead className="w-40 text-[11px] font-bold text-slate-700 py-1">หน่วยงาน</TableHead>
                <TableHead className="w-28 text-right text-[11px] font-bold text-slate-700 py-1">ยอดยกมาต้นปี</TableHead>
                <TableHead className="w-28 text-right text-[11px] font-bold text-slate-700 py-1">ยอดงวดปัจจุบัน</TableHead>
                <TableHead className="w-28 text-right text-[11px] font-bold text-blue-700 py-1">เดบิต</TableHead>
                <TableHead className="w-28 text-right text-[11px] font-bold text-purple-700 py-1">เครดิต</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลกระดาษทำการ...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลกระดาษทำการ กรุณาคัดลอกงบทดลองเข้ากระดาษทำการก่อน
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((row, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={`${row.account_code}-${row.prefix_code}-${idx}`}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => handleOpenAdjust(row)}
                      className={`h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors ${
                        isSelected
                          ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                          : "hover:bg-slate-50 dark:hover:bg-slate-900"
                      }`}
                    >
                      <TableCell className="font-mono font-bold text-red-700 py-1 whitespace-nowrap">{row.account_code}</TableCell>
                      <TableCell className="py-1 text-slate-800 dark:text-slate-200 truncate max-w-[220px]">
                        {row.account_name}
                      </TableCell>
                      <TableCell className="py-1 text-slate-600 truncate max-w-[160px]">
                        <span className="font-mono text-[11px] font-semibold mr-1">{row.prefix_formatted}</span>
                        <span className="text-[10px] text-slate-500">{row.org_name}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono py-1 text-slate-600">
                        {formatCurrency(row.bf_balance)}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1 font-semibold text-slate-800">
                        {formatCurrency(row.cur_balance)}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1 text-blue-700 font-semibold">
                        {row.debit > 0 ? formatCurrency(row.debit) : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1 text-purple-700 font-semibold">
                        {row.credit > 0 ? formatCurrency(row.credit) : "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <span>
            แสดง {totalCount === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} ถึง{" "}
            {Math.min(safePage * PAGE_SIZE, totalCount)} จากทั้งหมด {totalCount.toLocaleString()} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1))
                setSelectedIdx(0)
              }}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> ก่อนหน้า
            </Button>
            <span className="font-mono text-[11px] px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1))
                setSelectedIdx(0)
              }}
              className="h-7 px-2 text-xs"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Hidden Printable Area */}
      <div id="working-paper-printable-area" className="hidden">
        <div style={{ marginBottom: "10px" }}>
          <h2 style={{ fontSize: "15px", fontWeight: "bold", margin: 0 }}>
            กระดาษทำการปรับปรุงงบทดลอง — บริษัท {companyCode} ปี {year} งวด {period}
          </h2>
          <p style={{ fontSize: "11px", margin: "2px 0" }}>
            รวมเดบิต {formatCurrency(totals.debit || 0)} | รวมเครดิต {formatCurrency(totals.credit || 0)}
          </p>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10px" }}>
          <thead>
            <tr style={{ backgroundColor: "#f1f5f9", borderBottom: "1px solid #94a3b8" }}>
              <th style={{ padding: "4px", textAlign: "left", border: "1px solid #cbd5e1" }}>รหัสบัญชี</th>
              <th style={{ padding: "4px", textAlign: "left", border: "1px solid #cbd5e1" }}>ชื่อบัญชี</th>
              <th style={{ padding: "4px", textAlign: "left", border: "1px solid #cbd5e1" }}>หน่วยงาน</th>
              <th style={{ padding: "4px", textAlign: "right", border: "1px solid #cbd5e1" }}>ยอดยกมา</th>
              <th style={{ padding: "4px", textAlign: "right", border: "1px solid #cbd5e1" }}>เดบิต</th>
              <th style={{ padding: "4px", textAlign: "right", border: "1px solid #cbd5e1" }}>เครดิต</th>
            </tr>
          </thead>
          <tbody>
            {filteredData.map((r, i) => (
              <tr key={i}>
                <td style={{ padding: "3px 4px", border: "1px solid #e2e8f0" }}>{r.account_code}</td>
                <td style={{ padding: "3px 4px", border: "1px solid #e2e8f0" }}>{r.account_name}</td>
                <td style={{ padding: "3px 4px", border: "1px solid #e2e8f0" }}>{r.prefix_formatted}</td>
                <td style={{ padding: "3px 4px", textAlign: "right", border: "1px solid #e2e8f0" }}>{formatCurrency(r.bf_balance)}</td>
                <td style={{ padding: "3px 4px", textAlign: "right", border: "1px solid #e2e8f0" }}>{r.debit > 0 ? formatCurrency(r.debit) : "-"}</td>
                <td style={{ padding: "3px 4px", textAlign: "right", border: "1px solid #e2e8f0" }}>{r.credit > 0 ? formatCurrency(r.credit) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={() => handleOpenAdjust(paginatedData[selectedIdx])}
            className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            ปรับปรุง/โอนรายการ (F1)
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => handleOpenDistribute(paginatedData[selectedIdx])}
            className="h-7 px-3 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
          >
            <PieChart className="h-3.5 w-3.5 mr-1" />
            ปันส่วนยอดตามสูตร (F2)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={loading || filteredData.length === 0}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            พิมพ์ (F8)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={loading || filteredData.length === 0}
            className="h-7 px-2.5 text-xs font-semibold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { clearGuard(); router.push("/finance") }}
          className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 mr-1" />
          ออก (F3)
        </Button>
      </div>

      <AdjustReclassModal
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        companyCode={companyCode}
        year={parseInt(year, 10) || 26}
        period={period}
        initialRow={selectedRowForModal}
        onSaved={(msg) => {
          showSuccess(msg)
          fetchData()
        }}
      />

      <DistributeModal
        open={distOpen}
        onOpenChange={setDistOpen}
        companyCode={companyCode}
        year={parseInt(year, 10) || 26}
        period={period}
        initialRow={selectedRowForModal}
        onSaved={(msg) => {
          showSuccess(msg)
          fetchData()
        }}
      />

      <OrgLookupModal
        open={orgLookupOpen}
        onOpenChange={setOrgLookupOpen}
        onSelect={handleSelectOrg}
        companyCode={companyCode}
      />
    </div>
  )
}
