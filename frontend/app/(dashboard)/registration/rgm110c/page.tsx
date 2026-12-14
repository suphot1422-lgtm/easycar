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
import { formatCurrency } from "@/lib/utils"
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

  const [branches, setBranches] = useState<BranchHeaderItem[]>([])
  const [availableBranches, setAvailableBranches] = useState<AvailableBranchOption[]>([])
  const [selectedBranch, setSelectedBranch] = useState<BranchHeaderItem | null>(null)
  const [rates, setRates] = useState<RegRateDetailItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageError, setPageError] = useState<string | null>(null)

  const [openAddBranch, setOpenAddBranch] = useState(false)
  const [openRateModal, setOpenRateModal] = useState(false)
  const [editRateItem, setEditRateItem] = useState<RegRateDetailItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "branch"; branch: BranchHeaderItem }
    | { kind: "rate"; rate: RegRateDetailItem }
    | null
  >(null)

  const fetchBranches = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const res = await fetch(`${API_BASE}/branches`)
      if (!res.ok) throw new Error("โหลดข้อมูลสาขาไม่สำเร็จ")
      const data = await res.json()
      setBranches(data.items || [])
      setAvailableBranches(data.available_branches || [])
    } catch (e: any) {
      setPageError(e?.message || "ไม่สามารถโหลดข้อมูลสาขาได้")
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchBranchRates = useCallback(async (brnCode: string, q: string) => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams()
      if (q.trim()) qs.set("search", q.trim())
      const res = await fetch(`${API_BASE}/branches/${encodeURIComponent(brnCode)}/rates?${qs.toString()}`)
      if (!res.ok) throw new Error("โหลดข้อมูลอัตราค่าทะเบียนไม่สำเร็จ")
      const data = await res.json()
      setRates(data.items || [])
    } catch (e: any) {
      setPageError(e?.message || "ไม่สามารถโหลดข้อมูลอัตราค่าทะเบียนได้")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!selectedBranch) {
      fetchBranches()
    }
  }, [selectedBranch, fetchBranches])

  useEffect(() => {
    if (!selectedBranch) return
    const timer = setTimeout(() => {
      fetchBranchRates(selectedBranch.branch_code, search)
    }, 150)
    return () => clearTimeout(timer)
  }, [selectedBranch, search, fetchBranchRates])

  const activeListLength = selectedBranch ? rates.length : branches.length
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE))

  const pagedBranches = useMemo(
    () => branches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [branches, page]
  )
  const pagedRates = useMemo(
    () => rates.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [rates, page]
  )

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
      if (e.key === "F1") {
        e.preventDefault()
        if (selectedBranch) {
          setEditRateItem(null)
          setOpenRateModal(true)
        } else {
          setOpenAddBranch(true)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/registration")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedBranch) fetchBranchRates(selectedBranch.branch_code, search)
        else fetchBranches()
      } else if (e.key === "F8" && selectedBranch) {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F12" && selectedBranch) {
        e.preventDefault()
        setSelectedBranch(null)
        setSearch("")
        setPage(1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [
    openAddBranch, openRateModal, deleteTarget, selectedBranch, search,
    router, fetchBranches, fetchBranchRates, handleExportExcel,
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
      {/* Clean Thai Header */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-center justify-between">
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
        </div>

        {selectedBranch && (
          <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-700">
                สาขา: <span className="text-emerald-700">{selectedBranch.branch_code} — {selectedBranch.thai_name}</span>
              </span>
              <div className="relative w-72">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหารหัส, รุ่นรถ, ชื่อไทย..."
                  className="h-7 text-xs pl-8 bg-white border-slate-300"
                />
              </div>
            </div>
            <div className="text-xs text-slate-500">
              (ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)
            </div>
          </div>
        )}

        {pageError && (
          <div className="mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
      </div>

      {/* Main Table */}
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
                  <TableHead className="w-36 text-center text-xs font-semibold text-slate-700">จำนวนอัตราที่กำหนด</TableHead>
                  <TableHead className="w-44 text-center text-xs font-semibold text-slate-700">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      กำลังโหลดข้อมูลสาขา...
                    </TableCell>
                  </TableRow>
                ) : pagedBranches.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-xs text-slate-400">
                      ยังไม่มีรหัสสาขาในระบบ กดปุ่ม &ldquo;+ เพิ่มรหัสสาขา&rdquo; ด้านล่างเพื่อเริ่มต้น
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedBranches.map((brn, idx) => (
                    <TableRow
                      key={brn.branch_code}
                      onDoubleClick={() => {
                        setSelectedBranch(brn)
                        setPage(1)
                      }}
                      className="cursor-pointer hover:bg-emerald-50/50 text-xs border-b border-slate-100"
                    >
                      <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900">{brn.branch_code}</TableCell>
                      <TableCell className="font-medium text-slate-800">{brn.thai_name || "-"}</TableCell>
                      <TableCell className="text-slate-600">{brn.eng_name || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-semibold text-emerald-700">{brn.rate_count} รายการ</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                            onClick={() => {
                              setSelectedBranch(brn)
                              setPage(1)
                            }}
                          >
                            จัดการอัตรา
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                            onClick={() => setDeleteTarget({ kind: "branch", branch: brn })}
                          >
                            <Trash2 className="w-3 h-3 mr-1" />
                            ลบ
                          </Button>
                        </div>
                      </TableCell>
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
                  <TableHead className="w-32 text-right text-xs font-semibold text-slate-700">ค่าจดทะเบียน</TableHead>
                  <TableHead className="w-32 text-right text-xs font-semibold text-slate-700">ค่าใช้จ่ายอื่น</TableHead>
                  <TableHead className="w-32 text-right text-xs font-semibold text-slate-700">ค่ารับ / รายได้</TableHead>
                  <TableHead className="w-36 text-center text-xs font-semibold text-slate-700">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      กำลังโหลดรายการอัตราค่าทะเบียน...
                    </TableCell>
                  </TableRow>
                ) : pagedRates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-400">
                      ไม่พบรายการอัตราค่าทะเบียนในสาขานี้
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedRates.map((rt, idx) => (
                    <TableRow
                      key={rt.code_no}
                      onDoubleClick={() => {
                        setEditRateItem(rt)
                        setOpenRateModal(true)
                      }}
                      className="cursor-pointer hover:bg-emerald-50/50 text-xs border-b border-slate-100"
                    >
                      <TableCell className="text-center font-mono text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900">{rt.code_no}</TableCell>
                      <TableCell className="text-center font-mono text-blue-700 font-semibold">{rt.product_code}</TableCell>
                      <TableCell className="font-medium text-slate-800">{rt.thai_name}</TableCell>
                      <TableCell className="text-right font-mono text-slate-900">{formatCurrency(rt.expense_reg)}</TableCell>
                      <TableCell className="text-right font-mono text-amber-700">{formatCurrency(rt.expense_other)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">{formatCurrency(rt.income_reg)}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs text-slate-700 border-slate-300"
                            onClick={() => {
                              setEditRateItem(rt)
                              setOpenRateModal(true)
                            }}
                          >
                            <Edit2 className="w-3 h-3 mr-1" />
                            แก้ไข
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                            onClick={() => setDeleteTarget({ kind: "rate", rate: rt })}
                          >
                            <Trash2 className="w-3 h-3 mr-1" />
                            ลบ
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* 2-Tier Sticky Footer */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex items-center justify-between text-slate-600">
          <span>
            ทั้งหมด <strong className="text-slate-900 font-mono">{activeListLength}</strong> รายการ (แสดงหน้าละ 10 แถว)
          </span>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-6 w-6 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between pt-1 border-t border-slate-100">
          <div>
            {selectedBranch && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1.5 border-slate-300"
                onClick={() => {
                  setSelectedBranch(null)
                  setSearch("")
                  setPage(1)
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                กลับหน้ารายการสาขา (F12)
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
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
                ส่งออก Excel (F8)
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
              onClick={() => {
                if (selectedBranch) {
                  setEditRateItem(null)
                  setOpenRateModal(true)
                } else {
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
              onClick={() => router.push("/registration")}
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
        onSuccess={fetchBranches}
      />

      {selectedBranch && (
        <RateFormModal
          open={openRateModal}
          onOpenChange={setOpenRateModal}
          branchCode={selectedBranch.branch_code}
          branchName={selectedBranch.thai_name}
          editItem={editRateItem}
          onSuccess={() => fetchBranchRates(selectedBranch.branch_code, search)}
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
