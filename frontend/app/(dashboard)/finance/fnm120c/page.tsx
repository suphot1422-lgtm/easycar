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
  Edit2,
  Trash2,
  RefreshCw,
  LogOut,
  Search,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { FnConfirmModal } from "../components/FnConfirmModal"
import { ReportHeaderItem } from "../fnm110c/types"
import { AccountFormulaModal } from "./AccountFormulaModal"
import { AccountMappingItem, ReportLineSummary } from "./types"

interface CompanyItem {
  code: string
  name: string
}

const PAGE_SIZE = 10

export default function FNM120CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [headers, setHeaders] = useState<ReportHeaderItem[]>([])
  const [reportCode, setReportCode] = useState("01")
  const [lines, setLines] = useState<ReportLineSummary[]>([])
  const [selectedLineNo, setSelectedLineNo] = useState<number | null>(null)
  const [accounts, setAccounts] = useState<AccountMappingItem[]>([])
  const [loadingLines, setLoadingLines] = useState(true)
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [searchLine, setSearchLine] = useState("")
  const [onlyFormula1, setOnlyFormula1] = useState(false)
  const [linePage, setLinePage] = useState(1)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"ADD" | "EDIT">("ADD")
  const [editingItem, setEditingItem] = useState<AccountMappingItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AccountMappingItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  const currentHeader = useMemo(
    () => headers.find((h) => h.report_code === reportCode) || null,
    [headers, reportCode]
  )
  const selectedLine = useMemo(
    () => lines.find((l) => l.line_no === selectedLineNo) || null,
    [lines, selectedLineNo]
  )
  const isFormula1Line = (l?: ReportLineSummary | null) =>
    (l?.fm1 || "").trim().toUpperCase() === "Y"
  const canEditSelectedLine = isFormula1Line(selectedLine)
  const fm1Count = useMemo(
    () => lines.filter((l) => (l.fm1 || "").trim().toUpperCase() === "Y").length,
    [lines]
  )

  useEffect(() => {
    const loadRefs = async () => {
      try {
        const [cmpRes, hdrRes] = await Promise.all([
          fetch("/api/v1/finance/companies"),
          fetch("/api/v1/finance/setup/report-headers"),
        ])
        if (cmpRes.ok) {
          const cmpList = await cmpRes.json()
          if (Array.isArray(cmpList)) setCompanies(cmpList)
        }
        if (hdrRes.ok) {
          const hdrJson = await hdrRes.json()
          const list: ReportHeaderItem[] = hdrJson.items || []
          setHeaders(list)
          if (list.length > 0 && !list.some((h) => h.report_code === reportCode)) {
            setReportCode(list[0].report_code)
          }
        }
      } catch {
        // handled downstream
      }
    }
    loadRefs()
  }, [])

  const fetchLines = useCallback(async () => {
    if (!reportCode) return
    setLoadingLines(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/lines?report_code=${encodeURIComponent(reportCode)}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการบรรทัดรูปแบบรายงานได้")
      const json = await res.json()
      const list: ReportLineSummary[] = json.lines || []
      setLines(list)
      if (list.length > 0) {
        const firstEditable = list.find((l) => (l.fm1 || "").trim().toUpperCase() === "Y")
        setSelectedLineNo((prev) =>
          prev && list.some((l) => l.line_no === prev) ? prev : (firstEditable || list[0]).line_no
        )
      } else {
        setSelectedLineNo(null)
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดบรรทัด")
      setLines([])
    } finally {
      setLoadingLines(false)
    }
  }, [reportCode])

  const fetchAccounts = useCallback(async () => {
    if (!reportCode || selectedLineNo === null) {
      setAccounts([])
      return
    }
    setLoadingAccounts(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        report_code: reportCode,
        line_no: String(selectedLineNo),
      })
      if (companyCode) params.set("company_code", companyCode)
      const res = await fetch(`/api/v1/finance/setup/accounts?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดช่วงรหัสบัญชีของบรรทัดนี้ได้")
      const json = await res.json()
      setAccounts(json.items || [])
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดช่วงรหัสบัญชี")
      setAccounts([])
    } finally {
      setLoadingAccounts(false)
    }
  }, [reportCode, selectedLineNo, companyCode])

  useEffect(() => {
    fetchLines()
  }, [fetchLines])

  useEffect(() => {
    fetchAccounts()
  }, [fetchAccounts])

  const filteredLines = useMemo(() => {
    let result = [...lines]
    if (onlyFormula1) {
      result = result.filter((l) => (l.fm1 || "").trim().toUpperCase() === "Y")
    }
    if (searchLine.trim()) {
      const q = searchLine.toLowerCase().trim()
      result = result.filter(
        (l) =>
          String(l.line_no).includes(q) ||
          (l.thai_name || "").toLowerCase().includes(q) ||
          (l.eng_name || "").toLowerCase().includes(q)
      )
    }
    return result.sort((a, b) => a.line_no - b.line_no)
  }, [lines, searchLine, onlyFormula1])

  const totalLinePages = Math.max(1, Math.ceil(filteredLines.length / PAGE_SIZE))
  const safeLinePage = Math.min(linePage, totalLinePages)
  const paginatedLines = useMemo(
    () => filteredLines.slice((safeLinePage - 1) * PAGE_SIZE, safeLinePage * PAGE_SIZE),
    [filteredLines, safeLinePage]
  )

  const suggestedSeqNo = useMemo(() => {
    if (accounts.length === 0) return 1
    return Math.max(...accounts.map((a) => a.seq_no)) + 1
  }, [accounts])

  const showSuccess = (text: string) => {
    setSuccessMsg(text)
    setTimeout(() => setSuccessMsg(null), 3500)
  }

  const handleOpenAdd = useCallback(() => {
    if (selectedLineNo === null) {
      setErrorMsg("กรุณาเลือกบรรทัดรายงานทางด้านซ้ายก่อนเพิ่มช่วงรหัสบัญชี")
      return
    }
    if (!canEditSelectedLine) {
      setErrorMsg(`บรรทัดที่ ${selectedLineNo} ไม่ได้กำหนดสูตร 1 = Y ไม่สามารถบันทึกช่วงรหัสบัญชีได้`)
      return
    }
    setEditingItem(null)
    setModalMode("ADD")
    setModalOpen(true)
  }, [selectedLineNo, canEditSelectedLine])

  const handleOpenEdit = useCallback((item: AccountMappingItem) => {
    if (!canEditSelectedLine) {
      setErrorMsg(`บรรทัดที่ ${item.line_no} ไม่ได้กำหนดสูตร 1 = Y ไม่สามารถแก้ไขช่วงรหัสบัญชีได้`)
      return
    }
    setEditingItem(item)
    setModalMode("EDIT")
    setModalOpen(true)
  }, [canEditSelectedLine])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalOpen || deleteTarget) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchAccounts()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, deleteTarget, handleOpenAdd, fetchAccounts])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        report_code: reportCode,
        layout_code: deleteTarget.layout_code || currentHeader?.layout_code || "01",
        seq_no: String(deleteTarget.seq_no),
      })
      const res = await fetch(
        `/api/v1/finance/setup/accounts/${deleteTarget.line_no}?${params.toString()}`,
        { method: "DELETE" }
      )
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถลบรายการผูกบัญชีได้")
      }
      showSuccess(`ลบลำดับที่ ${deleteTarget.seq_no} ของบรรทัด ${deleteTarget.line_no} เรียบร้อยแล้ว`)
      setDeleteTarget(null)
      fetchAccounts()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบรายการ")
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header (Zero Action Buttons) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              เลือกบรรทัดรายงานด้านซ้าย เพื่อกำหนดช่วงรหัสบัญชีและลำดับการคำนวณด้านขวา
            </p>
          </div>
          {successMsg && (
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              {successMsg}
            </Badge>
          )}
        </div>
      </div>

      {/* Inline Horizontal Filter Bar (h-7) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              <option value="">ทุกบริษัท (แสดงชื่อบัญชีตามบริษัทหลัก)</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              รูปแบบรายงาน
            </label>
            <select
              value={reportCode}
              onChange={(e) => {
                setReportCode(e.target.value)
                setLinePage(1)
              }}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              {headers.length === 0 ? (
                <option value="01">01 — งบแสดงฐานะการเงิน</option>
              ) : (
                headers.map((h) => (
                  <option key={h.report_code} value={h.report_code}>
                    {h.report_code} — {h.thai_name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหาบรรทัด
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchLine}
                onChange={(e) => {
                  setSearchLine(e.target.value)
                  setLinePage(1)
                }}
                placeholder="เลขบรรทัด หรือชื่อรายการ..."
                className="h-7 pl-8 text-xs bg-white dark:bg-slate-950"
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

      {/* Master-Detail Split */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
        {/* Left: Report Lines */}
        <div className="lg:col-span-5 flex flex-col min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-sm">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
              1. บรรทัดรายงาน ({filteredLines.length})
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => { setOnlyFormula1(false); setLinePage(1) }}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  !onlyFormula1
                    ? "bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900"
                    : "bg-white dark:bg-slate-900 text-slate-600 border-slate-300 hover:bg-slate-100"
                }`}
              >
                ทั้งหมด ({lines.length})
              </button>
              <button
                type="button"
                onClick={() => { setOnlyFormula1(true); setLinePage(1) }}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  onlyFormula1
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                }`}
              >
                เฉพาะสูตร 1 ({fm1Count})
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs border-collapse">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">บรรทัด</TableHead>
                  <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ข้อความบรรทัด</TableHead>
                  <TableHead className="w-28 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สูตร 1 / สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingLines ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-1 text-rose-500" />
                      กำลังโหลด...
                    </TableCell>
                  </TableRow>
                ) : paginatedLines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-28 text-center text-xs text-slate-400">
                      ไม่พบบรรทัดรายงาน
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedLines.map((l) => {
                    const isSelected = selectedLineNo === l.line_no
                    const isFm1 = isFormula1Line(l)
                    const isFm2 = (l.fm2 || "").trim().toUpperCase() === "Y"
                    return (
                      <TableRow
                        key={l.line_no}
                        onClick={() => {
                          setSelectedLineNo(l.line_no)
                          setErrorMsg(null)
                        }}
                        className={`h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors ${
                          isFm1
                            ? isSelected
                              ? "bg-emerald-100/90 dark:bg-emerald-950/60 font-semibold shadow-[inset_3px_0_0_0_#059669]"
                              : "bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50/90 dark:hover:bg-emerald-950/40"
                            : isSelected
                              ? "bg-amber-50/90 dark:bg-amber-950/40 shadow-[inset_3px_0_0_0_#d97706]"
                              : "bg-slate-50/70 dark:bg-slate-900/60 hover:bg-slate-100/80 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <TableCell
                          className={`text-center font-mono font-bold py-1 ${
                            isFm1 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {l.line_no}
                        </TableCell>
                        <TableCell
                          className={`py-1 truncate max-w-[200px] ${
                            isFm1
                              ? "text-slate-900 dark:text-slate-100 font-medium"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {l.thai_name}
                        </TableCell>
                        <TableCell className="text-center py-1 whitespace-nowrap">
                          {isFm1 ? (
                            <Badge className="text-[10px] whitespace-nowrap bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 font-semibold">
                              สูตร 1 (Y)
                            </Badge>
                          ) : isFm2 ? (
                            <Badge className="text-[10px] whitespace-nowrap bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-50 font-medium">
                              สูตร 2 (ยอดรวม)
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] whitespace-nowrap bg-slate-100 text-slate-500 border-slate-200">
                              หัวข้อ (N)
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <div className="px-2.5 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-[11px] shrink-0">
            <span className="text-slate-500">
              หน้า {safeLinePage} / {totalLinePages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safeLinePage <= 1}
                onClick={() => setLinePage((p) => Math.max(1, p - 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safeLinePage >= totalLinePages}
                onClick={() => setLinePage((p) => Math.min(totalLinePages, p + 1))}
                className="h-6 w-6 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Account Formulas for Selected Line */}
        <div className="lg:col-span-7 flex flex-col min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-sm">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                2. ช่วงรหัสบัญชี — {selectedLine ? `บรรทัด ${selectedLine.line_no}: ${selectedLine.thai_name}` : "ยังไม่ได้เลือกบรรทัด"}
              </span>
              {selectedLine && (
                canEditSelectedLine ? (
                  <Badge className="text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 shrink-0">
                    สูตร 1 = Y (บันทึกได้)
                  </Badge>
                ) : (
                  <Badge className="text-[10px] bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-100 shrink-0">
                    สูตร 1 = N (ไม่สามารถบันทึกบัญชีได้)
                  </Badge>
                )
              )}
            </div>
            <span className="text-[11px] text-slate-500 font-mono shrink-0">
              {accounts.length} ลำดับ{canEditSelectedLine ? " (ดับเบิลคลิกเพื่อแก้ไข)" : ""}
            </span>
          </div>

          {selectedLine && !canEditSelectedLine && (
            <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 font-medium flex items-center gap-2 shrink-0">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                บรรทัดที่ {selectedLine.line_no} ไม่ได้กำหนด สูตร 1 = Y จึงไม่สามารถเพิ่ม/แก้ไขช่วงรหัสบัญชีได้ — กรุณาเลือกบรรทัดที่มีป้ายสีเขียว &quot;สูตร 1 (Y)&quot; ทางด้านซ้าย
              </span>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs border-collapse">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-12 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ลำดับ</TableHead>
                  <TableHead className="w-32 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 whitespace-nowrap">บัญชีเริ่มต้น</TableHead>
                  <TableHead className="w-32 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1 whitespace-nowrap">บัญชีสิ้นสุด</TableHead>
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">วิธี</TableHead>
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">คอลัมน์</TableHead>
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">มูลค่า</TableHead>
                  <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">หน่วยงาน</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สถานะ</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingAccounts ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-1 text-rose-500" />
                      กำลังโหลดช่วงรหัสบัญชี...
                    </TableCell>
                  </TableRow>
                ) : accounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                      {canEditSelectedLine
                        ? 'ยังไม่มีช่วงรหัสบัญชีในบรรทัดนี้ กดปุ่ม "เพิ่มช่วงบัญชีในบรรทัดนี้ (F1)" ด้านล่าง'
                        : 'บรรทัดนี้ไม่ได้กำหนด สูตร 1 = Y (ไม่สามารถบันทึกรหัสบัญชีได้) — กรุณาเลือกบรรทัดสีเขียว "สูตร 1 (Y)" ทางด้านซ้าย'}
                    </TableCell>
                  </TableRow>
                ) : (
                  accounts.map((acc) => (
                    <TableRow
                      key={`${acc.line_no}-${acc.seq_no}`}
                      onDoubleClick={() => handleOpenEdit(acc)}
                      className="h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                    >
                      <TableCell className="text-center font-mono font-bold text-slate-700 py-1">{acc.seq_no}</TableCell>
                      <TableCell className="font-mono font-bold text-red-700 py-1 whitespace-nowrap">
                        <div className="whitespace-nowrap">{acc.start_acc}</div>
                        {acc.start_acc_name && (
                          <div className="text-[10px] font-sans font-normal text-slate-500 truncate max-w-[130px]">
                            {acc.start_acc_name}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-red-700 py-1 whitespace-nowrap">
                        <div className="whitespace-nowrap">{acc.end_acc}</div>
                        {acc.end_acc_name && (
                          <div className="text-[10px] font-sans font-normal text-slate-500 truncate max-w-[130px]">
                            {acc.end_acc_name}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold py-1">{acc.action_code}</TableCell>
                      <TableCell className="text-center font-mono py-1">{acc.to_col}</TableCell>
                      <TableCell className="text-center font-mono py-1">{acc.val_type}</TableCell>
                      <TableCell className="py-1 text-slate-600 truncate max-w-[130px]">
                        <span className="font-mono text-[11px] mr-1">{acc.org_formatted || acc.org_code}</span>
                        <span className="text-[10px] text-slate-500">{acc.org_name}</span>
                      </TableCell>
                      <TableCell className="text-center py-1 whitespace-nowrap">
                        <Badge className={`text-[10px] whitespace-nowrap ${acc.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                          {acc.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={!canEditSelectedLine}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEdit(acc)
                            }}
                            className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={!canEditSelectedLine}
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeleteTarget(acc)
                            }}
                            className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleOpenAdd}
            disabled={selectedLineNo === null || !canEditSelectedLine}
            className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มช่วงบัญชีในบรรทัดนี้ (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              fetchLines()
              fetchAccounts()
            }}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${(loadingLines || loadingAccounts) ? "animate-spin" : ""}`} />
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

      {selectedLineNo !== null && (
        <AccountFormulaModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          mode={modalMode}
          companyCode={companyCode || "99"}
          reportCode={reportCode}
          layoutCode={currentHeader?.layout_code || "01"}
          lineNo={selectedLineNo}
          lineDesc={selectedLine?.thai_name || ""}
          initialItem={editingItem}
          suggestedSeqNo={suggestedSeqNo}
          onSaved={() => {
            fetchAccounts()
            showSuccess(`บันทึกช่วงรหัสบัญชีบรรทัด ${selectedLineNo} เรียบร้อยแล้ว`)
          }}
        />
      )}

      <FnConfirmModal
        open={!!deleteTarget}
        onOpenChange={(next) => !next && setDeleteTarget(null)}
        title="ยืนยันการลบช่วงรหัสบัญชี"
        description={`ต้องการลบช่วงบัญชีลำดับที่ ${deleteTarget?.seq_no ?? ""} (${deleteTarget?.start_acc ?? ""} ถึง ${deleteTarget?.end_acc ?? ""}) ออกจากบรรทัด ${deleteTarget?.line_no ?? ""} ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
