"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  Edit2,
  CheckCircle2,
  XCircle,
  FolderTree,
  Printer,
} from "lucide-react"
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
import { formatCurrency, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"

interface RegistrationRateItem {
  record_no: number
  branch_code: string
  code_no: string
  product_code: string
  thai_name: string
  expense_reg: number
  expense_other: number
  income_reg: number
  status: string
  raw_status: string
}

const PAGE_SIZE = 10

export default function RGM110CPage() {
  const router = useRouter()

  // State
  const [items, setItems] = useState<RegistrationRateItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [selectedBranch, setSelectedBranch] = useState("00")
  const [page, setPage] = useState(1)
  const [selectedRow, setSelectedRow] = useState<RegistrationRateItem | null>(null)

  // Modal State
  const [openModal, setOpenModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Form Fields (Rule 5: No dummy placeholders, Real initial values)
  const [formBranch, setFormBranch] = useState("00")
  const [formCodeNo, setFormCodeNo] = useState("")
  const [formProductCode, setFormProductCode] = useState("")
  const [formThaiName, setFormThaiName] = useState("")
  const [formExpenseReg, setFormExpenseReg] = useState<number>(0)
  const [formExpenseOther, setFormExpenseOther] = useState<number>(0)
  const [formIncomeReg, setFormIncomeReg] = useState<number>(0)
  const [formStatus, setFormStatus] = useState("A")

  // Fetch rates
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      if (statusFilter !== "all") q.set("status", statusFilter)
      if (selectedBranch !== "ALL") q.set("branch_code", selectedBranch)
      q.set("limit", "500")

      const res = await fetch(`/api/v1/registration/rates?${q.toString()}`)
      if (!res.ok) throw new Error("HTTP " + res.status)
      const data = await res.json()
      setItems(data.items || [])
    } catch (e) {
      console.error("Error fetching registration rates:", e)
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, selectedBranch])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Reset page when filter or search changes (Rule 7)
  const handleSearchChange = (val: string) => {
    setSearch(val)
    setPage(1)
  }

  const handleStatusFilterChange = (val: string) => {
    setStatusFilter(val)
    setPage(1)
  }

  // Filtered & Sorted items (Rule 6: EBCDIC Collation)
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => as400SortCompare(a.code_no, b.code_no))
  }, [items])

  // Pagination calculation (Rule 7 & 12)
  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedItems.slice(start, start + PAGE_SIZE)
  }, [sortedItems, page])

  // Total sums
  const totalExpenseRegSum = useMemo(() => {
    return sortedItems.reduce((acc, it) => acc + (it.expense_reg || 0), 0)
  }, [sortedItems])

  const totalExpenseOtherSum = useMemo(() => {
    return sortedItems.reduce((acc, it) => acc + (it.expense_other || 0), 0)
  }, [sortedItems])

  const totalIncomeRegSum = useMemo(() => {
    return sortedItems.reduce((acc, it) => acc + (it.income_reg || 0), 0)
  }, [sortedItems])

  // Open Add Modal
  const handleOpenAdd = () => {
    setIsEditMode(false)
    setFormBranch(selectedBranch !== "ALL" ? selectedBranch : "00")
    setFormCodeNo("")
    setFormProductCode("")
    setFormThaiName("")
    setFormExpenseReg(0)
    setFormExpenseOther(0)
    setFormIncomeReg(0)
    setFormStatus("A")
    setOpenModal(true)
  }

  // Open Edit Modal (Double-click or F5)
  const handleOpenEdit = (item: RegistrationRateItem) => {
    setIsEditMode(true)
    setFormBranch(item.branch_code || "00")
    setFormCodeNo(item.code_no)
    setFormProductCode(item.product_code || "")
    setFormThaiName(item.thai_name || "")
    setFormExpenseReg(item.expense_reg || 0)
    setFormExpenseOther(item.expense_other || 0)
    setFormIncomeReg(item.income_reg || 0)
    setFormStatus(item.raw_status || "A")
    setSelectedRow(item)
    setOpenModal(true)
  }

  // Save Rate
  const handleSave = async () => {
    if (!formCodeNo.trim()) {
      alert("กรุณากรอกรหัสค่าใช้จ่าย")
      return
    }
    if (!formThaiName.trim()) {
      alert("กรุณากรอกชื่อรายการค่าธรรมเนียม")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_code: formBranch,
          code_no: formCodeNo.trim(),
          product_code: formProductCode.trim(),
          thai_name: formThaiName.trim(),
          expense_reg: formExpenseReg,
          expense_other: formExpenseOther,
          income_reg: formIncomeReg,
          status: formStatus,
        }),
      })

      if (res.ok) {
        setOpenModal(false)
        await fetchData()
      } else {
        const err = await res.json()
        alert(err.detail || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเครือข่าย")
    } finally {
      setSubmitting(false)
    }
  }

  // Toggle Status directly
  const handleToggleStatus = async (item: RegistrationRateItem) => {
    try {
      const res = await fetch(`/api/v1/registration/rates/${item.code_no}/toggle-status`, {
        method: "POST",
      })
      if (res.ok) {
        await fetchData()
      } else {
        const err = await res.json()
        alert(err.detail || "ไม่สามารถเปลี่ยนสถานะได้")
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเครือข่าย")
    }
  }

  // Excel Export
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "RGM110C",
      reportTitle: "รหัสเริ่มต้นของระบบทะเบียน (Registration Rate Setup)",
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": selectedBranch === "00" ? "00 — สำนักงานใหญ่" : selectedBranch,
        "สถานะ": statusFilter === "all" ? "ทั้งหมด" : statusFilter === "A" ? "ใช้งาน" : "ยกเลิก",
      },
      headers: [
        "ลำดับ",
        "รหัสค่าใช้จ่าย",
        "รหัสสินค้า/รุ่นรถ",
        "ชื่อรายการค่าธรรมเนียม",
        "ค่าจดทะเบียน (ต้นทุน)",
        "ค่าใช้จ่ายอื่นๆ",
        "ค่าบริการ/รายได้",
        "สถานะ",
      ],
      rows: sortedItems.map((it, idx) => [
        idx + 1,
        it.code_no,
        it.product_code || "-",
        it.thai_name,
        it.expense_reg,
        it.expense_other,
        it.income_reg,
        it.status,
      ]),
      summary: {
        "จำนวนรายการ": sortedItems.length,
        "ค่าจดทะเบียนรวม": totalExpenseRegSum,
        "ค่าใช้จ่ายอื่นๆ รวม": totalExpenseOtherSum,
        "ค่าบริการรวม": totalIncomeRegSum,
      },
    })
  }

  // Keyboard navigation & F-Keys listener (Rule 10)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (openModal) {
        if (e.key === "Escape" || e.key === "F12") {
          e.preventDefault()
          setOpenModal(false)
        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          handleSave()
        }
        return
      }

      if (e.key === "F1" || e.key === "F6") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/registration")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) handleOpenEdit(selectedRow)
      } else if (e.key === "F8") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F9") {
        e.preventDefault()
        fetchData()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [openModal, selectedRow, handleExportExcel, fetchData, router, formCodeNo, formThaiName])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      {/* 1. Header Bar */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <FolderTree className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 leading-tight">
                  RGM110C - ปรับปรุงรหัสเริ่มต้นของระบบทะเบียน
                </h1>
                <Badge variant="outline" className="text-[11px] font-mono text-emerald-700 border-emerald-300 bg-emerald-50">
                  Registration Rate Setup
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                ISZLIB/REGSRC/RGM110 • แฟ้มข้อมูลอัตราค่าธรรมเนียมและค่าบริการจดทะเบียน (PAYCDE)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5 shadow-sm"
              onClick={handleOpenAdd}
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มรหัสใหม่ (F1)
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 border-slate-300"
              onClick={handleExportExcel}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Excel (F8)
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 border-slate-300"
              onClick={fetchData}
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช (F9)
            </Button>
          </div>
        </div>

        {/* 2. Filter Bar (Rule 5: No isolated numbers, company and branch Thai names) */}
        <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <span className="font-bold text-red-700 dark:text-red-400 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                99 — บ.ระยองอีซูซุเซลส์ จก.
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <select
                value={selectedBranch}
                onChange={(e) => {
                  setSelectedBranch(e.target.value)
                  setPage(1)
                }}
                className="h-7 px-2 text-xs font-bold text-red-700 dark:text-red-400 rounded border border-red-200 bg-red-50"
              >
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขาแกลง</option>
                <option value="ALL">ทุกสาขา (All Branches)</option>
              </select>
            </div>

            {/* Search Input (Rule 5: Clean, no dummy placeholder) */}
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="h-7 text-xs pl-8 bg-white border-slate-300"
              />
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">สถานะ:</span>
              <select
                value={statusFilter}
                onChange={(e) => handleStatusFilterChange(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-slate-300 bg-white"
              >
                <option value="all">ทั้งหมด (All)</option>
                <option value="A">ใช้งาน (Active)</option>
                <option value="I">ยกเลิก (Inactive)</option>
              </select>
            </div>
          </div>

          {/* Right Metrics */}
          <div className="flex items-center gap-4 text-xs font-mono text-slate-600">
            <span>
              จำนวน: <strong className="text-slate-900">{sortedItems.length}</strong> รายการ
            </span>
            <span>
              ค่าจดทะเบียนรวม: <strong className="text-emerald-700">{formatCurrency(totalExpenseRegSum)}</strong> บาท
            </span>
            <span>
              ค่าบริการรวม: <strong className="text-blue-700">{formatCurrency(totalIncomeRegSum)}</strong> บาท
            </span>
          </div>
        </div>
      </div>

      {/* 3. Main Data Table (Rule 11: Double click to edit, Bounded viewport container) */}
      <div className="flex-1 min-h-0 overflow-auto p-4 flex flex-col">
        <div className="text-[11px] text-slate-500 mb-1 flex items-center justify-between">
          <span>(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล • กด F5 เพื่อแก้ไขรายการที่เลือก)</span>
          <span>แสดงหน้า {page} จากทั้งหมด {totalPages} หน้า</span>
        </div>

        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow className="border-b border-slate-200">
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-700">#</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">รหัสค่าใช้จ่าย</TableHead>
                  <TableHead className="w-36 text-center text-xs font-semibold text-slate-700">รหัสสินค้า / รุ่นรถ</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700">ชื่อรายการค่าธรรมเนียม</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold text-slate-700">ค่าจดทะเบียน (ต้นทุน)</TableHead>
                  <TableHead className="w-32 text-right text-xs font-semibold text-slate-700">ค่าใช้จ่ายอื่นๆ</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold text-slate-700">ค่าบริการ / รายได้</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-slate-400">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>กำลังโหลดข้อมูลรหัสเริ่มต้นระบบทะเบียน...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-slate-400">
                      ไม่พบข้อมูลรหัสเริ่มต้นระบบทะเบียน
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedItems.map((item, idx) => {
                    const isSelected = selectedRow?.code_no === item.code_no
                    return (
                      <TableRow
                        key={item.code_no}
                        onClick={() => setSelectedRow(item)}
                        onDoubleClick={() => handleOpenEdit(item)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-emerald-50/70 dark:bg-emerald-950/30" : "hover:bg-slate-50"
                        }`}
                      >
                        <TableCell className="text-center font-mono text-xs text-slate-500">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-xs text-red-700 dark:text-red-400">
                          {item.code_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs text-blue-700">
                          {item.product_code || "-"}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-800">
                          {item.thai_name}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-slate-900 font-semibold">
                          {formatCurrency(item.expense_reg)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-amber-700">
                          {formatCurrency(item.expense_other)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-emerald-700 font-bold">
                          {formatCurrency(item.income_reg)}
                        </TableCell>
                        <TableCell className="text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleToggleStatus(item)
                            }}
                            title="คลิกเพื่อสลับสถานะ"
                          >
                            <Badge
                              variant="outline"
                              className={`text-[11px] font-medium cursor-pointer transition-all hover:scale-105 ${
                                item.raw_status === "A"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                                  : "bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200"
                              }`}
                            >
                              {item.raw_status === "A" ? (
                                <span className="flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  ใช้งาน
                                </span>
                              ) : (
                                <span className="flex items-center gap-1">
                                  <XCircle className="w-3 h-3 text-slate-400" />
                                  ยกเลิก
                                </span>
                              )}
                            </Badge>
                          </button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* 4. Single-Line Sticky Footer Bar (Rule 10: F3 Exit always at bottom right) */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 flex items-center justify-between text-xs select-none">
        {/* Left: Pagination Controls */}
        <div className="flex items-center gap-2">
          <span className="text-slate-500">
            แสดงหน้า <strong className="text-slate-800 font-mono">{page}</strong> จากทั้งหมด{" "}
            <strong className="text-slate-800 font-mono">{totalPages}</strong> (จำนวน{" "}
            <strong className="text-slate-800 font-mono">{sortedItems.length}</strong> รายการ)
          </span>
          <div className="flex items-center gap-1 ml-2">
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Center / Action Function Keys */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
            onClick={handleOpenAdd}
          >
            <Plus className="w-3 h-3" />
            เพิ่มรหัสใหม่ (F1)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 border-slate-300"
            onClick={() => {
              if (selectedRow) handleOpenEdit(selectedRow)
              else alert("กรุณาเลือกรายการที่ต้องการแก้ไขก่อน")
            }}
          >
            <Edit2 className="w-3 h-3 text-slate-600" />
            แก้ไขรายการ (F5)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 border-slate-300"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
            ส่งออก Excel (F8)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 border-slate-300"
            onClick={fetchData}
          >
            <RefreshCw className="w-3 h-3 text-slate-600" />
            รีเฟรช (F9)
          </Button>
        </div>

        {/* Right: Exit F3 Button */}
        <div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-3 gap-1 border-slate-300 hover:bg-slate-100 text-slate-700"
            onClick={() => router.push("/registration")}
          >
            <LogOut className="h-3.5 w-3.5 text-slate-500" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* 5. Add / Edit Rate Modal (Rule 9: showClose={false}, Fixed Header & Footer) */}
      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent
          showClose={false}
          className="max-w-lg p-0 overflow-hidden rounded-xl border border-slate-200 shadow-2xl bg-white"
        >
          {/* Modal Header */}
          <DialogHeader className="shrink-0 px-5 py-3.5 bg-slate-50/80 border-b border-slate-100 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                RGM110
              </span>
              <DialogTitle className="text-sm font-bold text-slate-900">
                {isEditMode ? "แก้ไขรหัสค่าธรรมเนียมทะเบียน" : "เพิ่มรหัสค่าธรรมเนียมทะเบียนใหม่"}
              </DialogTitle>
            </div>

            {/* Status Toggle Switch (Rule 5) */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFormStatus((s) => (s === "A" ? "I" : "A"))}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all border ${
                  formStatus === "A"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300 shadow-sm"
                    : "bg-slate-100 text-slate-500 border-slate-300"
                }`}
              >
                {formStatus === "A" ? "สถานะ: ใช้งาน (Active)" : "สถานะ: ยกเลิก (Inactive)"}
              </button>
            </div>
          </DialogHeader>

          {/* Modal Body (Internal Scroll) */}
          <div id="rgm110-print-voucher" className="p-5 space-y-4 text-xs overflow-y-auto max-h-[75vh] bg-white">
            {/* Header for Print only */}
            <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
              <div className="font-bold text-base text-slate-900">บริษัท ระยองอีซูซุเซลส์ จำกัด</div>
              <div className="text-xs text-slate-600">สำนักงานใหญ่ (00) — 99 บ.ระยองอีซูซุเซลส์ จก.</div>
              <div className="font-bold text-sm text-emerald-800 mt-1">
                กำหนดอัตราค่าใช้จ่ายและค่าบริการงานทะเบียน (RGM110C)
              </div>
            </div>

            {/* Branch and Code No */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[11px] text-slate-600 font-semibold">สาขา</Label>
                <div className="h-8 px-2.5 flex items-center font-bold text-red-700 dark:text-red-400 bg-red-50 border border-red-200 rounded mt-1">
                  00 — สำนักงานใหญ่
                </div>
              </div>

              <div>
                <Label className="text-[11px] text-slate-600 font-semibold">
                  รหัสค่าใช้จ่าย <span className="text-red-500">*</span>
                </Label>
                <Input
                  value={formCodeNo}
                  onChange={(e) => setFormCodeNo(e.target.value.toUpperCase())}
                  disabled={isEditMode}
                  maxLength={5}
                  className={`h-8 text-xs font-mono font-bold mt-1 ${
                    isEditMode
                      ? "text-red-700 dark:text-red-400 bg-slate-50 border-slate-200 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : "bg-white border-slate-300 text-slate-900"
                  }`}
                />
              </div>
            </div>

            {/* Product Code / Vehicle Model */}
            <div>
              <Label className="text-[11px] text-slate-600 font-semibold">
                รหัสสินค้า / รุ่นรถ (Product Code)
              </Label>
              <Input
                value={formProductCode}
                onChange={(e) => setFormProductCode(e.target.value)}
                maxLength={20}
                className="h-8 text-xs font-mono mt-1 bg-white border-slate-300"
              />
            </div>

            {/* Thai Name */}
            <div>
              <Label className="text-[11px] text-slate-600 font-semibold">
                ชื่อรายการค่าธรรมเนียม <span className="text-red-500">*</span>
              </Label>
              <Input
                value={formThaiName}
                onChange={(e) => setFormThaiName(e.target.value)}
                maxLength={40}
                className="h-8 text-xs mt-1 bg-white border-slate-300"
              />
            </div>

            {/* Rate Amounts (Rule 5: real numeric values with auto select-all) */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <div className="text-[11px] font-bold text-slate-700">กำหนดอัตราค่าใช้จ่ายและค่าบริการ</div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-[11px] text-slate-600 font-medium">ค่าจดทะเบียน (ต้นทุน)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formExpenseReg}
                    onChange={(e) => setFormExpenseReg(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right mt-1 bg-white border-slate-300"
                  />
                </div>

                <div>
                  <Label className="text-[11px] text-slate-600 font-medium">ค่าใช้จ่ายอื่นๆ</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formExpenseOther}
                    onChange={(e) => setFormExpenseOther(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right mt-1 bg-white border-slate-300"
                  />
                </div>

                <div>
                  <Label className="text-[11px] text-slate-600 font-medium">ค่าบริการ/รายได้</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formIncomeReg}
                    onChange={(e) => setFormIncomeReg(parseFloat(e.target.value) || 0)}
                    onFocus={(e) => e.target.select()}
                    className="h-8 text-xs font-mono text-right font-bold text-emerald-700 mt-1 bg-white border-slate-300"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <DialogFooter className="shrink-0 px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs px-3 border-slate-300"
                onClick={() => setOpenModal(false)}
              >
                ยกเลิก (F12)
              </Button>
              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs px-2.5 gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-100"
                  onClick={() => {
                    printElement("rgm110-print-voucher", `RGM110C - อัตราค่าธรรมเนียม ${formCodeNo}`)
                  }}
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  พิมพ์ใบกำหนดอัตรา (Print)
                </Button>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs px-4 bg-emerald-700 hover:bg-emerald-800 text-white"
              onClick={handleSave}
              disabled={submitting}
            >
              {submitting ? "กำลังบันทึก..." : "บันทึกข้อมูล (Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
