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
  FileText,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Download,
  Home,
  Briefcase,
  DollarSign,
  Car,
  Phone,
  MapPin,
  CreditCard,
  Building,
  User,
  Heart,
  Save,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

interface CustomerListItem {
  customer_no: number
  customer_code: string
  customer_name_thai: string
  entity_type: string
  customer_type: string
  prefix: string
  first_name: string
  last_name: string
  tax_id: string
  telephone: string
  address_line1: string
  birth_date: string
  occupation: string
  salary: number
  status: string
}

interface OrderHistoryItem {
  order_no: number
  order_date: string
  chassis_no: string
  model_code: string
  net_price: number
  status: string
}

interface CustomerDetail {
  customer_no: number
  customer_code?: string
  entity_type: string
  prefix: string
  first_name: string
  last_name: string
  company_code: string
  branch_code: string
  status: string
  gender: string
  marital_status: string
  birth_date: string
  nationality: string
  religion: string
  id_card: string
  phone: string

  reg_address1: string
  reg_address2: string
  reg_zipcode: string

  cur_address1: string
  cur_address2: string
  cur_zipcode: string
  cur_phone: string

  doc_address1: string
  doc_address2: string
  doc_zipcode: string
  doc_phone: string

  occupation: string
  position: string
  salary: number
  other_income: number
  expenses: number
  workplace_name: string
  workplace_address1: string
  workplace_address2: string
  workplace_zipcode: string
  workplace_phone: string

  spouse_name: string
  spouse_workplace: string
  spouse_phone: string

  customer_name_thai: string
  orders_history: OrderHistoryItem[]
}

const EMPTY_FORM: CustomerDetail = {
  customer_no: 0,
  entity_type: "1",
  prefix: "1",
  first_name: "",
  last_name: "",
  company_code: "99",
  branch_code: "00",
  status: "A",
  gender: "M",
  marital_status: "S",
  birth_date: "",
  nationality: "THA",
  religion: "001",
  id_card: "",
  phone: "",

  reg_address1: "",
  reg_address2: "",
  reg_zipcode: "",

  cur_address1: "",
  cur_address2: "",
  cur_zipcode: "",
  cur_phone: "",

  doc_address1: "",
  doc_address2: "",
  doc_zipcode: "",
  doc_phone: "",

  occupation: "",
  position: "",
  salary: 0.0,
  other_income: 0.0,
  expenses: 0.0,
  workplace_name: "",
  workplace_address1: "",
  workplace_address2: "",
  workplace_zipcode: "",
  workplace_phone: "",

  spouse_name: "",
  spouse_workplace: "",
  spouse_phone: "",

  customer_name_thai: "",
  orders_history: [],
}

