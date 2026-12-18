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
import { ReportLineSummary } from "../fnm120c/types"
import { TotalFormulaModal } from "./TotalFormulaModal"
import { TotalFormulaItem } from "./types"

const PAGE_SIZE = 10

export default function FNM130CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [headers, setHeaders] = useState<ReportHeaderItem[]>([])
  const [reportCode, setReportCode] = useState("01")
  const [lines, setLines] = useState<ReportLineSummary[]>([])
  const [selectedLineNo, setSelectedLineNo] = useState<number | null>(null)
  const [formulas, setFormulas] = useState<TotalFormulaItem[]>([])
  const [loadingLines, setLoadingLines] = useState(true)
  const [loadingFormulas, setLoadingFormulas] = useState(false)
  const [searchLine, setSearchLine] = useState("")
  const [linePage, setLinePage] = useState(1)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"ADD" | "EDIT">("ADD")
  const [editingItem, setEditingItem] = useState<TotalFormulaItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TotalFormulaItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  const currentHeader = useMemo(
    () => headers.find((h) => h.report_code === reportCode) || null,
    [headers, reportCode]
  )
  const selectedLine = useMemo(
    () => lines.find((l) => l.line_no === selectedLineNo) || null,
    [lines, selectedLineNo]
  )

  useEffect(() => {
    const loadHeaders = async () => {
      try {
        const res = await fetch("/api/v1/finance/setup/report-headers")
        if (res.ok) {
          const json = await res.json()
          const list: ReportHeaderItem[] = json.items || []
          setHeaders(list)
          if (list.length > 0 && !list.some((h) => h.report_code === reportCode)) {
            setReportCode(list[0].report_code)
          }
        }
      } catch {
        // handled on lines fetch
      }
    }
    loadHeaders()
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
        setSelectedLineNo((prev) => (prev && list.some((l) => l.line_no === prev) ? prev : list[0].line_no))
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

  const fetchFormulas = useCallback(async () => {
    if (!reportCode || selectedLineNo === null) {
      setFormulas([])
      return
    }
    setLoadingFormulas(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        report_code: reportCode,
        line_no: String(selectedLineNo),
      })
      const res = await fetch(`/api/v1/finance/setup/formulas?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดสูตรคำนวณยอดรวมได้")
      const json = await res.json()
      setFormulas(json.items || [])
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดสูตรคำนวณ")
      setFormulas([])
    } finally {
      setLoadingFormulas(false)
    }
  }, [reportCode, selectedLineNo])

  useEffect(() => {
    fetchLines()
  }, [fetchLines])

  useEffect(() => {
    fetchFormulas()
  }, [fetchFormulas])

  const filteredLines = useMemo(() => {
    let result = [...lines]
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
  }, [lines, searchLine])

  const totalLinePages = Math.max(1, Math.ceil(filteredLines.length / PAGE_SIZE))
  const safeLinePage = Math.min(linePage, totalLinePages)
  const paginatedLines = useMemo(
    () => filteredLines.slice((safeLinePage - 1) * PAGE_SIZE, safeLinePage * PAGE_SIZE),
    [filteredLines, safeLinePage]
  )

  const suggestedSeqNo = useMemo(() => {
    if (formulas.length === 0) return 1
    return Math.max(...formulas.map((f) => f.seq_no)) + 1
  }, [formulas])

  const showSuccess = (text: string) => {
    setSuccessMsg(text)
    setTimeout(() => setSuccessMsg(null), 3500)
  }

  const handleOpenAdd = useCallback(() => {
    if (selectedLineNo === null) {
      setErrorMsg("กรุณาเลือกบรรทัดรายงานทางด้านซ้ายก่อนเพิ่มสูตรคำนวณ")
      return
    }
    setEditingItem(null)
    setModalMode("ADD")
    setModalOpen(true)
  }, [selectedLineNo])

  const handleOpenEdit = useCallback((item: TotalFormulaItem) => {
    setEditingItem(item)
    setModalMode("EDIT")
    setModalOpen(true)
  }, [])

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
        fetchFormulas()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, deleteTarget, handleOpenAdd, fetchFormulas])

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
        `/api/v1/finance/setup/formulas/${deleteTarget.line_no}?${params.toString()}`,
        { method: "DELETE" }
      )
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถลบสูตรคำนวณได้")
      }
      showSuccess(`ลบสูตรลำดับที่ ${deleteTarget.seq_no} ของบรรทัด ${deleteTarget.line_no} เรียบร้อยแล้ว`)
      setDeleteTarget(null)
      fetchFormulas()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบสูตรคำนวณ")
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
              บันทึกบรรทัดรายงานยอดรวม
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              เลือกบรรทัดยอดรวมด้านซ้าย เพื่อกำหนดช่วงบรรทัดและสูตรการคำนวณด้านขวา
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
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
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

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              เลย์เอาต์
            </label>
            <div className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
              {currentHeader?.layout_code || "01"}
            </div>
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
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              1. บรรทัดรายงาน ({filteredLines.length})
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs border-collapse">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">บรรทัด</TableHead>
                  <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ข้อความบรรทัด</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ประเภท</TableHead>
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
                    return (
                      <TableRow
                        key={l.line_no}
                        onClick={() => setSelectedLineNo(l.line_no)}
                        className={`h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors ${
                          isSelected
                            ? "bg-blue-50/90 dark:bg-blue-950/50 font-semibold shadow-[inset_3px_0_0_0_#2563eb]"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        <TableCell className="text-center font-mono font-bold text-slate-700 dark:text-slate-300 py-1">{l.line_no}</TableCell>
                        <TableCell className="py-1 text-slate-800 dark:text-slate-200 truncate max-w-[200px]">{l.thai_name}</TableCell>
                        <TableCell className="text-center py-1 whitespace-nowrap">
                          <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                            {l.val_type === "0" || l.val_type === "H" ? "หัวข้อ" : l.val_type === "S" ? "ยอดรวม" : "รายการ"}
                          </Badge>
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

        {/* Right: Summary Formulas for Selected Line */}
        <div className="lg:col-span-7 flex flex-col min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-sm">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
              2. สูตรคำนวณยอดรวม — {selectedLine ? `บรรทัด ${selectedLine.line_no}: ${selectedLine.thai_name}` : "ยังไม่ได้เลือกบรรทัด"}
            </span>
            <span className="text-[11px] text-slate-500 font-mono shrink-0">
              {formulas.length} ลำดับ (ดับเบิลคลิกเพื่อแก้ไข)
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <Table className="w-full text-xs border-collapse">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">บรรทัดเริ่ม</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">บรรทัดสิ้นสุด</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">จากคอลัมน์</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">วิธี</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ไปคอลัมน์</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สถานะ</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingFormulas ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-1 text-rose-500" />
                      กำลังโหลดสูตรคำนวณ...
                    </TableCell>
                  </TableRow>
                ) : formulas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-400">
                      ยังไม่มีสูตรคำนวณในบรรทัดนี้ กดปุ่ม &quot;เพิ่มสูตรในบรรทัดนี้ (F1)&quot; ด้านล่าง
                    </TableCell>
                  </TableRow>
                ) : (
                  formulas.map((f) => (
                    <TableRow
                      key={`${f.line_no}-${f.seq_no}`}
                      onDoubleClick={() => handleOpenEdit(f)}
                      className="h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                    >
                      <TableCell className="text-center font-mono font-bold text-slate-700 py-1">{f.seq_no}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 py-1">{f.start_line_fmt || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 py-1">{f.end_line_fmt || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{f.from_col}</TableCell>
                      <TableCell className="text-center font-mono font-bold py-1">{f.action_code}</TableCell>
                      <TableCell className="text-center font-mono py-1">{f.to_col}</TableCell>
                      <TableCell className="text-center py-1 whitespace-nowrap">
                        <Badge className={`text-[10px] whitespace-nowrap ${f.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                          {f.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEdit(f)
                            }}
                            className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeleteTarget(f)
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
            disabled={selectedLineNo === null}
            className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มสูตรในบรรทัดนี้ (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              fetchLines()
              fetchFormulas()
            }}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${(loadingLines || loadingFormulas) ? "animate-spin" : ""}`} />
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
        <TotalFormulaModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          mode={modalMode}
          reportCode={reportCode}
          layoutCode={currentHeader?.layout_code || "01"}
          lineNo={selectedLineNo}
          lineDesc={selectedLine?.thai_name || ""}
          headers={headers}
          reportLines={lines}
          initialItem={editingItem}
          suggestedSeqNo={suggestedSeqNo}
          onSaved={() => {
            fetchFormulas()
            showSuccess(`บันทึกสูตรคำนวณบรรทัด ${selectedLineNo} เรียบร้อยแล้ว`)
          }}
        />
      )}

      <FnConfirmModal
        open={!!deleteTarget}
        onOpenChange={(next) => !next && setDeleteTarget(null)}
        title="ยืนยันการลบสูตรคำนวณ"
        description={`ต้องการลบสูตรคำนวณลำดับที่ ${deleteTarget?.seq_no ?? ""} (${deleteTarget?.start_line_fmt ?? ""} ถึง ${deleteTarget?.end_line_fmt ?? ""}) ออกจากบรรทัด ${deleteTarget?.line_no ?? ""} ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
