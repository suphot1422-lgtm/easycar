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
  Calculator,
} from "lucide-react"

interface FormulaItem {
  line_no: number
  start_line: number
  end_line: number
  operation: string
  desc: string
}

const PAGE_SIZE = 10

export default function FNM130CPage() {
  const router = useRouter()
  const [reportCode, setReportCode] = useState("01")
  const [formulas, setFormulas] = useState<FormulaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)

  // Dialog State
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<"ADD" | "EDIT">("ADD")
  const [lineNo, setLineNo] = useState<number>(90)
  const [startLine, setStartLine] = useState<number>(20)
  const [endLine, setEndLine] = useState<number>(50)
  const [operation, setOperation] = useState<string>("+")
  const [desc, setDesc] = useState("")
  const [saving, setSaving] = useState(false)
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  const fetchFormulas = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/finance/setup/formulas?report_code=${reportCode}`)
      if (res.ok) {
        const json = await res.json()
        setFormulas(json.items || [])
      } else {
        setFormulas([])
      }
    } catch {
      setFormulas([])
    } finally {
      setLoading(false)
    }
  }, [reportCode])

  useEffect(() => {
    fetchFormulas()
  }, [fetchFormulas])

  // Global F1, F3, F5 Keydown Handler per AGENTS.md Rule 10
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchFormulas()
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchFormulas, formulas])

  const filteredFormulas = useMemo(() => {
    let result = [...formulas]
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter(
        (f) =>
          String(f.line_no).includes(q) ||
          String(f.start_line).includes(q) ||
          String(f.end_line).includes(q) ||
          f.desc.toLowerCase().includes(q)
      )
    }
    result.sort((a, b) => a.line_no - b.line_no)
    return result
  }, [formulas, search])

  const totalPages = Math.max(1, Math.ceil(filteredFormulas.length / PAGE_SIZE))
  const paginatedFormulas = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredFormulas.slice(start, start + PAGE_SIZE)
  }, [filteredFormulas, page])

  const handleOpenAdd = () => {
    const maxLine = formulas.length > 0 ? Math.max(...formulas.map((f) => f.line_no)) : 80
    setLineNo(maxLine + 10)
    setStartLine(20)
    setEndLine(maxLine)
    setOperation("+")
    setDesc("")
    setDialogMode("ADD")
    setDialogOpen(true)
  }

  const handleOpenEdit = (item: FormulaItem) => {
    setLineNo(item.line_no)
    setStartLine(item.start_line)
    setEndLine(item.end_line)
    setOperation(item.operation || "+")
    setDesc(item.desc)
    setDialogMode("EDIT")
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!desc.trim()) {
      alert("กรุณาระบุคำอธิบายสูตรยอดรวม")
      return
    }
    setSaving(true)
    try {
      const payload = {
        line_no: lineNo,
        start_line: startLine,
        end_line: endLine,
        operation: operation,
        desc: desc.trim(),
        report_code: reportCode,
      }
      const res = await fetch("/api/v1/finance/setup/formulas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        setActionMsg(dialogMode === "ADD" ? `บันทึกสูตรบรรทัด ${lineNo} เรียบร้อยแล้ว` : `แก้ไขสูตรบรรทัด ${lineNo} เรียบร้อยแล้ว`)
        setDialogOpen(false)
        fetchFormulas()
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
    if (!confirm(`คุณต้องการลบสูตรคำนวณบรรทัดที่ ${targetLineNo} หรือไม่?`)) return
    try {
      const res = await fetch(`/api/v1/finance/setup/formulas/${targetLineNo}?report_code=${reportCode}`, {
        method: "DELETE",
      })
      if (res.ok) {
        setActionMsg(`ลบสูตรคำนวณบรรทัดที่ ${targetLineNo} เรียบร้อยแล้ว`)
        fetchFormulas()
        setTimeout(() => setActionMsg(null), 3000)
      } else {
        alert("เกิดข้อผิดพลาดในการลบรายการ")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการลบรายการ")
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-slate-50/50">
      {/* Top Header Bar per AGENTS.md Rule 10 */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-slate-900 text-rose-400 shadow-sm">
            FNM130C
          </span>
          <h1 className="text-sm font-bold text-slate-900 leading-none">
            บันทึกบรรทัดรายงานยอดรวม (Maintain Subtotal & Summary Formulas)
          </h1>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-300 hidden sm:inline-flex bg-slate-50">
            ISZLIB/GLSRC (FNM130 / GSKRM3)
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
            เพิ่มสูตรใหม่ (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchFormulas}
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
          <span>กำหนดสูตรผลรวมยอดระหว่างบรรทัดสำหรับรูปแบบงบ {reportCode}</span>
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
            placeholder="ค้นหาลำดับบรรทัด หรือคำอธิบาย..."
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
                <TableHead className="w-28 text-center text-[11px] font-bold text-slate-700 py-1 px-2">บรรทัดผลลัพธ์</TableHead>
                <TableHead className="w-28 text-center text-[11px] font-bold text-slate-700 py-1 px-2">เริ่มจากบรรทัด</TableHead>
                <TableHead className="w-28 text-center text-[11px] font-bold text-slate-700 py-1 px-2">ถึงบรรทัด</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1 px-2">เครื่องหมาย</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 py-1 px-2.5">คำอธิบายสูตรยอดรวม</TableHead>
                <TableHead className="w-24 text-center text-[11px] font-bold text-slate-700 py-1 px-2">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดสูตรการคำนวณ...
                  </TableCell>
                </TableRow>
              ) : paginatedFormulas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการสูตรการคำนวณ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedFormulas.map((item, idx) => {
                  const isSelected = selectedIdx === idx
                  return (
                    <TableRow
                      key={item.line_no}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => handleOpenEdit(item)}
                      className={`h-8 cursor-pointer text-xs border-b border-slate-100 transition-colors ${
                        isSelected ? "bg-rose-50/70" : "hover:bg-slate-50/80"
                      }`}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-400">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-red-700">
                        {item.line_no}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-slate-800">
                        {item.start_line}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-slate-800">
                        {item.end_line}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className="font-mono text-xs font-bold px-2 py-0.5 bg-slate-50 border-slate-300 text-slate-800"
                        >
                          {item.operation}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900">
                        {item.desc}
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
            <span className="font-mono font-bold text-slate-900">{filteredFormulas.length}</span>{" "}
            สูตรคำนวณ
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

      {/* Modal Dialog Add/Edit Formula */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md bg-white p-5">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-rose-400">
                {dialogMode === "ADD" ? "F1" : "F5"}
              </span>
              {dialogMode === "ADD" ? "เพิ่มสูตรยอดรวมใหม่" : `แก้ไขสูตรบรรทัดที่ ${lineNo}`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">บรรทัดผลลัพธ์ยอดรวม (Line No.):</label>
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">เริ่มจากบรรทัด (From Line):</label>
                <Input
                  type="number"
                  value={startLine}
                  onChange={(e) => setStartLine(Number(e.target.value))}
                  className="h-8 text-xs font-mono bg-white border-slate-300"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">ถึงบรรทัด (To Line):</label>
                <Input
                  type="number"
                  value={endLine}
                  onChange={(e) => setEndLine(Number(e.target.value))}
                  className="h-8 text-xs font-mono bg-white border-slate-300"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">เครื่องหมายการคำนวณ:</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "+", label: "+ (บวกยอดรวมช่วงบรรทัด)" },
                  { id: "-", label: "- (หักยอดรวมช่วงบรรทัด)" },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setOperation(op.id)}
                    className={`h-8 text-xs rounded border transition-colors ${
                      operation === op.id
                        ? "bg-slate-900 text-white font-bold border-slate-900"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-300"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">คำอธิบายสูตรยอดรวม:</label>
              <Input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                maxLength={50}
                placeholder="เช่น รวมสินทรัพย์หมุนเวียน"
                className="h-8 text-xs bg-white border-slate-300"
              />
            </div>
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