export default function CRM110CPage() {
  const router = useRouter()

  // Data & State
  const [customers, setCustomers] = useState<CustomerListItem[]>([])
  const [totalRecords, setTotalRecords] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [filterType, setFilterType] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")

  // Selected Row
  const [selectedIndex, setSelectedIndex] = useState<number>(0)

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"CREATE" | "EDIT">("CREATE")
  const [activeTab, setActiveTab] = useState<number>(1)
  const [formData, setFormData] = useState<CustomerDetail>(EMPTY_FORM)
  const [isSaving, setIsSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  // Fetch Customers List
  const fetchCustomers = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams()
      if (searchQuery.trim()) params.append("search", searchQuery.trim())
      if (filterType !== "ALL") params.append("customer_type", filterType)
      if (filterStatus !== "ALL") params.append("status", filterStatus)
      params.append("limit", "500")

      const res = await fetch(`/api/v1/car/customers?${params.toString()}`)
      if (!res.ok) throw new Error(`HTTP Error ${res.status}`)
      const json = await res.json()
      setCustomers(json.items || [])
      setTotalRecords(json.total || 0)
      setSelectedIndex(0)
    } catch (err: any) {
      console.error(err)
      setErrorMsg("ไม่สามารถดึงข้อมูลประวัติลูกค้าได้: " + (err.message || "เกิดข้อผิดพลาด"))
    } finally {
      setIsLoading(false)
    }
  }, [searchQuery, filterType, filterStatus])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setModalMode("CREATE")
    setFormData(EMPTY_FORM)
    setActiveTab(1)
    setModalError(null)
    setIsModalOpen(true)
  }

  // Open Edit Modal
  const handleOpenEditModal = async (cno: number) => {
    setModalMode("EDIT")
    setActiveTab(1)
    setModalError(null)
    setIsLoading(true)
    try {
      const res = await fetch(`/api/v1/car/customers/${cno}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายละเอียดลูกค้าได้")
      const data = await res.json()
      setFormData(data)
      setIsModalOpen(true)
    } catch (err: any) {
      setErrorMsg(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลลูกค้า")
    } finally {
      setIsLoading(false)
    }
  }

  // Save Customer (Create or Update)
  const handleSaveCustomer = async () => {
    setModalError(null)
    if (!formData.first_name.trim()) {
      setModalError("กรุณาระบุชื่อลูกค้า")
      setActiveTab(1)
      return
    }

    setIsSaving(true)
    try {
      const isEdit = modalMode === "EDIT"
      const url = isEdit ? `/api/v1/car/customers/${formData.customer_no}` : "/api/v1/car/customers"
      const method = isEdit ? "PUT" : "POST"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.detail || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")

      setIsModalOpen(false)
      setSuccessMsg(json.message || "บันทึกข้อมูลลูกค้าเรียบร้อยแล้ว")
      setTimeout(() => setSuccessMsg(null), 4000)
      fetchCustomers()
    } catch (err: any) {
      setModalError(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setIsSaving(false)
    }
  }

  // Toggle status (Active / Inactive)
  const handleToggleStatus = async (cno: number) => {
    try {
      const res = await fetch(`/api/v1/car/customers/${cno}`, { method: "DELETE" })
      const json = await res.json()
      if (!res.ok) throw new Error(json.detail || "ไม่สามารถเปลี่ยนสถานะได้")
      setSuccessMsg(json.message)
      setTimeout(() => setSuccessMsg(null), 3000)
      fetchCustomers()
    } catch (err: any) {
      setErrorMsg(err.message || "เกิดข้อผิดพลาดในการเปลี่ยนสถานะ")
    }
  }

  // Copy Registered Address to Current Address
  const copyRegToCurrent = () => {
    setFormData((prev) => ({
      ...prev,
      cur_address1: prev.reg_address1,
      cur_address2: prev.reg_address2,
      cur_zipcode: prev.reg_zipcode,
      cur_phone: prev.phone,
    }))
  }

  // Copy Registered Address to Delivery Address
  const copyRegToDelivery = () => {
    setFormData((prev) => ({
      ...prev,
      doc_address1: prev.reg_address1,
      doc_address2: prev.reg_address2,
      doc_zipcode: prev.reg_zipcode,
      doc_phone: prev.phone,
    }))
  }

  // Keyboard Shortcuts (F1, F3, F5, F9, Esc, Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If modal is open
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
        const target = customers[selectedIndex] || customers[0]
        if (target) handleOpenEditModal(target.customer_no)
      } else if (e.key === "F9") {
        e.preventDefault()
        const target = customers[selectedIndex] || customers[0]
        if (target) handleToggleStatus(target.customer_no)
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedIndex((prev) => (prev < customers.length - 1 ? prev + 1 : prev))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0))
      } else if (e.key === "Enter") {
        const target = customers[selectedIndex]
        if (target) {
          e.preventDefault()
          handleOpenEditModal(target.customer_no)
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isModalOpen, customers, selectedIndex, router])

  // Export CSV
  const handleExportCSV = () => {
    if (!customers.length) return
    const headers = ["รหัสลูกค้า,ประเภท,ชื่อ-นามสกุล,เลขบัตรประชาชน,เบอร์โทร,ที่อยู่,อาชีพ,สถานะ"]
    const rows = customers.map((c) =>
      [
        `"${c.customer_code}"`,
        `"${c.customer_type}"`,
        `"${c.customer_name_thai}"`,
        `"${c.tax_id}"`,
        `"${c.telephone}"`,
        `"${c.address_line1.replace(/"/g, '""')}"`,
        `"${c.occupation}"`,
        `"${c.status === "A" ? "ใช้งาน" : "ยกเลิก"}"`,
      ].join(",")
    )
    const blob = new Blob(["\uFEFF" + headers.concat(rows).join("\n")], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `customer_profile_crm110_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden text-xs">
      {/* ── TOP HEADER ── */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/car-sales"
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-700 transition"
            title="กลับสู่เมนูระบบขายรถยนต์ (F3)"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
          <div className="flex items-center gap-2">
            <div className="bg-red-700 text-white p-1 rounded font-mono font-bold text-[11px] leading-none">
              CRM110
            </div>
            <div>
              <h1 className="font-bold text-sm text-slate-900 dark:text-slate-100 leading-tight">
                บันทึก/แก้ไข ประวัติลูกค้า (Customer Profile for Car Sales)
              </h1>
              <p className="text-[11px] text-slate-500 font-mono">
                Blueprint: CARSRC/CRM110, CRM110S — BIKMAS, BIKECI (PostgreSQL schema iszdta)
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 font-mono">
            {totalRecords} รายชื่อในระบบ
          </Badge>
          <Button
            size="sm"
            onClick={fetchCustomers}
            disabled={isLoading}
            variant="outline"
            className="h-8 text-xs border-slate-200 hover:bg-slate-50 flex items-center gap-1 text-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>รีเฟรช (F12)</span>
          </Button>
        </div>
      </header>

      {/* ── ALERT NOTIFICATIONS ── */}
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

      {/* ── FILTER & SEARCH BAR (SCRN01 Header) ── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1 max-w-xl">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัส, ชื่อ-นามสกุล, เลขบัตรประชาชน, เบอร์โทร..."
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
          {/* Entity Type Filter */}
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
            <option value="A">สถานะ: ใช้งาน (Active)</option>
            <option value="I">สถานะ: ยกเลิก (Inactive)</option>
          </select>
        </div>
      </div>

      {/* ── DATA GRID TABLE (TABSFL / Subfile) ── */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900">
        <table className="w-full text-left border-collapse border-b border-slate-200 dark:border-slate-800">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] uppercase tracking-wider sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
            <tr>
              <th className="py-2 px-2.5 w-12 text-center">#</th>
              <th className="py-2 px-3 w-28">รหัสลูกค้า</th>
              <th className="py-2 px-3 w-28 text-center">ประเภท</th>
              <th className="py-2 px-4">ชื่อลูกค้า</th>
              <th className="py-2 px-3 w-36">เลขบัตรประชาชน</th>
              <th className="py-2 px-3 w-32">เบอร์โทรศัพท์</th>
              <th className="py-2 px-4">ที่อยู่ตามทะเบียนบ้าน</th>
              <th className="py-2 px-3 w-28">วันเกิด</th>
              <th className="py-2 px-3 w-24 text-center">สถานะ</th>
              <th className="py-2 px-3 w-24 text-center">การกระทำ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
            {isLoading ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-500">
                  <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-slate-400" />
                  กำลังโหลดข้อมูลทะเบียนลูกค้า AS/400 BIKMAS...
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400">
                  ไม่พบข้อมูลลูกค้าตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            ) : (
              customers.map((c, idx) => {
                const isSelected = idx === selectedIndex
                return (
                  <tr
                    key={c.customer_no}
                    onClick={() => setSelectedIndex(idx)}
                    onDoubleClick={() => handleOpenEditModal(c.customer_no)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-amber-100/90 dark:bg-amber-950/40 border-l-4 border-l-red-600"
                        : "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <td className="py-1.5 px-2.5 text-center text-slate-400 font-mono text-[11px]">
                      {isSelected ? <span className="text-red-600 font-bold">▶</span> : idx + 1}
                    </td>
                    <td className="py-1.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">
                      {c.customer_code}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <Badge
                        variant="secondary"
                        className={`text-[10px] ${
                          c.entity_type === "2"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        }`}
                      >
                        {c.customer_type}
                      </Badge>
                    </td>
                    <td className="py-1.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {c.customer_name_thai}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {c.tax_id || "-"}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                      {c.telephone || "-"}
                    </td>
                    <td className="py-1.5 px-4 truncate max-w-[240px] text-slate-500">
                      {c.address_line1 || "-"}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-slate-500 text-center">
                      {c.birth_date || "-"}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <Badge
                        className={`text-[10px] font-normal ${
                          c.status === "A"
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                            : "bg-slate-200 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {c.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                      </Badge>
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEditModal(c.customer_no)
                          }}
                          className="h-6 w-6 p-0 text-slate-500 hover:text-blue-600"
                          title="แก้ไขข้อมูล (F5)"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleToggleStatus(c.customer_no)
                          }}
                          className={`h-6 w-6 p-0 ${
                            c.status === "A"
                              ? "text-slate-400 hover:text-red-600"
                              : "text-slate-400 hover:text-emerald-600"
                          }`}
                          title={c.status === "A" ? "ยกเลิกการใช้งาน" : "เปิดใช้งาน"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── FOOTER BAR (Image 1 Standard: Solid White, Actions on Right, Exit Far Right) ── */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-4 py-2 flex items-center justify-between gap-3 text-xs shrink-0 select-none">
        <div className="flex items-center gap-3 mr-4 min-w-0">
          <span className="text-slate-600 dark:text-slate-400">
            รวมจำนวนลูกค้า: <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{totalRecords}</span> ราย
          </span>
          <span className="text-slate-300 hidden md:inline">|</span>
          <span className="text-slate-400 font-mono text-[11px] hidden md:inline">
            [F1] เพิ่มลูกค้าใหม่ | [F5] แก้ไข | [F9] สลับสถานะ | [F3] ออก
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleOpenCreateModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3.5 font-medium shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มลูกค้าใหม่ (F1)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const target = customers[selectedIndex] || customers[0]
              if (target) handleOpenEditModal(target.customer_no)
            }}
            className="border-slate-300 text-slate-700 dark:text-slate-300 h-8 px-3 text-xs flex items-center gap-1.5 hover:bg-slate-50"
          >
            <Edit className="w-3.5 h-3.5 text-indigo-600" />
            <span>แก้ไข (F5)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="border-slate-300 text-slate-700 dark:text-slate-300 h-8 px-3 text-xs flex items-center gap-1.5 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>ส่งออก Excel</span>
          </Button>

          {/* Global Exit Button on Far Right */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="border-slate-300 text-slate-700 dark:text-slate-300 h-8 px-4 text-xs hover:bg-slate-100"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ── TABBED MASTER DATA MODAL (CRM110S: ACPNAM, ACPDET, ACPACM, ACPEDT) ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1 bg-red-600 rounded text-white font-mono font-bold text-xs">
                  CRM110S
                </div>
                <div>
                  <h2 className="font-bold text-sm text-slate-100 flex items-center gap-2">
                    {modalMode === "CREATE" ? "เพิ่มทะเบียนลูกค้าใหม่" : `แก้ไขทะเบียนลูกค้า: ${formData.customer_code || formData.customer_no}`}
                    {modalMode === "EDIT" && (
                      <Badge className="bg-amber-500/20 text-amber-300 border-amber-400/40 text-[10px]">
                        โหมดแก้ไข
                      </Badge>
                    )}
                  </h2>
                  <p className="text-[11px] text-slate-400 font-mono">
                    ฐานข้อมูลลูกค้าระบบขายรถยนต์ — Physical File: BIKMAS + BIKECI
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Error Banner */}
            {modalError && (
              <div className="bg-red-50 border-b border-red-200 text-red-800 px-5 py-2 text-xs font-semibold flex items-center gap-2 shrink-0">
                <XCircle className="h-4 w-4 text-red-600" />
                {modalError}
              </div>
            )}

            {/* ── TABS NAVIGATION BAR ── */}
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
                แท็บ 1: ข้อมูลทั่วไปและทะเบียนบ้าน
              </button>
              <button
                onClick={() => setActiveTab(2)}
                className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-semibold border-b-2 transition ${
                  activeTab === 2
                    ? "border-red-600 text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 rounded-t"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                แท็บ 2: ที่อยู่ปัจจุบันและจัดส่งเอกสาร
              </button>
              <button
                onClick={() => setActiveTab(3)}
                className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-semibold border-b-2 transition ${
                  activeTab === 3
                    ? "border-red-600 text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 rounded-t"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" />
                แท็บ 3: อาชีพ การเงิน และคู่สมรส
              </button>
              {modalMode === "EDIT" && (
                <button
                  onClick={() => setActiveTab(4)}
                  className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-semibold border-b-2 transition ${
                    activeTab === 4
                      ? "border-red-600 text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 rounded-t"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Car className="h-3.5 w-3.5" />
                  แท็บ 4: ประวัติสั่งจองรถยนต์ ({formData.orders_history?.length || 0})
                </button>
              )}
            </div>

            {/* ── MODAL TAB CONTENT BODY ── */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* ──────── TAB 1: ข้อมูลทั่วไปและทะเบียนบ้าน (ACPNAM, ACPDET) ──────── */}
              {activeTab === 1 && (
                <div className="space-y-4">
                  {/* Primary Key & Identification Box */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <CreditCard className="h-4 w-4 text-red-600" />
                      รหัสลูกค้าและประเภทบุคคล (Customer Classification)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          รหัสลูกค้า
                        </label>
                        {modalMode === "EDIT" ? (
                          <Input
                            disabled
                            value={formData.customer_code || formData.customer_no}
                            className="h-8 font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          />
                        ) : (
                          <Input
                            disabled
                            value="สร้างรหัสอัตโนมัติ (AUTO)"
                            className="h-8 font-mono text-slate-500 bg-slate-100"
                          />
                        )}
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ประเภทลูกค้า
                        </label>
                        <div className="flex rounded-md border border-slate-300 p-0.5 bg-white">
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, entity_type: "1" }))}
                            className={`flex-1 py-1 rounded text-xs font-semibold transition ${
                              formData.entity_type === "1" ? "bg-red-700 text-white" : "text-slate-600"
                            }`}
                          >
                            1 — บุคคลทั่วไป
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormData((prev) => ({ ...prev, entity_type: "2" }))}
                            className={`flex-1 py-1 rounded text-xs font-semibold transition ${
                              formData.entity_type === "2" ? "bg-red-700 text-white" : "text-slate-600"
                            }`}
                          >
                            2 — นิติบุคคล
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          คำนำหน้าชื่อ
                        </label>
                        <select
                          value={formData.prefix}
                          onChange={(e) => setFormData((prev) => ({ ...prev, prefix: e.target.value }))}
                          className="h-8 w-full border border-slate-300 rounded px-2 text-xs bg-white dark:bg-slate-800"
                        >
                          <option value="1">1 — นาย</option>
                          <option value="2">2 — นาง</option>
                          <option value="3">3 — นางสาว</option>
                          <option value="4">4 — บริษัท / ห้างหุ้นส่วน</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สถานะการใช้งาน
                        </label>
                        <div className="flex items-center gap-2 pt-1">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="customer_status"
                              value="A"
                              checked={formData.status === "A"}
                              onChange={() => setFormData((prev) => ({ ...prev, status: "A" }))}
                              className="text-emerald-600"
                            />
                            <span className="font-medium text-emerald-700">ใช้งาน (Active)</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer ml-3">
                            <input
                              type="radio"
                              name="customer_status"
                              value="I"
                              checked={formData.status === "I"}
                              onChange={() => setFormData((prev) => ({ ...prev, status: "I" }))}
                              className="text-slate-600"
                            />
                            <span className="font-medium text-slate-600">ยกเลิก (Inactive)</span>
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ชื่อจริง / ชื่อองค์กร <span className="text-red-600">*</span>
                        </label>
                        <Input
                          maxLength={30}
                          value={formData.first_name}
                          onChange={(e) => setFormData((prev) => ({ ...prev, first_name: e.target.value }))}
                          className="h-8 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          นามสกุล (ถ้ามี)
                        </label>
                        <Input
                          maxLength={30}
                          value={formData.last_name}
                          onChange={(e) => setFormData((prev) => ({ ...prev, last_name: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Identification & Civil Status */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <User className="h-4 w-4 text-blue-600" />
                      ข้อมูลประวัติส่วนบุคคล (Personal Details — ACPDET)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เลขประจำตัวประชาชน 13 หลัก
                        </label>
                        <Input
                          maxLength={13}
                          value={formData.id_card}
                          onChange={(e) => setFormData((prev) => ({ ...prev, id_card: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เบอร์โทรศัพท์ติดต่อ
                        </label>
                        <Input
                          maxLength={20}
                          value={formData.phone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          วัน/เดือน/ปี เกิด
                        </label>
                        <AS400DatePicker
                          value={formData.birth_date}
                          onChange={(v) => setFormData((prev) => ({ ...prev, birth_date: v }))}
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เพศ
                        </label>
                        <select
                          value={formData.gender}
                          onChange={(e) => setFormData((prev) => ({ ...prev, gender: e.target.value }))}
                          className="h-8 w-full border border-slate-300 rounded px-2 text-xs bg-white dark:bg-slate-800"
                        >
                          <option value="M">ชาย (Male)</option>
                          <option value="F">หญิง (Female)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สถานภาพสมรส
                        </label>
                        <select
                          value={formData.marital_status}
                          onChange={(e) => setFormData((prev) => ({ ...prev, marital_status: e.target.value }))}
                          className="h-8 w-full border border-slate-300 rounded px-2 text-xs bg-white dark:bg-slate-800"
                        >
                          <option value="S">โสด (Single)</option>
                          <option value="M">สมรส (Married)</option>
                          <option value="D">หย่าร้าง (Divorced)</option>
                          <option value="W">หม้าย (Widowed)</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สัญชาติ
                        </label>
                        <Input
                          maxLength={3}
                          value={formData.nationality}
                          onChange={(e) => setFormData((prev) => ({ ...prev, nationality: e.target.value.toUpperCase() }))}
                          className="h-8 font-mono"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ศาสนา
                        </label>
                        <select
                          value={formData.religion}
                          onChange={(e) => setFormData((prev) => ({ ...prev, religion: e.target.value }))}
                          className="h-8 w-full border border-slate-300 rounded px-2 text-xs bg-white dark:bg-slate-800"
                        >
                          <option value="001">001 — พุทธ</option>
                          <option value="002">002 — คริสต์</option>
                          <option value="003">003 — อิสลาม</option>
                          <option value="999">999 — อื่นๆ</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Registered Address */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <Home className="h-4 w-4 text-emerald-600" />
                      ที่อยู่ตามทะเบียนบ้าน (Registered Home Address)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่ บรรทัดที่ 1 (เลขที่, หมู่บ้าน, ซอย, ถนน)
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.reg_address1}
                          onChange={(e) => setFormData((prev) => ({ ...prev, reg_address1: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่ บรรทัดที่ 2 (ตำบล, อำเภอ, จังหวัด)
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.reg_address2}
                          onChange={(e) => setFormData((prev) => ({ ...prev, reg_address2: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          รหัสไปรษณีย์
                        </label>
                        <Input
                          maxLength={10}
                          value={formData.reg_zipcode}
                          onChange={(e) => setFormData((prev) => ({ ...prev, reg_zipcode: e.target.value }))}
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
                          className="h-8 bg-slate-100 border-slate-300 text-slate-700 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สาขา
                        </label>
                        <Input
                          disabled
                          value="00 — สำนักงานใหญ่"
                          className="h-8 bg-slate-100 border-slate-300 text-slate-700 font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ──────── TAB 2: ที่อยู่ปัจจุบันและจัดส่งเอกสาร (ACPACM) ──────── */}
              {activeTab === 2 && (
                <div className="space-y-4">
                  {/* Current Address */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <div className="flex items-center justify-between border-b pb-2">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-red-600" />
                        ที่อยู่ปัจจุบันสำหรับติดต่อ (Current Residence Address)
                      </h3>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={copyRegToCurrent}
                        className="h-7 text-xs text-blue-700 border-blue-300 hover:bg-blue-50"
                      >
                        คัดลอกจากทะเบียนบ้าน
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่ปัจจุบัน บรรทัดที่ 1
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.cur_address1}
                          onChange={(e) => setFormData((prev) => ({ ...prev, cur_address1: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่ปัจจุบัน บรรทัดที่ 2
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.cur_address2}
                          onChange={(e) => setFormData((prev) => ({ ...prev, cur_address2: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          รหัสไปรษณีย์
                        </label>
                        <Input
                          maxLength={10}
                          value={formData.cur_zipcode}
                          onChange={(e) => setFormData((prev) => ({ ...prev, cur_zipcode: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เบอร์โทรศัพท์ที่อยู่ปัจจุบัน
                        </label>
                        <Input
                          maxLength={20}
                          value={formData.cur_phone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, cur_phone: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Document Delivery Address */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <div className="flex items-center justify-between border-b pb-2">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-indigo-600" />
                        สถานที่จัดส่งเอกสารและใบเสร็จ (Mailing & Document Delivery)
                      </h3>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={copyRegToDelivery}
                        className="h-7 text-xs text-blue-700 border-blue-300 hover:bg-blue-50"
                      >
                        คัดลอกจากทะเบียนบ้าน
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สถานที่จัดส่งเอกสาร บรรทัดที่ 1
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.doc_address1}
                          onChange={(e) => setFormData((prev) => ({ ...prev, doc_address1: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สถานที่จัดส่งเอกสาร บรรทัดที่ 2
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.doc_address2}
                          onChange={(e) => setFormData((prev) => ({ ...prev, doc_address2: e.target.value }))}
                          className="h-8"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          รหัสไปรษณีย์
                        </label>
                        <Input
                          maxLength={10}
                          value={formData.doc_zipcode}
                          onChange={(e) => setFormData((prev) => ({ ...prev, doc_zipcode: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เบอร์โทรศัพท์ผู้รับเอกสาร
                        </label>
                        <Input
                          maxLength={20}
                          value={formData.doc_phone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, doc_phone: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ──────── TAB 3: ข้อมูลอาชีพ การเงิน และคู่สมรส (ACPEDT, ACPFML) ──────── */}
              {activeTab === 3 && (
                <div className="space-y-4">
                  {/* Career & Financial Profile */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <Briefcase className="h-4 w-4 text-emerald-600" />
                      ข้อมูลอาชีพและสถานะทางการเงิน (Career & Financial Profile)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          อาชีพ / ประเภทธุรกิจ
                        </label>
                        <Input
                          maxLength={30}
                          value={formData.occupation}
                          onChange={(e) => setFormData((prev) => ({ ...prev, occupation: e.target.value }))}
                          className="h-8"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ตำแหน่งงาน
                        </label>
                        <Input
                          maxLength={30}
                          value={formData.position}
                          onChange={(e) => setFormData((prev) => ({ ...prev, position: e.target.value }))}
                          className="h-8"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เงินเดือนประจำ (บาท/เดือน)
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.salary}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setFormData((prev) => ({ ...prev, salary: parseFloat(e.target.value) || 0 }))}
                          className="h-8 font-mono text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          รายได้อื่นๆ / โบนัส (บาท/เดือน)
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.other_income}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setFormData((prev) => ({ ...prev, other_income: parseFloat(e.target.value) || 0 }))}
                          className="h-8 font-mono text-right"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ค่าใช้จ่ายโดยประมาณ (บาท/เดือน)
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.expenses}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setFormData((prev) => ({ ...prev, expenses: parseFloat(e.target.value) || 0 }))}
                          className="h-8 font-mono text-right text-red-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ชื่อสถานที่ทำงาน / บริษัท
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.workplace_name}
                          onChange={(e) => setFormData((prev) => ({ ...prev, workplace_name: e.target.value }))}
                          className="h-8"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ที่อยู่สถานที่ทำงาน
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.workplace_address1}
                          onChange={(e) => setFormData((prev) => ({ ...prev, workplace_address1: e.target.value }))}
                          className="h-8"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เบอร์โทรศัพท์ที่ทำงาน
                        </label>
                        <Input
                          maxLength={20}
                          value={formData.workplace_phone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, workplace_phone: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Spouse & Family Information */}
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <Heart className="h-4 w-4 text-pink-600" />
                      ข้อมูลคู่สมรสและบุคคลอ้างอิง (Spouse Information — ACPFML)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          ชื่อ-นามสกุล คู่สมรส
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.spouse_name}
                          onChange={(e) => setFormData((prev) => ({ ...prev, spouse_name: e.target.value }))}
                          className="h-8"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          สถานที่ทำงานของคู่สมรส
                        </label>
                        <Input
                          maxLength={40}
                          value={formData.spouse_workplace}
                          onChange={(e) => setFormData((prev) => ({ ...prev, spouse_workplace: e.target.value }))}
                          className="h-8"
                        />
                      </div>

                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          เบอร์โทรศัพท์คู่สมรส
                        </label>
                        <Input
                          maxLength={20}
                          value={formData.spouse_phone}
                          onChange={(e) => setFormData((prev) => ({ ...prev, spouse_phone: e.target.value }))}
                          className="h-8 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ──────── TAB 4: ประวัติสั่งจองรถยนต์ (BIKOT5 Orders History) ──────── */}
              {activeTab === 4 && modalMode === "EDIT" && (
                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-lg p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b pb-2">
                      <Car className="h-4 w-4 text-red-600" />
                      ประวัติการสั่งจองและซื้อรถยนต์ (Car Booking History from BIKOT5)
                    </h3>

                    {(!formData.orders_history || formData.orders_history.length === 0) ? (
                      <p className="text-slate-400 py-8 text-center text-xs">
                        ยังไม่มีประวัติการสั่งจองรถยนต์ในระบบ BIKOT5
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 uppercase">
                          <tr>
                            <th className="py-2 px-3">เลขที่ใบสั่งจอง</th>
                            <th className="py-2 px-3">วันที่จอง</th>
                            <th className="py-2 px-3">เลขคัสซี</th>
                            <th className="py-2 px-3">แบบรุ่น</th>
                            <th className="py-2 px-3 text-right">ยอดสุทธิ (บาท)</th>
                            <th className="py-2 px-3 text-center">สถานะ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {formData.orders_history.map((ord) => (
                            <tr key={ord.order_no} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono font-bold text-red-700">
                                {ord.order_no}
                              </td>
                              <td className="py-2 px-3 font-mono">{ord.order_date}</td>
                              <td className="py-2 px-3 font-mono font-semibold">{ord.chassis_no}</td>
                              <td className="py-2 px-3">{ord.model_code}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold">
                                {ord.net_price.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <Badge
                                  className={`text-[10px] ${
                                    ord.status === "I"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : ord.status === "A"
                                      ? "bg-blue-100 text-blue-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {ord.status === "I" ? "ส่งมอบแล้ว" : ord.status === "A" ? "อนุมัติแล้ว" : "จองใหม่"}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ── MODAL FOOTER ── */}
            <div className="bg-slate-100 dark:bg-slate-800 px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
              <div className="text-[11px] text-slate-500 font-mono">
                {modalMode === "CREATE"
                  ? "กดบันทึกเพื่อบันทึกข้อมูลและสร้างรหัสลูกค้า 5 หลักอัตโนมัติ"
                  : `กำลังแก้ไขข้อมูลลูกค้ารหัส ${formData.customer_code || formData.customer_no}`}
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
                  onClick={handleSaveCustomer}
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
