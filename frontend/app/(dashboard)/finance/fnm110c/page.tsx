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
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  AlertCircle,
  FileText,
  Columns,
  FilePlus2,
} from "lucide-react"
import { FnConfirmModal } from "../components/FnConfirmModal"
import { ReportHeaderModal } from "./ReportHeaderModal"
import { ProductDescModal } from "./ProductDescModal"
import { LineFormModal } from "./LineFormModal"
import { ReportHeaderItem, ReportLineItem } from "./types"

const PAGE_SIZE = 10

export default function FNM110CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [headers, setHeaders] = useState<ReportHeaderItem[]>([])
  const [reportCode, setReportCode] = useState("01")
  const [lines, setLines] = useState<ReportLineItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number>(0)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [headerModalOpen, setHeaderModalOpen] = useState(false)
  const [headerModalMode, setHeaderModalMode] = useState<"ADD" | "EDIT">("EDIT")
  const [productModalOpen, setProductModalOpen] = useState(false)
  const [lineModalOpen, setLineModalOpen] = useState(false)
  const [lineModalMode, setLineModalMode] = useState<"ADD" | "EDIT">("ADD")
  const [editingLine, setEditingLine] = useState<ReportLineItem | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<ReportLineItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  const currentHeader = useMemo(
    () => headers.find((h) => h.report_code === reportCode) || null,
    [headers, reportCode]
  )

  const fetchHeaders = useCallback(async (preferCode?: string) => {
    try {
      const res = await fetch("/api/v1/finance/setup/report-headers")
      if (res.ok) {
        const json = await res.json()
        const list: ReportHeaderItem[] = json.items || []
        setHeaders(list)
        if (preferCode && list.some((h) => h.report_code === preferCode)) {
          setReportCode(preferCode)
        } else if (list.length > 0 && !list.some((h) => h.report_code === reportCode)) {
          setReportCode(list[0].report_code)
        }
      }
    } catch {
      // handled on lines fetch
    }
  }, [reportCode])

  const fetchLines = useCallback(async () => {
    if (!reportCode) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/v1/finance/setup/lines?report_code=${encodeURIComponent(reportCode)}`)
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถโหลดข้อมูลบรรทัดรูปแบบรายงานได้")
      }
      const json = await res.json()
      setLines(json.lines || [])
      setSelectedIdx(0)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setLines([])
    } finally {
      setLoading(false)
    }
  }, [reportCode])

  useEffect(() => {
    fetchHeaders()
  }, [])

  useEffect(() => {
    fetchLines()
  }, [fetchLines])

  const filteredLines = useMemo(() => {
    let result = [...lines]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter(
        (l) =>
          String(l.line_no).includes(q) ||
          (l.thai_name || "").toLowerCase().includes(q) ||
          (l.eng_name || "").toLowerCase().includes(q)
      )
    }
    result.sort((a, b) => a.line_no - b.line_no)
    return result
  }, [lines, search])

  const totalPages = Math.max(1, Math.ceil(filteredLines.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedLines = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredLines.slice(start, start + PAGE_SIZE)
  }, [filteredLines, safePage])

  const suggestedLineNo = useMemo(() => {
    if (lines.length === 0) return 10
    return Math.max(...lines.map((l) => l.line_no)) + 5
  }, [lines])

  const showSuccess = (text: string) => {
    setSuccessMsg(text)
    setTimeout(() => setSuccessMsg(null), 3500)
  }

  const handleOpenAddLine = useCallback(() => {
    setEditingLine(null)
    setLineModalMode("ADD")
    setLineModalOpen(true)
  }, [])

  const handleOpenEditLine = useCallback((item: ReportLineItem) => {
    setEditingLine(item)
    setLineModalMode("EDIT")
    setLineModalOpen(true)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (headerModalOpen || productModalOpen || lineModalOpen || deleteTarget) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F1") {
        e.preventDefault()
        setHeaderModalMode("EDIT")
        setHeaderModalOpen(true)
      } else if (e.key === "F2") {
        e.preventDefault()
        setProductModalOpen(true)
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchLines()
      } else if (e.key === "ArrowDown" && paginatedLines.length > 0) {
        e.preventDefault()
        setSelectedIdx((prev) => Math.min(paginatedLines.length - 1, prev + 1))
      } else if (e.key === "ArrowUp" && paginatedLines.length > 0) {
        e.preventDefault()
        setSelectedIdx((prev) => Math.max(0, prev - 1))
      } else if (e.key === "Enter" && paginatedLines[selectedIdx]) {
        const activeTag = (document.activeElement?.tagName || "").toLowerCase()
        if (activeTag !== "input" && activeTag !== "select" && activeTag !== "button") {
          e.preventDefault()
          handleOpenEditLine(paginatedLines[selectedIdx])
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    router,
    fetchLines,
    headerModalOpen,
    productModalOpen,
    lineModalOpen,
    deleteTarget,
    paginatedLines,
    selectedIdx,
    handleOpenEditLine,
  ])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setErrorMsg(null)
    try {
      const res = await fetch(
        `/api/v1/finance/setup/lines/${deleteTarget.line_no}?report_code=${encodeURIComponent(reportCode)}`,
        { method: "DELETE" }
      )
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถลบบรรทัดรายงานได้")
      }
      showSuccess(`ลบบรรทัดที่ ${deleteTarget.line_no} เรียบร้อยแล้ว`)
      setDeleteTarget(null)
      fetchLines()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบบรรทัด")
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
              บันทึกข้อความหน้ารูปแบบรายงาน
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {currentHeader
                ? `${currentHeader.report_code} — ${currentHeader.thai_name} • เลย์เอาต์ ${currentHeader.layout_code} • ทั้งหมด ${lines.length} บรรทัด`
                : `ทั้งหมด ${lines.length} บรรทัด`}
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
                setPage(1)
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
            <div className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between text-xs font-mono">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {currentHeader?.layout_code || "01"}
              </span>
              <span className="text-[11px] text-slate-500">
                งบย่อย: {currentHeader?.sub_flag || "N"}
              </span>
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหาบรรทัด
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="เลขบรรทัด หรือข้อความ..."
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

      {/* Table & Pagination Area */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 shrink-0">
          <span>
            รายการบรรทัดรูปแบบรายงาน (ดับเบิลคลิกแถวเพื่อแก้ไขข้อมูล)
          </span>
          <span className="font-mono">
            พบ {filteredLines.length} บรรทัด
          </span>
        </div>

        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-auto shadow-sm">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">บรรทัด</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ข้อความบรรทัด (ไทย)</TableHead>
                <TableHead className="w-44 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ข้อความ (อังกฤษ)</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">อ้างอิง</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">แสดงยอด</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ย่อหน้า</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">เส้นใต้</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ยอดลบ</TableHead>
                <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สูตร 1</TableHead>
                <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สูตร 2</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สถานะ</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดรายการบรรทัดรายงาน...
                  </TableCell>
                </TableRow>
              ) : paginatedLines.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการบรรทัดในรูปแบบรายงานนี้
                  </TableCell>
                </TableRow>
              ) : (
                paginatedLines.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  const isHeader = item.val_type === "0" || item.val_type === "H"
                  return (
                    <TableRow
                      key={`${item.report_code}-${item.line_no}`}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => handleOpenEditLine(item)}
                      className={`h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors ${
                        isSelected
                          ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                          : "hover:bg-slate-50 dark:hover:bg-slate-900"
                      }`}
                    >
                      <TableCell className="text-center font-mono font-bold text-slate-700 dark:text-slate-300 py-1">
                        {item.line_no}
                      </TableCell>
                      <TableCell className={`py-1 ${isHeader ? "font-bold text-slate-900 dark:text-white" : "text-slate-700 dark:text-slate-300"}`}>
                        {item.thai_name || item.line_desc}
                      </TableCell>
                      <TableCell className="py-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                        {item.eng_name || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-600 py-1">{item.ref_line || 0}</TableCell>
                      <TableCell className="text-center py-1 whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px] font-mono whitespace-nowrap">
                          {item.val_type === "0" || item.val_type === "H" ? "หัวข้อ" : item.val_type === "S" ? "ยอดรวม" : "แสดงยอด"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">{item.print_level || "1"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{item.underline || "N"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{item.amt_sign || "1"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{item.fm1 || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1">{item.fm2 || "-"}</TableCell>
                      <TableCell className="text-center py-1 whitespace-nowrap">
                        <Badge className={`text-[10px] whitespace-nowrap ${item.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                          {item.status === "A" ? "ใช้งาน" : "ยกเลิก"}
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
                              handleOpenEditLine(item)
                            }}
                            className="h-6 w-6 p-0 text-slate-600 hover:text-blue-600"
                            title="แก้ไขบรรทัด"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeleteTarget(item)
                            }}
                            className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50"
                            title="ลบบรรทัด"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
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
            แสดง {filteredLines.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} ถึง{" "}
            {Math.min(safePage * PAGE_SIZE, filteredLines.length)} จากทั้งหมด {filteredLines.length} รายการ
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

      {/* Single-Row Sticky Footer */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleOpenAddLine}
            className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มบรรทัดใหม่
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setHeaderModalMode("EDIT")
              setHeaderModalOpen(true)
            }}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            <FileText className="h-3.5 w-3.5 mr-1 text-blue-600" />
            แก้ไขหัวรายงาน (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setHeaderModalMode("ADD")
              setHeaderModalOpen(true)
            }}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            <FilePlus2 className="h-3.5 w-3.5 mr-1 text-indigo-600" />
            สร้างรายงานใหม่
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setProductModalOpen(true)}
            className="h-7 px-2.5 text-xs font-semibold"
          >
            <Columns className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            คำอธิบายกลุ่มสินค้า (F2)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchLines}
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

      {/* Modals */}
      <ReportHeaderModal
        open={headerModalOpen}
        onOpenChange={setHeaderModalOpen}
        initialHeader={currentHeader}
        mode={headerModalMode}
        onSaved={(savedCode) => {
          fetchHeaders(savedCode)
          showSuccess(`บันทึกข้อมูลหัวรูปแบบรายงาน ${savedCode} เรียบร้อยแล้ว`)
        }}
      />

      <ProductDescModal
        open={productModalOpen}
        onOpenChange={setProductModalOpen}
        reportCode={reportCode}
        reportName={currentHeader?.thai_name || ""}
        onSaved={() => showSuccess(`บันทึกคำอธิบายกลุ่มสินค้าของรายงาน ${reportCode} เรียบร้อยแล้ว`)}
      />

      <LineFormModal
        open={lineModalOpen}
        onOpenChange={setLineModalOpen}
        mode={lineModalMode}
        reportCode={reportCode}
        defaultLayoutCode={currentHeader?.layout_code || "01"}
        initialLine={editingLine}
        suggestedLineNo={suggestedLineNo}
        onSaved={(ln) => {
          fetchLines()
          showSuccess(`บันทึกบรรทัดที่ ${ln} เรียบร้อยแล้ว`)
        }}
      />

      <FnConfirmModal
        open={!!deleteTarget}
        onOpenChange={(next) => !next && setDeleteTarget(null)}
        title="ยืนยันการลบบรรทัดรูปแบบรายงาน"
        description={`ต้องการลบบรรทัดที่ ${deleteTarget?.line_no ?? ""} (${deleteTarget?.thai_name || deleteTarget?.line_desc || ""}) ออกจากรูปแบบรายงาน ${reportCode} ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
