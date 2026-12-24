"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit2,
  FileSpreadsheet,
  FolderOpen,
  FolderTree,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { as400SortCompare, cn, formatCurrency } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  AddBranchModal,
  ConfirmDeleteModal,
  RateFormModal,
} from "./Rgm110Modals"
import {
  AvailableBranchOption,
  BranchHeaderItem,
  RegRateDetailItem,
} from "./types"

const API_BASE = "/api/v1/registration/rgm110c"
const PAGE_SIZE = 10

export default function RGM110CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [branches, setBranches] = useState<BranchHeaderItem[]>([])
  const [availableBranches, setAvailableBranches] = useState<AvailableBranchOption[]>([])
  const [selectedBranch, setSelectedBranch] = useState<BranchHeaderItem | null>(null)
  const [rates, setRates] = useState<RegRateDetailItem[]>([])
  const [loading, setLoading] = useState(true)
  const [branchSearch, setBranchSearch] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [pageError, setPageError] = useState<string | null>(null)

  const [openAddBranch, setOpenAddBranch] = useState(false)
  const [editBranchItem, setEditBranchItem] = useState<BranchHeaderItem | null>(null)
  const [openRateModal, setOpenRateModal] = useState(false)
  const [editRateItem, setEditRateItem] = useState<RegRateDetailItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "branch"; branch: BranchHeaderItem }
    | { kind: "rate"; rate: RegRateDetailItem }
    | null
  >(null)

  const handleExitProgram = useCallback(() => {
    clearGuard()
    router.push("/registration")
  }, [clearGuard, router])

  const fetchBranches = useCallback(async (focusCode?: string) => {
    setLoading(true)
    setPageError(null)
    try {
      const res = await fetch(`${API_BASE}/branches`)
      if (!res.ok) throw new Error("โหลดข้อมูลสาขาไม่สำเร็จ")
      const data = await res.json()
      const sorted: BranchHeaderItem[] = [...(data.items || [])].sort((a, b) =>
        as400SortCompare(a.branch_code, b.branch_code)
      )
      setBranches(sorted)
      setAvailableBranches(data.available_branches || [])
      if (focusCode) {
        const idx = sorted.findIndex((b) => b.branch_code === focusCode)
        if (idx >= 0) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
          setSelectedIdx(idx % PAGE_SIZE)
        }
      } else {
        const maxP = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
        setPage((p) => Math.min(p, maxP))
      }
    } catch (e: any) {
      setPageError(e?.message || "ไม่สามารถโหลดข้อมูลสาขาได้")
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchBranchRates = useCallback(async (brnCode: string, q: string, focusCodeNo?: string) => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams()
      if (q.trim()) qs.set("search", q.trim())
      const res = await fetch(`${API_BASE}/branches/${encodeURIComponent(brnCode)}/rates?${qs.toString()}`)
      if (!res.ok) throw new Error("โหลดข้อมูลอัตราค่าทะเบียนไม่สำเร็จ")
      const data = await res.json()
      const list: RegRateDetailItem[] = data.items || []
      setRates(list)
      if (focusCodeNo) {
        const idx = list.findIndex((r) => r.code_no === focusCodeNo)
        if (idx >= 0) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
          setSelectedIdx(idx % PAGE_SIZE)
        }
      } else {
        const maxP = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
        setPage((p) => Math.min(p, maxP))
      }
    } catch (e: any) {
      setPageError(e?.message || "ไม่สามารถโหลดข้อมูลอัตราค่าทะเบียนได้")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!selectedBranch) fetchBranches()
  }, [selectedBranch, fetchBranches])

  useEffect(() => {
    if (!selectedBranch) return
    const timer = setTimeout(() => {
      fetchBranchRates(selectedBranch.branch_code, search)
    }, 150)
    return () => clearTimeout(timer)
  }, [selectedBranch, search, fetchBranchRates])

  const filteredBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase()
    if (!q) return branches
    return branches.filter((b) =>
      `${b.branch_code} ${b.thai_name} ${b.eng_name}`.toLowerCase().includes(q)
    )
  }, [branches, branchSearch])

  const activeListLength = selectedBranch ? rates.length : filteredBranches.length
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE))

  const pagedBranches = useMemo(
    () => filteredBranches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredBranches, page]
  )
  const pagedRates = useMemo(
    () => rates.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [rates, page]
  )

  const currentPageLen = selectedBranch ? pagedRates.length : pagedBranches.length
  useEffect(() => {
    setSelectedIdx((idx) => (currentPageLen === 0 ? 0 : Math.min(idx, currentPageLen - 1)))
  }, [currentPageLen, page])

  const selectedBranchRow = !selectedBranch ? pagedBranches[selectedIdx] || null : null
  const selectedRateRow = selectedBranch ? pagedRates[selectedIdx] || null : null

  const openBranchDetail = useCallback((brn: BranchHeaderItem) => {
    setSelectedBranch(brn)
    setSearch("")
    setPage(1)
    setSelectedIdx(0)
  }, [])

  const handleExportExcel = useCallback(() => {
    if (!selectedBranch || rates.length === 0) return
    exportReportToExcel({
      reportCode: "อัตราค่าธรรมเนียมทะเบียน",
      reportTitle: `รหัสเริ่มต้นของระบบทะเบียน สาขา ${selectedBranch.branch_code} — ${selectedBranch.thai_name}`,
      params: { "สาขา": `${selectedBranch.branch_code} — ${selectedBranch.thai_name}` },
      headers: ["ลำดับ", "รหัส", "รหัสสินค้า / รุ่นรถ", "ชื่อรุ่นรถ", "ค่าจดทะเบียน", "ค่าใช้จ่ายอื่น", "ค่ารับ / รายได้"],
      rows: rates.map((r, i) => [
        i + 1,
        r.code_no,
        r.product_code,
        r.thai_name,
        r.expense_reg,
        r.expense_other,
        r.income_reg,
      ]),
    })
  }, [selectedBranch, rates])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (openAddBranch || openRateModal || deleteTarget) return
      const tag = (e.target as HTMLElement)?.tagName
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
      if (e.key === "ArrowDown" && currentPageLen > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(currentPageLen - 1, i + 1))
      } else if (e.key === "ArrowUp" && currentPageLen > 0) {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter" && !inInput) {
        if (!selectedBranch && selectedBranchRow) {
          e.preventDefault()
          openBranchDetail(selectedBranchRow)
        } else if (selectedBranch && selectedRateRow) {
          e.preventDefault()
          setEditRateItem(selectedRateRow)
          setOpenRateModal(true)
        }
      } else if (e.key === "F1" || (!selectedBranch && e.key === "F6")) {
        e.preventDefault()
        if (selectedBranch) {
          setEditRateItem(null)
          setOpenRateModal(true)
        } else {
          setEditBranchItem(null)
          setOpenAddBranch(true)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExitProgram()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (!selectedBranch && selectedBranchRow) {
          setEditBranchItem(selectedBranchRow)
          setOpenAddBranch(true)
        } else if (selectedBranch && selectedRateRow) {
          setEditRateItem(selectedRateRow)
          setOpenRateModal(true)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (!selectedBranch && selectedBranchRow) {
          setDeleteTarget({ kind: "branch", branch: selectedBranchRow })
        } else if (selectedBranch && selectedRateRow) {
          setDeleteTarget({ kind: "rate", rate: selectedRateRow })
        }
      } else if (e.key === "F12" && selectedBranch) {
        e.preventDefault()
        setSelectedBranch(null)
        setSearch("")
        setPage(1)
        setSelectedIdx(0)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [
    openAddBranch, openRateModal, deleteTarget, selectedBranch, currentPageLen,
    selectedBranchRow, selectedRateRow, openBranchDetail, handleExitProgram,
  ])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const url =
      deleteTarget.kind === "branch"
        ? `${API_BASE}/branches/${encodeURIComponent(deleteTarget.branch.branch_code)}`
        : `${API_BASE}/branches/${encodeURIComponent(deleteTarget.rate.branch_code)}/rates/${encodeURIComponent(deleteTarget.rate.code_no)}`
    const res = await fetch(url, { method: "DELETE" })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.detail || "ไม่สามารถลบข้อมูลได้")
    if (deleteTarget.kind === "branch") {
      await fetchBranches()
    } else if (selectedBranch) {
      await fetchBranchRates(selectedBranch.branch_code, search)
    }
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
            <FolderTree className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              ปรับปรุงรหัสเริ่มต้นของระบบทะเบียน
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedBranch
                ? `อัตราค่าธรรมเนียมและค่าบริการจดทะเบียน — สาขา ${selectedBranch.branch_code} — ${selectedBranch.thai_name}`
                : "เลือกรหัสสาขาเพื่อกำหนดอัตราค่าธรรมเนียมและค่าบริการจดทะเบียนตามรุ่นรถ"}
            </p>
          </div>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            {selectedBranch && (
              <span className="font-semibold text-slate-700">
                สาขา: <span className="text-emerald-700">{selectedBranch.branch_code} — {selectedBranch.thai_name}</span>
              </span>
            )}
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ค้นหา:</label>
              <div className="relative w-72">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={selectedBranch ? search : branchSearch}
                  onChange={(e) => {
                    if (selectedBranch) setSearch(e.target.value)
                    else setBranchSearch(e.target.value)
                    setPage(1)
                    setSelectedIdx(0)
                  }}
                  placeholder={selectedBranch ? "ค้นหารหัส, รุ่นรถ, ชื่อไทย..." : "ค้นหารหัสสาขา หรือชื่อสาขา..."}
                  className="h-7 text-xs pl-8 bg-white border-slate-300"
                />
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500">
            {selectedBranch
              ? "(ดับเบิลคลิกที่แถวหรือกด Enter เพื่อแก้ไขข้อมูล)"
              : "(ดับเบิลคลิกที่แถวหรือกด Enter เพื่อจัดการอัตราในสาขา)"}
          </div>
        </div>

        {pageError && (
          <div className="mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          {!selectedBranch ? (
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 z-10">
                <TableRow className="h-8 border-b border-slate-200">
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-700">#</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700">รหัสสาขา</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700">ชื่อสาขา (ไทย)</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700">ชื่อสาขา (อังกฤษ)</TableHead>
                  <TableHead className="w-40 text-center text-xs font-semibold text-slate-700">จำนวนอัตราที่กำหนด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      กำลังโหลดข้อมูลสาขา...
                    </TableCell>
                  </TableRow>
                ) : pagedBranches.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-32 text-center text-xs text-slate-400">
                      ยังไม่มีรหัสสาขาในระบบ กดปุ่ม &ldquo;เพิ่มรหัสสาขา (F1)&rdquo; ด้านล่างเพื่อเริ่มต้น
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedBranches.map((brn, idx) => (
                    <TableRow
                      key={brn.branch_code}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => openBranchDetail(brn)}
                      className={cn(
                        "cursor-pointer hover:bg-blue-50/70 text-xs border-b border-slate-100",
                        idx === selectedIdx && "bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900">{brn.branch_code}</TableCell>
                      <TableCell className="font-medium text-slate-800">{brn.thai_name || "-"}</TableCell>
                      <TableCell className="text-slate-600">{brn.eng_name || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-semibold text-emerald-700">{brn.rate_count} รายการ</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 z-10">
                <TableRow className="h-8 border-b border-slate-200">
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-700">#</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700">รหัส</TableHead>
                  <TableHead className="w-36 text-center text-xs font-semibold text-slate-700">รหัสสินค้า / รุ่นรถ</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700">ชื่อรุ่นรถ</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold text-slate-700">ค่าจดทะเบียน</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold text-slate-700">ค่าใช้จ่ายอื่น</TableHead>
                  <TableHead className="w-36 text-right text-xs font-semibold text-slate-700">ค่ารับ / รายได้</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      กำลังโหลดรายการอัตราค่าทะเบียน...
                    </TableCell>
                  </TableRow>
                ) : pagedRates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                      ไม่พบรายการอัตราค่าทะเบียนในสาขานี้
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedRates.map((rt, idx) => (
                    <TableRow
                      key={rt.code_no}
                      onClick={() => setSelectedIdx(idx)}
                      onDoubleClick={() => {
                        setEditRateItem(rt)
                        setOpenRateModal(true)
                      }}
                      className={cn(
                        "cursor-pointer hover:bg-blue-50/70 text-xs border-b border-slate-100",
                        idx === selectedIdx && "bg-blue-50/80 shadow-[inset_3px_0_0_0_#2563eb]"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900">{rt.code_no}</TableCell>
                      <TableCell className="text-center font-mono text-blue-700 font-semibold">{rt.product_code}</TableCell>
                      <TableCell className="font-medium text-slate-800">{rt.thai_name}</TableCell>
                      <TableCell className="text-right font-mono text-slate-900">{formatCurrency(rt.expense_reg)}</TableCell>
                      <TableCell className="text-right font-mono text-amber-700">{formatCurrency(rt.expense_other)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">{formatCurrency(rt.income_reg)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex items-center justify-between text-slate-600">
          <span>
            ทั้งหมด <strong className="text-slate-900 font-mono">{activeListLength}</strong> รายการ (แสดงหน้าละ 10 แถว)
          </span>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedIdx(0) }}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => { setPage((p) => Math.min(totalPages, p + 1)); setSelectedIdx(0) }}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-2 shrink-0">
            {selectedBranch ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1.5 border-slate-300"
                onClick={() => {
                  setSelectedBranch(null)
                  setSearch("")
                  setPage(1)
                  setSelectedIdx(0)
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                กลับหน้ารายการสาขา (F12)
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                disabled={!selectedBranchRow}
                onClick={() => selectedBranchRow && openBranchDetail(selectedBranchRow)}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                จัดการอัตรา (Enter)
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={selectedBranch ? !selectedRateRow : !selectedBranchRow}
              onClick={() => {
                if (selectedBranch && selectedRateRow) {
                  setEditRateItem(selectedRateRow)
                  setOpenRateModal(true)
                } else if (!selectedBranch && selectedBranchRow) {
                  setEditBranchItem(selectedBranchRow)
                  setOpenAddBranch(true)
                }
              }}
            >
              <Edit2 className="w-3.5 h-3.5" />
              แก้ไข (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-rose-200 text-rose-600 hover:bg-rose-50"
              disabled={selectedBranch ? !selectedRateRow : !selectedBranchRow}
              onClick={() => {
                if (selectedBranch && selectedRateRow) setDeleteTarget({ kind: "rate", rate: selectedRateRow })
                else if (!selectedBranch && selectedBranchRow) setDeleteTarget({ kind: "branch", branch: selectedBranchRow })
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              ลบ (F8)
            </Button>
            {selectedBranch && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                onClick={handleExportExcel}
                disabled={rates.length === 0}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                ส่งออก Excel
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
              onClick={() => {
                if (selectedBranch) {
                  setEditRateItem(null)
                  setOpenRateModal(true)
                } else {
                  setEditBranchItem(null)
                  setOpenAddBranch(true)
                }
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              {selectedBranch ? "เพิ่มอัตราใหม่ (F1)" : "เพิ่มรหัสสาขา (F1)"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700"
              onClick={handleExitProgram}
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      <AddBranchModal
        open={openAddBranch}
        onOpenChange={setOpenAddBranch}
        availableBranches={availableBranches}
        existingCodes={branches.map((b) => b.branch_code)}
        editBranch={editBranchItem}
        onSuccess={(savedCode) => fetchBranches(savedCode)}
      />

      {selectedBranch && (
        <RateFormModal
          open={openRateModal}
          onOpenChange={setOpenRateModal}
          branchCode={selectedBranch.branch_code}
          branchName={selectedBranch.thai_name}
          editItem={editRateItem}
          onSuccess={(savedCodeNo) => fetchBranchRates(selectedBranch.branch_code, search, savedCodeNo)}
        />
      )}

      <ConfirmDeleteModal
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={deleteTarget?.kind === "branch" ? "ยืนยันการลบรหัสสาขา" : "ยืนยันการลบรายการอัตราค่าทะเบียน"}
        description={
          deleteTarget?.kind === "branch"
            ? `ต้องการลบรหัสสาขา ${deleteTarget.branch.branch_code} — ${deleteTarget.branch.thai_name} ออกจากระบบใช่หรือไม่?`
            : deleteTarget?.kind === "rate"
            ? `ต้องการลบรายการรหัส ${deleteTarget.rate.code_no} (${deleteTarget.rate.product_code} — ${deleteTarget.rate.thai_name}) ใช่หรือไม่?`
            : ""
        }
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
