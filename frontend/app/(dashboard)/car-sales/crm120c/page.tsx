"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Users,
  Search,
  Plus,
  Edit,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Download,
  Building,
  User,
  MapPin,
  Briefcase,
  Phone,
  CreditCard,
  Save,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

interface GuarantorItem {
  status: string
  guarantor_code?: string
  original_name?: string
  guarantor_type: string
  guarantor_type_label: string
  company_code: string
  branch_code: string
  guarantor_name: string
  guarantor_name_eng: string
  address_line1: string
  address_line2: string
  id_card_tax_no: string
  telephone: string
  occupation: string
}

const EMPTY_FORM: GuarantorItem = {
  status: "A",
  guarantor_code: "",
  original_name: "",
  guarantor_type: "1",
  guarantor_type_label: "บุคคลทั่วไป",
  company_code: "99",
  branch_code: "00",
  guarantor_name: "",
  guarantor_name_eng: "",
  address_line1: "",
  address_line2: "",
  id_card_tax_no: "",
  telephone: "",
  occupation: "",
}

export default function CRM120CPage() {
  const router = useRouter()

  // Data & State
  const [guarantors, setGuarantors] = useState<GuarantorItem[]>([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [filterType, setFilterType] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")

  // Selected Row & Pagination (PAGE_SIZE = 10 per Rule 12)
  const PAGE_SIZE = 10
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [selectedIndex, setSelectedIndex] = useState<number>(0)

  const totalPages = Math.max(1, Math.ceil(guarantors.length / PAGE_SIZE))
  const paginatedGuarantors = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return guarantors.slice(start, start + PAGE_SIZE)
  }, [guarantors, currentPage])

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"CREATE" | "EDIT">("CREATE")
  const [activeTab, setActiveTab] = useState<number>(1)
  const [formData, setFormData] = useState<GuarantorItem>(EMPTY_FORM)
  const [isSaving, setIsSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  // Fetch Guarantors List
  const fetchGuarantors = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams()
      if (searchQuery.trim()) params.append("search", searchQuery.trim())
      if (filterType !== "ALL") params.append("guarantor_type", filterType)
      if (filterStatus !== "ALL") params.append("status", filterStatus)
      params.append("limit", "500")

      const res = await fetch(`/api/v1/car/guarantors?${params.toString()}`)
      if (!res.ok) throw new Error(`HTTP Error ${res.status}`)
      const json = await res.json()
      setGuarantors(json.items || [])
      setTotalRecords(json.total || 0)
      setCurrentPage(1)
      setSelectedIndex(0)
    } catch (err: any) {
      console.error(err)
      setErrorMsg("ไม่สามารถดึงข้อมูลประวัติผู้ค้ำประกันได้: " + (err.message || "เกิดข้อผิดพลาด"))
    } finally {
      setIsLoading(false)
    }
  }, [searchQuery, filterType, filterStatus])

  useEffect(() => {
    fetchGuarantors()
  }, [fetchGuarantors])

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setModalMode("CREATE")
    setFormData(EMPTY_FORM)
    setActiveTab(1)
    setModalError(null)
    setIsModalOpen(true)
  }

  // Open Edit Modal
  const handleOpenEditModal = (item: GuarantorItem) => {
    setModalMode("EDIT")
    setFormData({ ...item, original_name: item.guarantor_name })
    setActiveTab(1)
    setModalError(null)
    setIsModalOpen(true)
  }

  // Save Guarantor
  const handleSaveGuarantor = async () => {
    setModalError(null)
    if (!formData.guarantor_name.trim()) {
      setModalError("กรุณาระบุชื่อผู้ค้ำประกัน")
      return
    }

    setIsSaving(true)
    try {
      const res = await fetch("/api/v1/car/guarantors", {
        method: modalMode === "EDIT" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.detail || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")

      setIsModalOpen(false)
      setSuccessMsg(json.message || "บันทึกข้อมูลผู้ค้ำประกันเรียบร้อยแล้ว")
      setTimeout(() => setSuccessMsg(null), 4000)
      fetchGuarantors()
    } catch (err: any) {
      setModalError(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setIsSaving(false)
    }
  }

  // Toggle status
  const handleToggleStatus = async (item: GuarantorItem) => {
    try {
      const params = new URLSearchParams()
      params.append("name", item.guarantor_name)
      if (item.guarantor_code) params.append("code", item.guarantor_code)
      const res = await fetch(`/api/v1/car/guarantors?${params.toString()}`, { method: "DELETE" })
      const json = await res.json()
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถเปลี่ยนสถานะได้")
      setSuccessMsg(json.message)
      setTimeout(() => setSuccessMsg(null), 3000)
      fetchGuarantors()
    } catch (err: any) {
      setErrorMsg(err.message || "เกิดข้อผิดพลาดในการเปลี่ยนสถานะ")
    }
  }

  // Keyboard Shortcuts (F1, F3, F5, F9, Esc, Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen) {
        if (e.key === "Escape") {
          e.preventDefault()
          setIsModalOpen(false)
        }
        return
      }

      if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreateModal()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F5") {
        e.preventDefault()
        const target = guarantors[selectedIndex] || guarantors[0]
        if (target) handleOpenEditModal(target)
      } else if (e.key === "F9") {
        e.preventDefault()
        const target = guarantors[selectedIndex] || guarantors[0]
        if (target) handleToggleStatus(target)
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedIndex((prev) => (prev < guarantors.length - 1 ? prev + 1 : prev))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0))
      } else if (e.key === "Enter") {
        const target = guarantors[selectedIndex]
        if (target) {
          e.preventDefault()
          handleOpenEditModal(target)
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isModalOpen, guarantors, selectedIndex, router])

  // Export CSV
  const handleExportCSV = () => {
    if (!guarantors.length) return
    const headers = ["ชื่อผู้ค้ำประกัน (ไทย),ประเภท,ชื่อภาษาอังกฤษ,เลขประจำตัว/บัตรประชาชน,เบอร์โทร,ที่อยู่,สถานะ"]
    const rows = guarantors.map((g) =>
      [
        `"${g.guarantor_name}"`,
        `"${g.guarantor_type_label}"`,
        `"${g.guarantor_name_eng}"`,
        `"${g.id_card_tax_no}"`,
        `"${g.telephone}"`,
        `"${g.address_line1.replace(/"/g, '""')}"`,
        `"${g.status === "A" ? "ใช้งาน" : "ยกเลิก"}"`,
      ].join(",")
    )
    const blob = new Blob(["\uFEFF" + headers.concat(rows).join("\n")], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `guarantor_profile_crm120_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  return (
    <div className="h-[calc(100vh-3.25rem)] flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden text-xs">
      {/* ── TOP HEADER (Zero-Action Clean Header) ── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shrink-0 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="bg-red-700 text-white px-2 py-1 rounded font-mono font-bold text-[11px] leading-none">
            CRM120C
          </div>
          <div>
            <h1 className="font-bold text-sm text-slate-900 dark:text-slate-100 leading-tight">
              บันทึก/แก้ไข ประวัติผู้ค้ำประกัน
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{totalRecords}</span> รายการ
            </p>
          </div>
        </div>
      </header>

      {/* ── ALERTS ── */}
      {successMsg && (
        <div className="bg-emerald-50 border-b border-emerald-200 text-emerald-800 px-4 py-1.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {successMsg}
          </div>
          <button onClick={() => setSuccessMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="bg-red-50 border-b border-red-200 text-red-800 px-4 py-1.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <XCircle className="h-4 w-4 text-red-600" />
            {errorMsg}
          </div>
          <button onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ── FILTER BAR ── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1 max-w-xl">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">ค้นหาผู้ค้ำประกัน:</span>
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              maxLength={40}
              className="h-8 pl-8 text-xs"
            />
          </div>
          {searchQuery && (
            <Button size="sm" variant="ghost" onClick={() => setSearchQuery("")} className="h-8 text-xs px-2">
              ล้าง
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Type Filter */}
          <div className="flex items-center gap-1 border border-slate-300 dark:border-slate-700 rounded-md p-0.5 bg-slate-100 dark:bg-slate-800">
            <button
              onClick={() => setFilterType("ALL")}
              className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                filterType === "ALL" ? "bg-white dark:bg-slate-700 shadow-xs text-red-700 font-bold" : "text-slate-600"
              }`}
            >
              ทั้งหมด
            </button>
            <button
              onClick={() => setFilterType("1")}
              className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                filterType === "1" ? "bg-white dark:bg-slate-700 shadow-xs text-red-700 font-bold" : "text-slate-600"
              }`}
            >
              1 — บุคคลทั่วไป
            </button>
            <button
              onClick={() => setFilterType("2")}
              className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                filterType === "2" ? "bg-white dark:bg-slate-700 shadow-xs text-red-700 font-bold" : "text-slate-600"
              }`}
            >
              2 — นิติบุคคล
            </button>
          </div>

          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 text-xs border border-slate-300 dark:border-slate-700 rounded px-2 bg-white dark:bg-slate-800"
          >
            <option value="ALL">สถานะ: ทั้งหมด</option>
            <option value="A">สถานะ: ปกติ</option>
            <option value="I">สถานะ: ยกเลิก</option>
          </select>
        </div>
      </div>

      {/* ── TABLE DATA (TABSFL / Subfile) ── */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900">
        <table className="w-full text-left border-collapse border-b border-slate-200 dark:border-slate-800">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] uppercase tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
            <tr>
              <th className="py-2 px-2.5 w-12 text-center">#</th>
              <th className="py-2 px-3 w-24 text-center">สถานะ</th>
              <th className="py-2 px-3 w-28">รหัสผู้ค้ำประกัน</th>
              <th className="py-2 px-3 w-28 text-center">ประเภท</th>
              <th className="py-2 px-4">ชื่อผู้ค้ำประกัน (ไทย)</th>
              <th className="py-2 px-3">ชื่อภาษาอังกฤษ</th>
              <th className="py-2 px-3 w-36">เลขประจำตัว/บัตรประชาชน</th>
              <th className="py-2 px-3 w-32">เบอร์โทรศัพท์</th>
              <th className="py-2 px-4">ที่อยู่ผู้ค้ำประกัน</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
            {isLoading ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-500">
                  <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                  กำลังโหลดข้อมูลทะเบียนผู้ค้ำประกัน...
                </td>
              </tr>
            ) : paginatedGuarantors.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  ไม่พบข้อมูลผู้ค้ำประกันตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              paginatedGuarantors.map((g, idx) => {
                const absIdx = (currentPage - 1) * PAGE_SIZE + idx
                const isSelected = absIdx === selectedIndex
                return (
                  <tr
                    key={`${g.guarantor_code || g.guarantor_name}-${absIdx}`}
                    onClick={() => setSelectedIndex(absIdx)}
                    onDoubleClick={() => handleOpenEditModal(g)}
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F5)"
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-amber-100/90 dark:bg-amber-950/40 border-l-4 border-l-red-600"
                        : "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <td className="py-1.5 px-2.5 text-center text-slate-400 font-mono text-[11px]">
                      {isSelected ? <span className="text-red-600 font-bold">▶</span> : absIdx + 1}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <span
                        className={
                          g.status === "A"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]"
                            : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]"
                        }
                      >
                        {g.status === "A" ? "ปกติ" : "ยกเลิก"}
                      </span>
                    </td>
                    <td className="py-1.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">
                      {g.guarantor_code || "-"}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <Badge
                        variant="secondary"
                        className={`text-[10px] ${
                          g.guarantor_type === "2"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        }`}
                      >
                        {g.guarantor_type_label}
                      </Badge>
                    </td>
                    <td className="py-1.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {g.guarantor_name}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-slate-500">
                      {g.guarantor_name_eng || "-"}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {g.id_card_tax_no || "-"}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {g.telephone || "-"}
                    </td>
                    <td className="py-1.5 px-4 truncate max-w-[260px] text-slate-500">
                      {g.address_line1 || "-"}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── PAGINATION BAR (10 rows per page) ── */}
      <div className="bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 px-4 py-1.5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0">
        <div>
          ทั้งหมด <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{guarantors.length}</span> รายการ (แสดงหน้าละ 10 แถว)
        </div>
        <div className="flex items-center gap-2">
          <span>
            หน้า <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{currentPage}</span> / {totalPages}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-6 px-2 text-xs"
            >
              &lt;
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-6 px-2 text-xs"
            >
              &gt;
            </Button>
          </div>
        </div>
      </div>

      {/* ── FOOTER (APM110 Standard) ── */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-4 py-2 flex items-center justify-between gap-3 text-xs shrink-0 select-none">
        <div className="flex items-center gap-3 mr-4 min-w-0">
          <span className="text-slate-500 text-[11px]">
            (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleOpenCreateModal}
            className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs h-8 px-3.5 font-medium shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มผู้ค้ำประกันใหม่ (F1)</span>
          </Button>

          {/* Global Exit Button on Far Right */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="border-slate-300 text-slate-700 dark:text-slate-300 h-8 px-4 text-xs hover:bg-slate-100"
          >
            ← ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ── TABBED MASTER DATA MODAL (CRM120S: ACPNAM, ACPDET, ACPACM) ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1 bg-red-600 rounded text-white font-mono font-bold text-xs">
                  CRM120C
                </div>
                <div>
                  <h2 className="font-bold text-sm text-slate-100 flex items-center gap-2">
                    {modalMode === "CREATE" ? "เพิ่มทะเบียนผู้ค้ำประกันใหม่" : `แก้ไขผู้ค้ำประกัน: ${formData.guarantor_name}`}
                  </h2>
                </div>
              </div>
            </div>

            {/* Error Banner */}
            {modalError && (
              <div className="bg-red-50 border-b border-red-200 text-red-800 px-5 py-2 text-xs font-semibold flex items-center gap-2 shrink-0">
                <XCircle className="h-4 w-4 text-red-600" />
                {modalError}
              </div>
            )}

            {/* Modal Tabs Bar */}
            <div className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-5 flex items-center gap-2 shrink-0">
              <button
                onClick={() => setActiveTab(1)}
                className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-semibold border-b-2 transition ${
                  activeTab === 1
                    ? "border-red-600 text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 rounded-t"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <User className="h-3.5 w-3.5" />
                แท็บ 1: ข้อมูลทั่วไปและที่อยู่
              </button>
              <button
                onClick={() => setActiveTab(2)}
                className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-semibold border-b-2 transition ${
                  activeTab === 2
                    ? "border-red-600 text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 rounded-t"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" />
                แท็บ 2: ข้อมูลอาชีพและการทำงาน
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* TAB 1: General Info & Address */}
              {activeTab === 1 && (
                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <CreditCard className="h-4 w-4 text-red-600" />
                      ประเภทและชื่อผู้ค้ำประกัน (Guarantor Classification)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ประเภทผู้ค้ำประกัน
                        </label>
                        <div className="flex rounded-md border border-slate-300 p-0.5 bg-white">
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, guarantor_type: "1" }))}
                            className={`flex-1 py-1 rounded text-xs font-semibold transition ${
                              formData.guarantor_type === "1" ? "bg-red-700 text-white" : "text-slate-600"
                            }`}
                          >
                            1 — บุคคลทั่วไป
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, guarantor_type: "2" }))}
                            className={`flex-1 py-1 rounded text-xs font-semibold transition ${
                              formData.guarantor_type === "2" ? "bg-red-700 text-white" : "text-slate-600"
                            }`}
                          >
                            2 — นิติบุคคล
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สถานะการใช้งาน
                        </label>
                        <div className="flex items-center gap-2 pt-1.5">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="guar_status"
                              value="A"
                              checked={formData.status === "A"}
                              onChange={() => setFormData((prev) => ({ ...prev, status: "A" }))}
                              className="text-emerald-600"
                            />
                            <span className="font-medium text-emerald-700">ปกติ</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer ml-3">
                            <input
                              type="radio"
                              name="guar_status"
                              value="I"
                              checked={formData.status === "I"}
                              onChange={() => setFormData((prev) => ({ ...prev, status: "I" }))}
                              className="text-rose-600"
                            />
                            <span className="font-medium text-rose-700">ยกเลิก</span>
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เลขประจำตัวประชาชน / ผู้เสียภาษี
                        </label>
                        <Input
                          maxLength={13}
                          value={formData.id_card_tax_no}
                          onChange={(e) => setFormData((prev) => ({ ...prev, id_card_tax_no: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ชื่อผู้ค้ำประกัน (ไทย) <span className="text-red-600">*</span>
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.guarantor_name}
                          onChange={(e) => setFormData((prev) => ({ ...prev, guarantor_name: e.target.value }))}
                          className="h-8 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ชื่อภาษาอังกฤษ (English Name)
                        </label>
                        <Input
                          maxLength={35}
                          value={formData.guarantor_name_eng}
                          onChange={(e) => setFormData((prev) => ({ ...prev, guarantor_name_eng: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Address */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <MapPin className="h-4 w-4 text-emerald-600" />
                      ที่อยู่ผู้ค้ำประกัน (Guarantor Residence & Contact)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่ บรรทัดที่ 1 (เลขที่, หมู่บ้าน, ซอย, ถนน)
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.address_line1}
                          onChange={(e) => setFormData((prev) => ({ ...prev, address_line1: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่ บรรทัดที่ 2 (ตำบล, อำเภอ, จังหวัด)
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.address_line2}
                          onChange={(e) => setFormData((prev) => ({ ...prev, address_line2: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เบอร์โทรศัพท์ติดต่อ
                        </label>
                        <Input
                          maxLength={20}
                          value={formData.telephone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, telephone: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          บริษัท
                        </label>
                        <Input
                          disabled
                          value="99 — บ.ระยองอีซูซุเซลส์ จก."
                          className="h-8 bg-slate-100 border-slate-300 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สาขา
                        </label>
                        <Input
                          disabled
                          value="00 — สำนักงานใหญ่"
                          className="h-8 bg-slate-100 border-slate-300 text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Occupation */}
              {activeTab === 2 && (
                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <Briefcase className="h-4 w-4 text-emerald-600" />
                      ข้อมูลอาชีพและการทำงานของผู้ค้ำประกัน
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          อาชีพ / ธุรกิจ
                        </label>
                        <Input
                          maxLength={30}
                          value={formData.occupation}
                          onChange={(e) => setFormData((prev) => ({ ...prev, occupation: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-100 dark:bg-slate-800 px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
              <div className="text-[11px] text-slate-500 font-mono">
                {modalMode === "CREATE"
                  ? "กดบันทึกเพื่อบันทึกข้อมูลผู้ค้ำประกันเข้าสู่ระบบ AS/400"
                  : `กำลังแก้ไขข้อมูลผู้ค้ำประกัน: ${formData.guarantor_name}`}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  className="h-8 text-xs border-slate-300"
                >
                  ยกเลิก (Esc)
                </Button>
                <Button
                  type="button"
                  onClick={handleSaveGuarantor}
                  disabled={isSaving}
                  className="h-8 text-xs bg-red-700 hover:bg-red-800 text-white font-medium"
                >
                  <Save className="h-3.5 w-3.5 mr-1" />
                  {isSaving ? "กำลังบันทึก..." : "บันทึกข้อมูล (Enter)"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
