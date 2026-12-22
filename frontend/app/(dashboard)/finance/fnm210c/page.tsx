"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
  Search,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Save,
  X,
} from "lucide-react"
import { FnConfirmModal } from "../components/FnConfirmModal"
import { OrgLookupModal, OrgLookupItem, formatPrefixCode } from "../components/OrgLookupModal"
import { ReportHeaderItem } from "../fnm110c/types"

interface ReportSelectionItem {
  company_code: string
  company_name: string
  prefix_code: string
  prefix_formatted: string
  prefix_name_th: string
  prefix_name_en: string
  report_code: string
  report_name_th: string
  report_name_en: string
  layout_code: string
  status: string
  need_calc: string
}

interface CompanyItem {
  code: string
  name: string
}

const PAGE_SIZE = 10

export default function FNM210CPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [headers, setHeaders] = useState<ReportHeaderItem[]>([])
  const [filterCompany, setFilterCompany] = useState("")
  const [items, setItems] = useState<ReportSelectionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ReportSelectionItem | null>(null)
  const [formCompany, setFormCompany] = useState("99")
  const [formPrefix, setFormPrefix] = useState("")
  const [formPrefixName, setFormPrefixName] = useState("ทุกหน่วยงาน")
  const [formReport, setFormReport] = useState("01")
  const [formStatus, setFormStatus] = useState("A")
  const [formNeedCalc, setFormNeedCalc] = useState("Y")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [orgLookupOpen, setOrgLookupOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ReportSelectionItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const loadRefs = async () => {
      try {
        const [cmpRes, hdrRes] = await Promise.all([
          fetch("/api/v1/finance/companies"),
          fetch("/api/v1/finance/setup/report-headers"),
        ])
        if (cmpRes.ok) {
          const list = await cmpRes.json()
          if (Array.isArray(list)) setCompanies(list)
        }
        if (hdrRes.ok) {
          const json = await hdrRes.json()
          setHeaders(json.items || [])
        }
      } catch {
        // handled on main fetch
      }
    }
    loadRefs()
  }, [])

  const fetchSelection = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams()
      if (filterCompany) params.set("company_code", filterCompany)
      const qs = params.toString()
      const res = await fetch(qs ? `/api/v1/finance/report-selection?${qs}` : "/api/v1/finance/report-selection")
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเลือกรายงานสำหรับคำนวณได้")
      const json = await res.json()
      setItems(json.items || [])
      setPage(1)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [filterCompany])

  useEffect(() => {
    fetchSelection()
  }, [fetchSelection])

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items
    const q = search.toLowerCase().trim()
    return items.filter(
      (it) =>
        (it.company_code || "").toLowerCase().includes(q) ||
        (it.company_name || "").toLowerCase().includes(q) ||
        (it.prefix_formatted || "").toLowerCase().includes(q) ||
        (it.prefix_name_th || "").toLowerCase().includes(q) ||
        (it.report_code || "").toLowerCase().includes(q) ||
        (it.report_name_th || "").toLowerCase().includes(q)
    )
  }, [items, search])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredItems, safePage]
  )

  const showSuccess = (text: string) => {
    setSuccessMsg(text)
    setTimeout(() => setSuccessMsg(null), 3500)
  }

  const handleOpenAdd = useCallback(() => {
    setEditingItem(null)
    setFormCompany(filterCompany || "99")
    setFormPrefix("")
    setFormPrefixName("ทุกหน่วยงาน")
    setFormReport(headers[0]?.report_code || "01")
    setFormStatus("A")
    setFormNeedCalc("Y")
    setFormError(null)
    setModalOpen(true)
  }, [filterCompany, headers])

  const handleOpenEdit = useCallback((item: ReportSelectionItem) => {
    const cleanPrefix = (item.prefix_code || "").trim()
    setEditingItem(item)
    setFormCompany(item.company_code || "")
    setFormPrefix(cleanPrefix)
    setFormPrefixName(cleanPrefix ? (item.prefix_name_th || "") : "ทุกหน่วยงาน")
    setFormReport(item.report_code || "01")
    setFormStatus(item.status || "A")
    setFormNeedCalc(item.need_calc || "Y")
    setFormError(null)
    setModalOpen(true)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalOpen || orgLookupOpen || deleteTarget) return
      if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/finance")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchSelection()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, orgLookupOpen, deleteTarget, handleOpenAdd, fetchSelection])

  const handleToggleNeedCalc = async (item: ReportSelectionItem) => {
    const nextVal = item.need_calc === "Y" ? "N" : "Y"
    setErrorMsg(null)
    try {
      const res = await fetch("/api/v1/finance/report-selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: item.company_code,
          prefix_code: item.prefix_code,
          report_code: item.report_code,
          status: item.status,
          need_calc: nextVal,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถสลับสถานะการคำนวณได้")
      showSuccess(`ปรับการคำนวณรายงาน ${item.report_code} เป็น ${nextVal === "Y" ? "คำนวณ" : "ข้าม"} เรียบร้อยแล้ว`)
      fetchSelection()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการสลับสถานะ")
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formReport.trim()) {
      setFormError("กรุณาเลือกรหัสรูปแบบรายงาน")
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch("/api/v1/finance/report-selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: formCompany.trim(),
          prefix_code: formPrefix.trim().replace(/-/g, ""),
          report_code: formReport.trim(),
          status: formStatus,
          need_calc: formNeedCalc,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถบันทึกการเลือกรายงานได้")
      showSuccess(json.message || "บันทึกการเลือกรายงานเรียบร้อยแล้ว")
      setModalOpen(false)
      const savedCmp = formCompany.trim()
      if (savedCmp && filterCompany !== savedCmp) {
        setFilterCompany(savedCmp)
      } else {
        fetchSelection()
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({
        company_code: deleteTarget.company_code,
        prefix_code: deleteTarget.prefix_code,
        report_code: deleteTarget.report_code,
      })
      const res = await fetch(`/api/v1/finance/report-selection?${params.toString()}`, {
        method: "DELETE",
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถลบรายการเลือกรายงานได้")
      showSuccess(json.message || "ลบรายการเลือกรายงานเรียบร้อยแล้ว")
      setDeleteTarget(null)
      fetchSelection()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบรายการ")
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleSelectOrg = (org: OrgLookupItem) => {
    setFormCompany(org.company_code || formCompany)
    setFormPrefix(org.prefix_code || "")
    setFormPrefixName(org.name_th || org.name_en || "")
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Clean Thai Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shrink-0 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              เลือกรูปแบบรายงานที่ต้องการคำนวณ
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              กำหนดบริษัท หน่วยงาน และรูปแบบรายงานที่ต้องการนำไปเตรียมและคำนวณงบการเงิน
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

      {/* Inline Horizontal Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 shrink-0 space-y-1.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={filterCompany}
              onChange={(e) => setFilterCompany(e.target.value)}
              className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-950 font-medium"
            >
              <option value="">ทั้งหมด (ทุกบริษัท)</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-7 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหารายการ
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="บริษัท รหัสหน่วยงาน หรือชื่อรายงาน..."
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

      {/* Table & Pagination */}
      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 shrink-0">
          <span>รายการเลือกรายงานสำหรับคำนวณ (ดับเบิลคลิกแถวเพื่อแก้ไข หรือคลิกที่ป้ายเพื่อสลับคำนวณ)</span>
          <span className="font-mono">ทั้งหมด {filteredItems.length} รายการ</span>
        </div>

        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-auto shadow-sm">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-40 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">บริษัท</TableHead>
                <TableHead className="w-44 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">รหัสหน่วยงาน</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">รหัสรายงาน</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ชื่อรูปแบบรายงาน</TableHead>
                <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">เลย์เอาต์</TableHead>
                <TableHead className="w-28 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ต้องการคำนวณ</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สถานะ</TableHead>
                <TableHead className="w-20 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลการเลือกรายงาน...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการเลือกรายงาน
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((it, idx) => (
                  <TableRow
                    key={`${it.company_code}-${it.prefix_code}-${it.report_code}-${idx}`}
                    onDoubleClick={() => handleOpenEdit(it)}
                    className="h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <TableCell className="py-1">
                      <span className="font-mono font-bold text-slate-800 mr-1.5">{it.company_code || "-"}</span>
                      <span className="text-[11px] text-slate-500 truncate">{it.company_name}</span>
                    </TableCell>
                    <TableCell className="py-1">
                      {(it.prefix_code || "").trim() ? (
                        <>
                          <span className="font-mono font-bold text-blue-700 mr-1.5">{it.prefix_formatted}</span>
                          <span className="text-[11px] text-slate-500 truncate">{it.prefix_name_th}</span>
                        </>
                      ) : (
                        <>
                          <Badge variant="outline" className="text-[10px] mr-1.5 bg-slate-50 text-slate-600 border-slate-300 font-normal">
                            ว่าง (ทุกหน่วยงาน)
                          </Badge>
                          <span className="text-[11px] text-slate-500 truncate">{it.prefix_name_th}</span>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-900 py-1">{it.report_code}</TableCell>
                    <TableCell className="py-1 text-slate-800 dark:text-slate-200">{it.report_name_th}</TableCell>
                    <TableCell className="text-center font-mono py-1">{it.layout_code}</TableCell>
                    <TableCell className="text-center py-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleNeedCalc(it)
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
                          it.need_calc === "Y"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200"
                        }`}
                      >
                        {it.need_calc === "Y" ? "Y — คำนวณ" : "N — ข้าม"}
                      </button>
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Badge className={`text-[10px] ${it.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {it.status === "A" ? "ใช้งาน" : "ยกเลิก"}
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
                            handleOpenEdit(it)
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
                            setDeleteTarget(it)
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

        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <span>
            แสดง {filteredItems.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} ถึง{" "}
            {Math.min(safePage * PAGE_SIZE, filteredItems.length)} จากทั้งหมด {filteredItems.length} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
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
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
            onClick={handleOpenAdd}
            className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            เพิ่มการเลือกรายงาน (F1)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchSelection}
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

      {/* Add/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={(next) => !saving && setModalOpen(next)}>
        <DialogContent
          showClose={false}
          className="max-w-xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
        >
          <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
            <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="h-4 w-4 text-emerald-400" />
              <span>{editingItem ? "แก้ไขการเลือกรายงานคำนวณ" : "เพิ่มการเลือกรายงานคำนวณ"}</span>
            </DialogTitle>
            <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
              ระบุบริษัท หน่วยงาน และรูปแบบรายงานที่ต้องการนำไปคำนวณงบการเงิน
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-auto p-4 space-y-2.5">
              {formError && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    บริษัท
                  </label>
                  <select
                    value={formCompany}
                    disabled={!!editingItem}
                    onChange={(e) => setFormCompany(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    {companies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-8 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รหัสหน่วยงาน
                  </label>
                  <Input
                    value={formPrefix}
                    disabled={!!editingItem}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormPrefix(val)
                      setFormPrefixName(val.trim() ? "" : "ทุกหน่วยงาน")
                    }}
                    maxLength={6}
                    placeholder=""
                    className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-blue-700"
                  />
                  {!editingItem && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setOrgLookupOpen(true)}
                        className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                      >
                        <Search className="h-3.5 w-3.5 mr-1" />
                        ค้นหา
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        title="ล้างรหัสหน่วยงานเป็นช่องว่าง (ทุกหน่วยงาน)"
                        onClick={() => {
                          setFormPrefix("")
                          setFormPrefixName("ทุกหน่วยงาน")
                        }}
                        className="h-7 px-2 text-xs shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
                <div className="md:col-span-4 text-xs text-slate-600 truncate px-2 py-1 bg-slate-50 rounded border border-slate-200 h-7 flex items-center">
                  {formPrefixName || formatPrefixCode(formPrefix)}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    รูปแบบรายงาน
                  </label>
                  <select
                    value={formReport}
                    disabled={!!editingItem}
                    onChange={(e) => setFormReport(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    {headers.map((h) => (
                      <option key={h.report_code} value={h.report_code}>
                        {h.report_code} — {h.thai_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-28">
                    ต้องการคำนวณ
                  </label>
                  <select
                    value={formNeedCalc}
                    onChange={(e) => setFormNeedCalc(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="Y">Y — ต้องการคำนวณ</option>
                    <option value="N">N — ไม่ต้องการคำนวณ</option>
                  </select>
                </div>

                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    สถานะ
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 rounded px-2 bg-white"
                  >
                    <option value="A">A — ใช้งาน</option>
                    <option value="I">I — ยกเลิก</option>
                  </select>
                </div>
              </div>
            </div>

            <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="h-7 px-3 text-xs font-semibold"
              >
                ยกเลิก (Esc)
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-7 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
              >
                {saving ? <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                บันทึกข้อมูล
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <OrgLookupModal
        open={orgLookupOpen}
        onOpenChange={setOrgLookupOpen}
        onSelect={handleSelectOrg}
        companyCode={formCompany}
      />

      <FnConfirmModal
        open={!!deleteTarget}
        onOpenChange={(next) => !next && setDeleteTarget(null)}
        title="ยืนยันการลบรายการเลือกรายงาน"
        description={`ต้องการลบรายการเลือกรายงาน ${deleteTarget?.report_code ?? ""} (${deleteTarget?.report_name_th ?? ""}) ของบริษัท ${deleteTarget?.company_code ?? ""} หน่วยงาน ${(deleteTarget?.prefix_code || "").trim() ? (deleteTarget?.prefix_formatted ?? "") : "(ว่าง — ทุกหน่วยงาน)"} ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
