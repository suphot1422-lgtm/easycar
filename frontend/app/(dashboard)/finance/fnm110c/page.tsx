"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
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
  AlertTriangle,
} from "lucide-react"

interface ReportLineItem {
  line_no: number
  line_desc: string
  is_header: boolean
  is_summary: boolean
  formula?: string
}

const PAGE_SIZE = 10

export default function FNM110CPage() {
  const router = useRouter()
  const [reportCode, setReportCode] = useState("01")
  const [lines, setLines] = useState<ReportLineItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<"ADD" | "EDIT">("ADD")
  const [lineNo, setLineNo] = useState<number>(10)
  const [lineDesc, setLineDesc] = useState("")
  const [lineType, setLineType] = useState<"DETAIL" | "HEADER" | "SUMMARY">("DETAIL")
  const [formula, setFormula] = useState("")
  const [saving, setSaving] = useState(false)
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  const fetchLines = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/finance/setup/lines?report_code=${reportCode}`)
      if (res.ok) {
        const json = await res.json()
        setLines(json.lines || [])
      } else {
        setLines([])
      }
    } catch {
      setLines([])
    } finally {
      setLoading(false)
    }
  }, [reportCode])

  useEffect(() => {
    fetchLines()
  }, [fetchLines])

  // Global F1, F3, F5 Keydown Handler per AGENTS.md Rule 10
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchLines()
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchLines, lines])

  const filteredLines = useMemo(() => {
    let result = [...lines]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter(
        (l) =>
          String(l.line_no).includes(q) ||
          l.line_desc.toLowerCase().includes(q) ||
          (l.formula && l.formula.toLowerCase().includes(q))
      )
    }
    result.sort((a, b) => a.line_no - b.line_no)
    return result
  }, [lines, search])

  const totalPages = Math.max(1, Math.ceil(filteredLines.length / PAGE_SIZE))
  const paginatedLines = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredLines.slice(start, start + PAGE_SIZE)
  }, [filteredLines, page])

  const handleOpenAdd = () => {
    const maxLine = lines.length > 0 ? Math.max(...lines.map((l) => l.line_no)) : 0
    setLineNo(maxLine + 10)
    setLineDesc("")
    setLineType("DETAIL")
    setFormula("")
    setDialogMode("ADD")
    setDialogOpen(true)
  }

  const handleOpenEdit = (item: ReportLineItem) => {
    setLineNo(item.line_no)
    setLineDesc(item.line_desc)
    setLineType(item.is_header ? "HEADER" : item.is_summary ? "SUMMARY" : "DETAIL")
    setFormula(item.formula || "")
    setDialogMode("EDIT")
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!lineDesc.trim()) {
      alert("กรุณากรอกข้อความ/ชื่อรายการบนงบการเงิน")
      return
    }
    setSaving(true)
    try {
      const payload = {
        line_no: lineNo,
        line_desc: lineDesc.trim(),
        is_header: lineType === "HEADER",
        is_summary: lineType === "SUMMARY",
        formula: formula.trim(),
        report_code: reportCode,
      }
      const res = await fetch("/api/v1/finance/setup/lines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        setActionMsg(dialogMode === "ADD" ? `เพิ่มบรรทัด ${lineNo} เรียบร้อยแล้ว` : `แก้ไขบรรทัด ${lineNo} เรียบร้อยแล้ว`)
        setDialogOpen(false)
        fetchLines()
        setTimeout(() => setActionMsg(null), 3000)
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (targetLineNo: number) => {
    if (!confirm(`คุณต้องการลบบรรทัดที่ ${targetLineNo} หรือไม่?`)) return
    try {
      const res = await fetch(`/api/v1/finance/setup/lines/${targetLineNo}?report_code=${reportCode}`, {
        method: "DELETE",
      })
      if (res.ok) {
        setActionMsg(`ลบบรรทัดที่ ${targetLineNo} เรียบร้อยแล้ว`)
        fetchLines()
        setTimeout(() => setActionMsg(null), 3000)
      } else {
        alert("เกิดข้อผิดพลาดในการลบบรรทัด")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการลบบรรทัด")
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      {/* Top Header Bar per AGENTS.md Rule 10 */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-900 text-rose-400 shadow-sm">
            FNM110C
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            บันทึกข้อความหน้ารูปแบบรายงาน (Maintain Financial Report Line Descriptions)
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-300 hidden sm:inline-flex bg-slate-50">
            ISZLIB/GLSRC (FNM110 / GSKR11)
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium">รูปแบบงบ:</span>
            <select
              value={reportCode}
              onChange={(e) => setReportCode(e.target.value)}
              className="h-8 text-xs border border-slate-300 rounded px-2.5 bg-white font-medium shadow-sm"
            >
              <option value="01">01 — งบแสดงฐานะการเงิน (Balance Sheet)</option>
              <option value="02">02 — งบกำไรขาดทุน (Income Statement)</option>
              <option value="03">03 — งบต้นทุนการผลิตและขาย (COGS)</option>
              <option value="04">04 — งบกระแสเงินสด (Cash Flow)</option>
            </select>
          </div>

          <Button
            variant="default"
            size="sm"
            onClick={handleOpenAdd}
            className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-sm font-semibold"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มบรรทัด (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchLines}
            disabled={loading}
            className="h-8 px-2.5 text-xs text-slate-700 border-slate-300 shadow-sm"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 text-slate-600 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>
      </div>

      {/* Sub Header & Search */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="text-xs text-slate-600 font-medium flex items-center gap-2">
          <span>กำหนดข้อความบรรทัดรายงานสำหรับรูปแบบงบ {reportCode}</span>
          {actionMsg && (
            <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-normal animate-in fade-in">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              {actionMsg}
            </Badge>
          )}
        </div>

        <div className="relative w-64 shrink-0">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหาลำดับบรรทัด หรือข้อความ..."
            className="h-8 pl-8 pr-3 text-xs bg-slate-50/50 border-slate-300 focus:bg-white"
          />
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto bg-white p-3">
        <div className="rounded border border-slate-200 overflow-hidden shadow-sm bg-white">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-12 text-center text-[11px] font-bold text-slate-700 py-1 px-2">#</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1 px-2">ลำดับบรรทัด</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 py-1 px-2.5">ข้อความ/ชื่อรายการบนงบการเงิน</TableHead>
                <TableHead className="w-32 text-center text-[11px] font-bold text-slate-700 py-1 px-2">ประเภทบรรทัด</TableHead>
                <TableHead className="w-32 text-center text-[11px] font-bold text-slate-700 py-1 px-2">สูตรคำนวณ</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1 px-2">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลบรรทัดรายงาน...
                  </TableCell>
                </TableRow>
              ) : paginatedLines.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลบรรทัดรายงาน
                  </TableCell>
                </TableRow>
              ) : (
                paginatedLines.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={item.line_no}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => handleOpenEdit(item)}
                      className={`h-8 cursor-pointer text-xs border-b border-slate-100 transition-colors ${
                        item.is_header
                          ? "bg-slate-50 font-bold text-slate-900"
                          : item.is_summary
                          ? "bg-rose-50/50 font-bold text-slate-900"
                          : isSelected
                          ? "bg-rose-50/70"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-400">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-red-700">
                        {item.line_no}
                      </TableCell>
                      <TableCell className={item.is_header ? "font-bold" : item.is_summary ? "font-bold text-slate-900 pl-4" : "pl-6"}>
                        {item.line_desc}
                      </TableCell>
                      <TableCell className="text-center">
                        {item.is_header ? (
                          <Badge className="bg-slate-800 text-white text-[10px] px-1.5 py-0.2">หัวข้อ (Header)</Badge>
                        ) : item.is_summary ? (
                          <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px] px-1.5 py-0.2">ยอดรวม (Summary)</Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-600 bg-slate-50 text-[10px] px-1.5 py-0.2">รายการทั่วไป</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-indigo-700">
                        {item.formula || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEdit(item)
                            }}
                            className="h-6 w-6 p-0 text-slate-600 hover:text-slate-900"
                            title="แก้ไข (F5)"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDelete(item.line_no)
                            }}
                            className="h-6 w-6 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            title="ลบ"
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
      </div>

      {/* Sticky Bottom Single-Line Footer per Rule 10 */}
      <div className="bg-white border-t border-slate-200 px-4 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0 text-xs shadow-md">
        <div className="flex items-center gap-4 text-slate-600">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/finance")}
            className="h-8 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shadow-sm"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>

          <div>
            รวมทั้งสิ้น:{" "}
            <span className="font-mono font-bold text-slate-900">{filteredLines.length}</span>{" "}
            บรรทัด
          </div>
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            หน้า {page} จาก {totalPages} (แถวละ {PAGE_SIZE} รายการ)
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Modal Dialog Add/Edit Line */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md bg-white p-5">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-rose-400">
                {dialogMode === "ADD" ? "F1" : "F5"}
              </span>
              {dialogMode === "ADD" ? "เพิ่มบรรทัดรายงานใหม่" : `แก้ไขบรรทัดรายงานที่ ${lineNo}`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">ลำดับบรรทัด (Line No.):</label>
              <Input
                type="number"
                value={lineNo}
                onChange={(e) => setLineNo(Number(e.target.value))}
                disabled={dialogMode === "EDIT"}
                className={`h-8 text-xs font-mono font-bold ${
                  dialogMode === "EDIT"
                    ? "text-red-700 bg-slate-100 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    : "bg-white border-slate-300"
                }`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">ข้อความ / ชื่อรายการบนงบการเงิน:</label>
              <Input
                value={lineDesc}
                onChange={(e) => setLineDesc(e.target.value)}
                maxLength={60}
                className="h-8 text-xs bg-white border-slate-300"
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">ประเภทของบรรทัด:</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "DETAIL", label: "รายการทั่วไป" },
                  { id: "HEADER", label: "หัวข้อ (Header)" },
                  { id: "SUMMARY", label: "ยอดรวม (Summary)" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLineType(t.id as any)}
                    className={`h-8 text-xs rounded border transition-colors ${
                      lineType === t.id
                        ? "bg-slate-900 text-white font-bold border-slate-900"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {lineType === "SUMMARY" && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">สูตรคำนวณ (Formula e.g. 20..50 หรือ 90+190):</label>
                <Input
                  value={formula}
                  onChange={(e) => setFormula(e.target.value)}
                  maxLength={30}
                  className="h-8 text-xs font-mono font-semibold text-indigo-700 bg-white border-slate-300"
                />
              </div>
            )}
          </div>

          <DialogFooter className="border-t border-slate-100 pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDialogOpen(false)}
              className="h-8 px-3 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="h-8 px-3 text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
              บันทึกข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
