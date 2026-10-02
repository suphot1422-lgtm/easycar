"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Car,
  Gift,
  Plus,
  RefreshCw,
  Search,
  Copy,
  Trash2,
  Edit,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  X,
  Save,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 10

interface FreeGiftItem {
  status: string
  format_type: string
  model_code: string
  seq_no: number
  item_code: string
  qty1: number
  qty2: number
  unit_price1: number
  unit_price2: number
  line_amount: number
  item_name_thai: string
  item_name_eng: string
}

interface ModelSummary {
  model_code: string
  items_count: number
  total_standard_amount: number
  model_name_thai: string
  model_name_eng: string
}

interface AccessoryLookupItem {
  item_code: string
  item_name_thai: string
  item_name_eng: string
  unit_price: number
  unit_label: string
}

export default function CRM130CPage() {
  const router = useRouter()

  // State
  const [models, setModels] = useState<ModelSummary[]>([])
  const [selectedModel, setSelectedModel] = useState<string>("001")
  const [items, setItems] = useState<FreeGiftItem[]>([])
  const [totalAmount, setTotalAmount] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [page, setPage] = useState<number>(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // Notification Toast
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null)

  // Edit / Add Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [modalMode, setModalMode] = useState<"add" | "edit">("add")
  const [editForm, setEditForm] = useState<{
    model_code: string
    seq_no: number | null
    item_code: string
    item_name_thai: string
    qty1: number
    qty2: number
    unit_price1: number
    unit_price2: number
    status: string
  }>({
    model_code: "001",
    seq_no: null,
    item_code: "",
    item_name_thai: "",
    qty1: 1,
    qty2: 0,
    unit_price1: 0,
    unit_price2: 0,
    status: "A",
  })

  // Copy Modal State (F5)
  const [isCopyModalOpen, setIsCopyModalOpen] = useState<boolean>(false)
  const [copySourceModel, setCopySourceModel] = useState<string>("")
  const [copyOverwrite, setCopyOverwrite] = useState<boolean>(true)

  // Item Lookup Modal (F4)
  const [isLookupOpen, setIsLookupOpen] = useState<boolean>(false)
  const [lookupQuery, setLookupQuery] = useState<string>("")
  const [lookupResults, setLookupResults] = useState<AccessoryLookupItem[]>([])
  const [isLookupLoading, setIsLookupLoading] = useState<boolean>(false)

  // Show notification helper
  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ type, message })
    setTimeout(() => setNotification(null), 3500)
  }

  // Load Models
  const loadModels = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/car/free-gifts/models")
      if (res.ok) {
        const data: ModelSummary[] = await res.json()
        setModels(data)
        if (data.length > 0 && !selectedModel) {
          setSelectedModel(data[0].model_code)
        }
      }
    } catch {
      showToast("เกิดข้อผิดพลาดในการดึงรายการรุ่นรถ", "error")
    }
  }, [selectedModel])

  // Load Items for Selected Model
  const loadItems = useCallback(async (modelCode: string, search: string = "") => {
    if (!modelCode) return
    setLoading(true)
    try {
      const url = `/api/v1/car/free-gifts?model_code=${encodeURIComponent(modelCode)}${
        search ? `&search=${encodeURIComponent(search)}` : ""
      }`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalAmount(data.total_standard_amount || 0)
        setPage(1)
        setSelectedRowIndex(0)
      } else {
        showToast("ไม่สามารถดึงข้อมูลรายการของแถมได้", "error")
      }
    } catch {
      showToast("เชื่อมต่อระบบขัดข้อง", "error")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadModels()
  }, [loadModels])

  useEffect(() => {
    if (selectedModel) {
      loadItems(selectedModel, searchQuery)
    }
  }, [selectedModel, searchQuery, loadItems])

  // Filtered & Paginated Items
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items
    const q = searchQuery.toLowerCase()
    return items.filter(
      (it) =>
        it.item_code.toLowerCase().includes(q) ||
        (it.item_name_thai && it.item_name_thai.toLowerCase().includes(q))
    )
  }, [items, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  // Open Add Modal
  const handleOpenAdd = () => {
    setModalMode("add")
    setEditForm({
      model_code: selectedModel,
      seq_no: null,
      item_code: "",
      item_name_thai: "",
      qty1: 1,
      qty2: 0,
      unit_price1: 0,
      unit_price2: 0,
      status: "A",
    })
    setIsModalOpen(true)
  }

  // Open Edit Modal
  const handleOpenEdit = (item: FreeGiftItem) => {
    setModalMode("edit")
    setEditForm({
      model_code: item.model_code,
      seq_no: item.seq_no,
      item_code: item.item_code,
      item_name_thai: item.item_name_thai,
      qty1: item.qty1,
      qty2: item.qty2,
      unit_price1: item.unit_price1,
      unit_price2: item.unit_price2,
      status: item.status || "A",
    })
    setIsModalOpen(true)
  }

  // Delete Item
  const handleDeleteItem = async (item: FreeGiftItem) => {
    if (!confirm(`ยืนยันการลบรายการ ${item.item_code} (ลำดับที่ ${item.seq_no})?`)) return
    try {
      const res = await fetch(`/api/v1/car/free-gifts/${encodeURIComponent(item.model_code)}/${item.seq_no}`, {
        method: "DELETE",
      })
      if (res.ok) {
        showToast(`ลบรายการ ${item.item_code} สำเร็จ`)
        loadItems(selectedModel, searchQuery)
        loadModels()
      } else {
        const err = await res.json()
        showToast(err.detail || "ไม่สามารถลบรายการได้", "error")
      }
    } catch {
      showToast("เชื่อมต่อระบบขัดข้อง", "error")
    }
  }

  // Save Add/Edit
  const handleSaveItem = async () => {
    if (!editForm.item_code.trim()) {
      showToast("กรุณาระบุรหัสของแถม/อุปกรณ์", "error")
      return
    }

    try {
      const res = await fetch("/api/v1/car/free-gifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model_code: editForm.model_code,
          seq_no: editForm.seq_no,
          item_code: editForm.item_code.trim(),
          qty1: Number(editForm.qty1) || 0,
          qty2: Number(editForm.qty2) || 0,
          unit_price1: Number(editForm.unit_price1) || 0,
          unit_price2: Number(editForm.unit_price2) || 0,
          status: editForm.status,
        }),
      })

      if (res.ok) {
        showToast(modalMode === "add" ? "เพิ่มรายการของแถมสำเร็จ" : "แก้ไขรายการสำเร็จ")
        setIsModalOpen(false)
        loadItems(selectedModel, searchQuery)
        loadModels()
      } else {
        const err = await res.json()
        showToast(err.detail || "บันทึกข้อมูลไม่สำเร็จ", "error")
      }
    } catch {
      showToast("เชื่อมต่อระบบขัดข้อง", "error")
    }
  }

  // Copy From Model (F5)
  const handleCopyModel = async () => {
    if (!copySourceModel) {
      showToast("กรุณาเลือกรุ่นต้นทาง", "error")
      return
    }

    try {
      const res = await fetch("/api/v1/car/free-gifts/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_model_code: copySourceModel,
          target_model_code: selectedModel,
          overwrite: copyOverwrite,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        showToast(data.message || "คัดลอกรายการของแถมสำเร็จ")
        setIsCopyModalOpen(false)
        loadItems(selectedModel, searchQuery)
        loadModels()
      } else {
        const err = await res.json()
        showToast(err.detail || "คัดลอกข้อมูลไม่สำเร็จ", "error")
      }
    } catch {
      showToast("เชื่อมต่อระบบขัดข้อง", "error")
    }
  }

  // Search Accessories Lookup (F4)
  const handleSearchLookup = async (q: string) => {
    setIsLookupLoading(true)
    try {
      const res = await fetch(`/api/v1/car/lookups/accessories-items?search=${encodeURIComponent(q)}`)
      if (res.ok) {
        const data = await res.json()
        setLookupResults(data)
      }
    } catch {
      showToast("ค้นหาอุปกรณ์ขัดข้อง", "error")
    } finally {
      setIsLookupLoading(false)
    }
  }

  // Select Item from Lookup
  const handleSelectItem = (item: AccessoryLookupItem) => {
    setEditForm((prev) => ({
      ...prev,
      item_code: item.item_code,
      item_name_thai: item.item_name_thai || item.item_code,
      unit_price1: item.unit_price || prev.unit_price1,
    }))
    setIsLookupOpen(false)
  }

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM130C",
      reportTitle: `การจัดของแถมตามสินค้ารถยนต์ รุ่น ${selectedModel}`,
      params: { "รุ่นรถยนต์": selectedModel },
      headers: [
        "ลำดับ",
        "รหัสรุ่นรถ",
        "รหัสของแถม",
        "ชื่อรายการ",
        "จำนวน 1",
        "จำนวน 2",
        "ราคาต่อหน่วย (บาท)",
        "รวมเป็นเงิน (บาท)",
        "สถานะ",
      ],
      rows: filteredItems.map((it) => [
        it.seq_no,
        it.model_code,
        it.item_code,
        it.item_name_thai || it.item_code,
        it.qty1,
        it.qty2,
        it.unit_price1,
        it.line_amount,
        it.status === "A" ? "ใช้งาน" : "ยกเลิก",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "มูลค่ารวมมาตรฐาน": totalAmount,
      },
    })
  }

  // Keyboard navigation & AS/400 Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isInput = ["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)

      if (e.key === "F1") {
        e.preventDefault()
        if (!isModalOpen && !isLookupOpen && !isCopyModalOpen) {
          handleOpenAdd()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (!isModalOpen && !isLookupOpen) {
          setIsCopyModalOpen(true)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        loadItems(selectedModel, searchQuery)
        loadModels()
      } else if (e.key === "Escape") {
        if (isLookupOpen) {
          setIsLookupOpen(false)
        } else if (isCopyModalOpen) {
          setIsCopyModalOpen(false)
        } else if (isModalOpen) {
          setIsModalOpen(false)
        }
      }

      // Arrow keys navigation in table
      if (!isInput && !isModalOpen && !isLookupOpen && !isCopyModalOpen && currentPageItems.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.min(prev + 1, currentPageItems.length - 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.max(prev - 1, 0))
        } else if (e.key === "Enter") {
          e.preventDefault()
          if (currentPageItems[selectedRowIndex]) {
            handleOpenEdit(currentPageItems[selectedRowIndex])
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [currentPageItems, selectedRowIndex, isModalOpen, isLookupOpen, isCopyModalOpen, selectedModel, searchQuery, loadItems, loadModels, router])

  // Current Model Info
  const currentModelInfo = useMemo(() => {
    return models.find((m) => m.model_code === selectedModel) || {
      model_code: selectedModel,
      items_count: items.length,
      total_standard_amount: totalAmount,
      model_name_thai: `รุ่นมาตรฐาน ${selectedModel}`,
      model_name_eng: `Model ${selectedModel}`,
    }
  }, [models, selectedModel, items.length, totalAmount])

  return (
    <div className="min-h-screen bg-slate-50 pb-16 font-sans text-slate-800">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-[9999] flex items-center gap-2 px-4 py-3 rounded-lg shadow-xl text-white text-sm font-medium transition-all transform animate-in fade-in slide-in-from-top-2 ${
            notification.type === "success" ? "bg-emerald-600 border border-emerald-500" : "bg-red-600 border border-red-500"
          }`}
        >
          {notification.type === "success" ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 1: Top Navigation Bar & Action Header (Standard White Card)        */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="px-2 py-0.5 text-xs font-mono font-bold bg-blue-50 text-blue-700 border-blue-300">
                CRM130C
              </Badge>
              <h1 className="text-base font-bold text-slate-800">
                บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์ (Accessories & Free Gifts Standards)
              </h1>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]">
                {items.length} รายการมาตรฐาน
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadItems(selectedModel, searchQuery)
                loadModels()
              }}
              disabled={loading}
              className="h-8 text-xs border-slate-200 hover:bg-slate-50 flex items-center gap-1 text-slate-700"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 2: Filter & Model Selector Bar                                    */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="mx-3 mt-3 p-3 bg-white border border-slate-200 rounded shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[300px]">
          {/* Model Selector Dropdown */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-xs">
            <Car className="w-4 h-4 text-blue-600 flex-shrink-0" />
            <span className="text-slate-600 font-semibold whitespace-nowrap">รุ่นรถยนต์ (Model):</span>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer text-xs"
            >
              {models.map((m) => (
                <option key={m.model_code} value={m.model_code}>
                  {m.model_code} — {m.model_name_thai} ({m.items_count} รายการ)
                </option>
              ))}
            </select>
          </div>

          {/* Model Info Badge */}
          <span className="text-xs font-mono font-bold bg-blue-50 text-blue-700 px-2 py-1 rounded border border-blue-200">
            รหัส: {currentModelInfo.model_code}
          </span>
          <span className="text-xs text-slate-600 hidden sm:inline">
            {currentModelInfo.model_name_thai}
          </span>

          {/* Search Box */}
          <div className="relative flex-1 min-w-[200px] max-w-sm ml-auto">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัสของแถม, ชื่อรายการอุปกรณ์..."
              className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
              maxLength={40}
            />
          </div>
        </div>

        {/* Quick Amount Summary */}
        <div className="flex items-center gap-3 text-xs bg-slate-50 px-3 py-1.5 rounded border border-slate-200">
          <span className="text-slate-500 font-medium">มูลค่ารวมมาตรฐาน:</span>
          <span className="font-mono font-bold text-emerald-700 text-sm">
            ฿{totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 3: Subfile Data Table                                             */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="mx-3 mt-3 bg-white border border-slate-200 rounded shadow-xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-100 border-b border-slate-200 font-semibold text-slate-700">
              <tr>
                <th className="py-2 px-3 w-12 text-center">#</th>
                <th className="py-2 px-3 w-16 text-center">ลำดับ</th>
                <th className="py-2 px-3 w-36">รหัสของแถม/อุปกรณ์</th>
                <th className="py-2 px-3">ชื่อรายการของแถม / อุปกรณ์ตกแต่ง</th>
                <th className="py-2 px-3 w-24 text-right">จำนวน 1</th>
                <th className="py-2 px-3 w-20 text-right">จำนวน 2</th>
                <th className="py-2 px-3 w-32 text-right">ราคา/หน่วย (บาท)</th>
                <th className="py-2 px-3 w-36 text-right">รวมเป็นเงิน (บาท)</th>
                <th className="py-2 px-3 w-24 text-center">สถานะ</th>
                <th className="py-2 px-3 w-20 text-center">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-500" />
                    กำลังโหลดรายการของแถมของรุ่น {selectedModel}...
                  </td>
                </tr>
              ) : currentPageItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-14 text-center text-slate-400">
                    <Gift className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    ไม่พบรายการของแถมสำหรับรุ่น {selectedModel}
                  </td>
                </tr>
              ) : (
                currentPageItems.map((item, idx) => {
                  const isSelected = idx === selectedRowIndex
                  return (
                    <tr
                      key={`${item.model_code}-${item.seq_no}`}
                      onClick={() => setSelectedRowIndex(idx)}
                      onDoubleClick={() => handleOpenEdit(item)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-amber-100/90 font-medium text-slate-900 border-l-4 border-l-red-600"
                          : idx % 2 === 0
                          ? "bg-white hover:bg-slate-50"
                          : "bg-slate-50/50 hover:bg-slate-50"
                      }`}
                    >
                      <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                        {isSelected ? <span className="text-red-600 font-bold">▶</span> : (page - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-slate-600">
                        {item.seq_no}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-blue-700">
                        {item.item_code}
                      </td>
                      <td className="py-2 px-3 text-slate-900 font-medium">
                        {item.item_name_thai || item.item_code}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-800">
                        {item.qty1.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-500">
                        {item.qty2 || 0}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700">
                        {item.unit_price1.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                        {item.line_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <Badge
                          className={`text-[10px] font-normal ${
                            item.status === "A"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : "bg-slate-200 text-slate-700 border-slate-300"
                          }`}
                        >
                          {item.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenEdit(item)
                            }}
                            className="p-1 text-slate-500 hover:text-blue-600 rounded transition-colors"
                            title="แก้ไขรายการ"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteItem(item)
                            }}
                            className="p-1 text-slate-500 hover:text-red-600 rounded transition-colors"
                            title="ลบรายการ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-2.5 bg-slate-50/80 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">
            แสดง {filteredItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง {Math.min(page * PAGE_SIZE, filteredItems.length)} จากทั้งหมด <span className="font-bold text-slate-900">{filteredItems.length}</span> รายการ
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedRowIndex(0); }}
              className="h-7 text-xs border-slate-300"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>ก่อนหน้า</span>
            </Button>
            <span className="px-2 font-medium font-mono text-slate-700">
              หน้า {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => { setPage((p) => Math.min(totalPages, p + 1)); setSelectedRowIndex(0); }}
              className="h-7 text-xs border-slate-300"
            >
              <span>ถัดไป</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Section 4: Locked Sticky Footer Bar (Image 1 Standard - Solid White)      */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-20 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] px-4 py-2 flex items-center justify-between gap-3 text-xs select-none">
        <div className="flex items-center gap-3 mr-4 min-w-0">
          <span className="text-slate-600">
            รุ่นที่เลือก: <span className="font-mono font-bold text-blue-700">{selectedModel}</span> ({currentModelInfo.model_name_thai})
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-600">
            จำนวนของแถม: <span className="font-mono font-bold text-slate-900">{items.length}</span> รายการ
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-600">
            มูลค่ารวม:{" "}
            <span className="font-mono font-bold text-emerald-700">
              ฿{totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </span>
          <span className="text-slate-300 hidden md:inline">|</span>
          <span className="text-slate-400 font-mono text-[11px] hidden md:inline">
            [F1] เพิ่มรายการ | [F5] คัดลอกรุ่น | [F12] รีเฟรช | [F3] ออก
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Primary Action Button */}
          <Button
            type="button"
            size="sm"
            onClick={handleOpenAdd}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3.5 font-medium shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายการของแถม (F1)</span>
          </Button>

          {/* Copy From Other Model Button (F5) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsCopyModalOpen(true)}
            className="border-slate-300 text-slate-700 h-8 px-3 text-xs flex items-center gap-1.5 hover:bg-slate-50"
          >
            <Copy className="w-3.5 h-3.5 text-indigo-600" />
            <span>คัดลอกจากรุ่นอื่น (F5)</span>
          </Button>

          {/* Export Excel Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="border-slate-300 text-slate-700 h-8 px-3 text-xs flex items-center gap-1.5 hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>ส่งออก Excel</span>
          </Button>

          {/* Global Exit Button on Far Right */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/car-sales")}
            className="border-slate-300 text-slate-700 h-8 px-4 text-xs hover:bg-slate-100"
          >
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Modal 1: Add / Edit Line Modal                                            */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-amber-400" />
                <h2 className="text-sm font-bold">
                  {modalMode === "add" ? "เพิ่มรายการของแถม/อุปกรณ์ (Add Item)" : `แก้ไขรายการของแถมลำดับที่ ${editForm.seq_no}`}
                </h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              {/* Model & Seq (Locked) */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    รหัสรุ่นรถยนต์ (Model Code)
                  </label>
                  <input
                    type="text"
                    value={editForm.model_code}
                    disabled
                    className="w-full bg-slate-100 border border-slate-300 rounded-md px-3 py-2 font-mono font-bold text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    ลำดับรายการ (Seq No.)
                  </label>
                  <input
                    type="text"
                    value={editForm.seq_no !== null ? String(editForm.seq_no) : "อัตโนมัติ (ถัดไป)"}
                    disabled
                    className="w-full bg-slate-100 border border-slate-300 rounded-md px-3 py-2 font-mono font-bold text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              {/* Item Code & Lookup */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  รหัสของแถม / อุปกรณ์ตกแต่ง <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editForm.item_code}
                    onChange={(e) => setEditForm({ ...editForm, item_code: e.target.value })}
                    maxLength={20}
                    autoFocus
                    className="flex-1 bg-white border border-slate-300 rounded-md px-3 py-2 font-mono font-bold text-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsLookupOpen(true)
                      handleSearchLookup("")
                    }}
                    className="flex items-center gap-1 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-md font-semibold"
                    title="ค้นหารายการอุปกรณ์ [F4]"
                  >
                    <Search className="w-4 h-4" />
                    <span>ค้นหา [F4]</span>
                  </button>
                </div>
              </div>

              {/* Item Name */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  ชื่อรายการของแถม / อุปกรณ์
                </label>
                <input
                  type="text"
                  value={editForm.item_name_thai}
                  onChange={(e) => setEditForm({ ...editForm, item_name_thai: e.target.value })}
                  maxLength={40}
                  className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Quantities & Prices */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    จำนวน 1 (Qty 1)
                  </label>
                  <input
                    type="number"
                    value={editForm.qty1}
                    onChange={(e) => setEditForm({ ...editForm, qty1: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    ราคาต่อหน่วย 1 (บาท)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editForm.unit_price1}
                    onChange={(e) => setEditForm({ ...editForm, unit_price1: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    จำนวน 2 (Qty 2)
                  </label>
                  <input
                    type="number"
                    value={editForm.qty2}
                    onChange={(e) => setEditForm({ ...editForm, qty2: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    ราคาต่อหน่วย 2 (บาท)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    value={editForm.unit_price2}
                    onChange={(e) => setEditForm({ ...editForm, unit_price2: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Total Calculation Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  รวมมูลค่ารายการนี้:
                </span>
                <span className="font-mono font-bold text-base text-emerald-600">
                  ฿{(editForm.qty1 * editForm.unit_price1).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>

              {/* Status Toggle */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  สถานะการใช้งาน
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, status: "A" })}
                    className={`flex-1 py-1.5 rounded-md font-semibold text-xs border transition-colors ${
                      editForm.status === "A"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-100 text-slate-700 border-slate-300"
                    }`}
                  >
                    ใช้งาน (Active - A)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, status: "I" })}
                    className={`flex-1 py-1.5 rounded-md font-semibold text-xs border transition-colors ${
                      editForm.status === "I"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-slate-100 text-slate-700 border-slate-300"
                    }`}
                  >
                    ระงับใช้งาน (Inactive - I)
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-100 px-5 py-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
                className="h-8 text-xs border-slate-300 text-slate-700"
              >
                ยกเลิก (F12)
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveItem}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-4 font-semibold shadow-sm flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>บันทึก (Enter)</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Modal 2: Copy From Other Model Modal (F5)                                */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      {isCopyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Copy className="w-5 h-5 text-amber-400" />
                <h2 className="text-sm font-bold">คัดลอกชุดของแถมจากรุ่นอื่น (Copy Standards)</h2>
              </div>
              <button
                onClick={() => setIsCopyModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  รุ่นปลายทางที่จะรับข้อมูล (Target Model)
                </label>
                <input
                  type="text"
                  value={`${selectedModel} — ${currentModelInfo.model_name_thai}`}
                  disabled
                  className="w-full bg-slate-100 border border-slate-300 rounded-md px-3 py-2 font-mono font-bold text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  เลือกรุ่นต้นทางที่ต้องการคัดลอก (Source Model) <span className="text-red-500">*</span>
                </label>
                <select
                  value={copySourceModel}
                  onChange={(e) => setCopySourceModel(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">-- เลือกรุ่นต้นทาง --</option>
                  {models
                    .filter((m) => m.model_code !== selectedModel)
                    .map((m) => (
                      <option key={m.model_code} value={m.model_code}>
                        {m.model_code} — {m.model_name_thai} ({m.items_count} รายการ, ฿
                        {m.total_standard_amount.toLocaleString()})
                      </option>
                    ))}
                </select>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={copyOverwrite}
                    onChange={(e) => setCopyOverwrite(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                  />
                  <span className="text-slate-700 font-medium">
                    เขียนทับรายการเดิมทั้งหมดในรุ่น {selectedModel} (Overwrite)
                  </span>
                </label>
              </div>
            </div>

            <div className="bg-slate-100 px-5 py-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCopyModalOpen(false)}
                className="h-8 text-xs border-slate-300 text-slate-700"
              >
                ยกเลิก (F12)
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleCopyModel}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs h-8 px-4 font-semibold shadow-sm flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>ยืนยันคัดลอก (Enter)</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────── */}
      {/* Modal 3: Item Lookup Dialog Modal (F4)                                    */}
      {/* ───────────────────────────────────────────────────────────────────────── */}
      {isLookupOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Search className="w-5 h-5 text-blue-400" />
                <h2 className="text-sm font-bold">ค้นหารายการของแถม / อุปกรณ์จากคลังสินค้า (BIKPM1)</h2>
              </div>
              <button
                onClick={() => setIsLookupOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 bg-slate-50">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => {
                    setLookupQuery(e.target.value)
                    handleSearchLookup(e.target.value)
                  }}
                  autoFocus
                  maxLength={30}
                  className="w-full bg-white border border-slate-300 rounded-md pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-auto p-2">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 font-semibold text-slate-700">
                  <tr>
                    <th className="py-2 px-3 w-36">รหัสสินค้า</th>
                    <th className="py-2 px-3">ชื่อรายการสินค้า / อุปกรณ์</th>
                    <th className="py-2 px-3 w-28 text-right">ราคาต่อหน่วย</th>
                    <th className="py-2 px-3 w-20 text-center">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLookupLoading ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        กำลังค้นหา...
                      </td>
                    </tr>
                  ) : lookupResults.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        ไม่พบรายการสินค้า
                      </td>
                    </tr>
                  ) : (
                    lookupResults.map((item) => (
                      <tr
                        key={item.item_code}
                        onClick={() => handleSelectItem(item)}
                        className="hover:bg-blue-50 cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">
                          {item.item_code}
                        </td>
                        <td className="py-2 px-3 text-slate-900">
                          {item.item_name_thai || item.item_code}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700">
                          ฿{item.unit_price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectItem(item)
                            }}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold"
                          >
                            เลือก
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-100 px-5 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>แสดง {lookupResults.length} รายการ</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsLookupOpen(false)}
                className="h-7 text-xs border-slate-300 text-slate-700"
              >
                ปิด (F12)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
