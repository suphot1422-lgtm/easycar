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
    qty1: 0,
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

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<FreeGiftItem | null>(null)
  const [isDeleting, setIsDeleting] = useState<boolean>(false)

  // New Model Modal
  const [isNewModelModalOpen, setIsNewModelModalOpen] = useState<boolean>(false)
  const [newModelCode, setNewModelCode] = useState<string>("")
  const [newModelCopyFrom, setNewModelCopyFrom] = useState<string>("")
  const [newModelError, setNewModelError] = useState<string | null>(null)
  const [isCreatingModel, setIsCreatingModel] = useState<boolean>(false)

  // Show notification helper
  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ type, message })
    setTimeout(() => setNotification(null), 3500)
  }

  // Load Models
  const loadModels = useCallback(async (keepDraftModelCode?: string) => {
    try {
      const res = await fetch("/api/v1/car/free-gifts/models")
      if (res.ok) {
        const data: ModelSummary[] = await res.json()
        const merged = [...data]
        const draftCode = keepDraftModelCode || selectedModel
        if (draftCode && !merged.some((m) => m.model_code === draftCode)) {
          merged.push({
            model_code: draftCode,
            items_count: 0,
            total_standard_amount: 0,
            model_name_thai: `รุ่นมาตรฐาน ${draftCode}`,
            model_name_eng: `Model ${draftCode}`,
          })
          merged.sort((a, b) => a.model_code.localeCompare(b.model_code))
        }
        setModels(merged)
        if (merged.length > 0 && !selectedModel) {
          setSelectedModel(merged[0].model_code)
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
      qty1: 0,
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

  // Delete Item — open in-app confirmation modal (no browser confirm())
  const handleDeleteItem = (item: FreeGiftItem) => {
    setDeleteTarget(item)
  }

  const confirmDeleteItem = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      const res = await fetch(
        `/api/v1/car/free-gifts/${encodeURIComponent(deleteTarget.model_code)}/${deleteTarget.seq_no}`,
        { method: "DELETE" }
      )
      if (res.ok) {
        showToast(`ลบรายการ ${deleteTarget.item_code} สำเร็จ`)
        setDeleteTarget(null)
        loadItems(selectedModel, searchQuery)
        loadModels()
      } else {
        const err = await res.json()
        showToast(err.detail || "ไม่สามารถลบรายการได้", "error")
      }
    } catch {
      showToast("เชื่อมต่อระบบขัดข้อง", "error")
    } finally {
      setIsDeleting(false)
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

  const openNewModelModal = () => {
    const numericCodes = models
      .map((m) => m.model_code.trim())
      .filter((c) => /^\d+$/.test(c))
      .map((c) => parseInt(c, 10))
    const nextNum = numericCodes.length > 0 ? Math.max(...numericCodes) + 1 : 1
    setNewModelCode(String(nextNum).padStart(3, "0"))
    setNewModelCopyFrom("")
    setNewModelError(null)
    setIsNewModelModalOpen(true)
  }

  const handleCreateNewModel = async () => {
    const code = newModelCode.trim().toUpperCase()
    if (!code) {
      setNewModelError("กรุณาระบุรหัสรุ่นรถยนต์ใหม่")
      return
    }
    if (models.some((m) => m.model_code.trim().toUpperCase() === code)) {
      setNewModelError(`รหัสรุ่นรถยนต์ ${code} มีอยู่ในระบบแล้ว`)
      return
    }
    setNewModelError(null)
    setIsCreatingModel(true)
    try {
      if (newModelCopyFrom) {
        const res = await fetch("/api/v1/car/free-gifts/copy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source_model_code: newModelCopyFrom,
            target_model_code: code,
            overwrite: false,
          }),
        })
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          setNewModelError(err.detail || "ไม่สามารถสร้างรุ่นใหม่และคัดลอกของแถมได้")
          return
        }
        setIsNewModelModalOpen(false)
        setSelectedModel(code)
        await loadModels(code)
        await loadItems(code, "")
        showToast(`เพิ่มรุ่นรถยนต์ ${code} พร้อมคัดลอกรายการจากรุ่น ${newModelCopyFrom} เรียบร้อย`)
      } else {
        setModels((prev) => {
          const next = [
            ...prev,
            {
              model_code: code,
              items_count: 0,
              total_standard_amount: 0,
              model_name_thai: `รุ่นมาตรฐาน ${code}`,
              model_name_eng: `Model ${code}`,
            },
          ]
          next.sort((a, b) => a.model_code.localeCompare(b.model_code))
          return next
        })
        setSelectedModel(code)
        setItems([])
        setTotalAmount(0)
        setIsNewModelModalOpen(false)
        showToast(`เพิ่มรุ่นรถยนต์ ${code} แล้ว — กด "+ เพิ่มรายการของแถม (F1)" หรือ "คัดลอกจากรุ่นอื่น (F5)" เพื่อบันทึกได้เลย`)
      }
    } catch {
      setNewModelError("เชื่อมต่อระบบขัดข้อง")
    } finally {
      setIsCreatingModel(false)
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
      reportCode: "การจัดของแถมตามสินค้ารถยนต์",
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
        it.status === "A" ? "ปกติ" : "ยกเลิก",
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
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-[9999] flex items-center gap-2 px-3.5 py-2 rounded-lg shadow-lg text-xs font-medium border animate-in fade-in slide-in-from-top-2 ${
            notification.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* 1. Header Bar */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900">
            บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์
          </h1>
          <span className="text-[11px] text-slate-500">
            ทั้งหมด <strong className="text-slate-700">{items.length}</strong> รายการมาตรฐาน
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-600">
          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-medium">
            99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
          </span>
        </div>
      </div>

      {/* 2. Filter & Model Selector Bar (All inputs/selects strictly h-7 / 28px) */}
      <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <Car className="w-3.5 h-3.5 text-red-600 shrink-0" />
          <span className="text-slate-600 font-semibold whitespace-nowrap">รุ่นรถยนต์:</span>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="h-7 px-2 bg-white border border-slate-300 rounded font-semibold text-slate-800 focus:outline-none cursor-pointer text-xs"
          >
            {models.map((m) => (
              <option key={m.model_code} value={m.model_code}>
                {m.model_code} — {m.model_name_thai} ({m.items_count} รายการ)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openNewModelModal}
            className="h-7 px-2.5 rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
            title="เพิ่มรหัสรุ่นรถยนต์ใหม่สำหรับจัดของแถม"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>เพิ่มรุ่นใหม่</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[200px] max-w-xs">
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">ค้นหาของแถม:</span>
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              maxLength={40}
              className="h-7 w-full pl-8 pr-2 text-xs bg-slate-50 border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs bg-slate-50 px-2.5 h-7 rounded border border-slate-200 ml-auto">
          <span className="text-slate-500 font-medium">มูลค่ารวมมาตรฐาน:</span>
          <span className="font-mono font-bold text-emerald-700">
            ฿{totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* 3. Subfile Data Table (Scrollable flex-1 min-h-0) */}
      <div className="flex-1 min-h-0 overflow-auto bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="py-2 px-3 w-10 text-center">#</th>
              <th className="py-2 px-3 w-20 text-center">สถานะ</th>
              <th className="py-2 px-3 w-16 text-center">ลำดับ</th>
              <th className="py-2 px-3 w-36">รหัสของแถม/อุปกรณ์</th>
              <th className="py-2 px-3">ชื่อรายการของแถม / อุปกรณ์ตกแต่ง</th>
              <th className="py-2 px-3 w-20 text-right">จำนวน 1</th>
              <th className="py-2 px-3 w-28 text-right">ราคา/หน่วย 1 (บาท)</th>
              <th className="py-2 px-3 w-20 text-right">จำนวน 2</th>
              <th className="py-2 px-3 w-28 text-right">ราคา/หน่วย 2 (บาท)</th>
              <th className="py-2 px-3 w-32 text-right">รวมเป็นเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1.5 text-red-600" />
                  กำลังโหลดรายการของแถมของรุ่น {selectedModel}...
                </td>
              </tr>
            ) : currentPageItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400">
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
                    title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล"
                    className={`cursor-pointer transition-colors select-none ${
                      isSelected
                        ? "bg-amber-50/90 font-medium text-slate-900"
                        : "hover:bg-slate-50/80"
                    }`}
                  >
                    <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                      {isSelected ? <span className="text-red-600 font-bold">▶</span> : (page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-2 px-3 text-center">
                      {item.status === "A" ? (
                        <span className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ปกติ
                        </span>
                      ) : (
                        <span className="bg-rose-50 text-rose-700 border-rose-300 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                          ยกเลิก
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600">
                      {item.seq_no}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-red-700">
                      {item.item_code}
                    </td>
                    <td className="py-2 px-3 text-slate-900 font-medium">
                      {item.item_name_thai || item.item_code}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">
                      {item.qty1.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700">
                      {item.unit_price1.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">
                      {item.qty2 || 0}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">
                      {(item.unit_price2 || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                      {item.line_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. Bottom Pagination & Action Bar */}
      <div className="shrink-0 border-t border-slate-200 bg-slate-50">
        <div className="px-4 py-1.5 flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-200/70">
          <span>
            ทั้งหมด <strong className="text-slate-700">{filteredItems.length}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
          </span>
          <div className="flex items-center gap-1.5">
            <span>
              หน้า <strong className="text-slate-700">{page}</strong> / {totalPages}
            </span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => { setPage((p) => Math.max(1, p - 1)); setSelectedRowIndex(0); }}
              className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => { setPage((p) => Math.min(totalPages, p + 1)); setSelectedRowIndex(0); }}
              className="h-6 w-6 inline-flex items-center justify-center rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2 bg-slate-100/90 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCopyModalOpen(true)}
              className="h-7 px-3 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-indigo-600" />
              <span>คัดลอกจากรุ่นอื่น (F5)</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="h-7 px-3 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ เพิ่มรายการของแถม (F1)</span>
            </button>
            <button
              type="button"
              onClick={() => router.push("/car-sales")}
              className="h-7 px-3 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              ← ออก (F3)
            </button>
          </div>
        </div>
      </div>

      {/* Modal 1: Add / Edit Line Modal (Compact 28px h-7 Inputs, Zero Scrollbars, No X Button) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 text-xs">
            <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {modalMode === "add" ? "เพิ่มรายการของแถม/อุปกรณ์" : `แก้ไขรายการของแถมลำดับที่ ${editForm.seq_no}`}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600">สถานะ:</span>
                <div className="flex items-center bg-white p-0.5 rounded border border-slate-300 h-7">
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, status: "A" })}
                    className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${
                      editForm.status === "A" ? "bg-emerald-600 text-white" : "text-slate-600"
                    }`}
                  >
                    ปกติ
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, status: "I" })}
                    className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${
                      editForm.status === "I" ? "bg-rose-600 text-white" : "text-slate-600"
                    }`}
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 space-y-2 text-xs bg-slate-50/50">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 items-center">
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-20">
                    รหัสรุ่นรถ:
                  </label>
                  <input
                    type="text"
                    value={editForm.model_code}
                    disabled
                    className="h-7 flex-1 min-w-0 bg-slate-100 border border-slate-300 rounded px-2 font-mono font-bold text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-20">
                    ลำดับรายการ:
                  </label>
                  <input
                    type="text"
                    value={editForm.seq_no !== null ? String(editForm.seq_no) : "อัตโนมัติ"}
                    disabled
                    className="h-7 flex-1 min-w-0 bg-slate-100 border border-slate-300 rounded px-2 font-mono font-bold text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  รหัสของแถม: <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <input
                    type="text"
                    value={editForm.item_code}
                    onChange={(e) => setEditForm({ ...editForm, item_code: e.target.value })}
                    maxLength={20}
                    autoFocus
                    className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsLookupOpen(true)
                      handleSearchLookup("")
                    }}
                    className="h-7 flex items-center gap-1 px-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>ค้นหา (F4)</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  ชื่อรายการ:
                </label>
                <input
                  type="text"
                  value={editForm.item_name_thai}
                  onChange={(e) => setEditForm({ ...editForm, item_name_thai: e.target.value })}
                  maxLength={40}
                  className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 items-center">
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">จำนวน 1:</label>
                  <input
                    type="number"
                    value={editForm.qty1}
                    onChange={(e) => setEditForm({ ...editForm, qty1: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                    ราคา/หน่วย 1:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editForm.unit_price1}
                    onChange={(e) => setEditForm({ ...editForm, unit_price1: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 items-center">
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">จำนวน 2:</label>
                  <input
                    type="number"
                    value={editForm.qty2}
                    onChange={(e) => setEditForm({ ...editForm, qty2: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                    ราคา/หน่วย 2:
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    value={editForm.unit_price2}
                    onChange={(e) => setEditForm({ ...editForm, unit_price2: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 font-mono text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded px-3 py-2 flex items-center justify-between">
                <span className="font-semibold text-slate-700">รวมมูลค่ารายการนี้:</span>
                <span className="font-mono font-bold text-sm text-emerald-600">
                  ฿{((editForm.qty1 * editForm.unit_price1) + (editForm.qty2 * editForm.unit_price2)).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
              <div>
                {modalMode === "edit" && editForm.seq_no !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetItem = items.find((i) => i.seq_no === editForm.seq_no)
                      if (targetItem) {
                        setIsModalOpen(false)
                        handleDeleteItem(targetItem)
                      }
                    }}
                    className="h-7 px-2.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบรายการ</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก (Esc)
                </button>
                <button
                  type="button"
                  onClick={handleSaveItem}
                  className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>บันทึกข้อมูล (Enter)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Copy From Other Model Modal (F5) */}
      {isCopyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 text-xs">
            <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">คัดลอกชุดของแถมจากรุ่นอื่น</h2>
              </div>
            </div>

            <div className="p-4 space-y-2.5 text-xs bg-slate-50/50">
              <div className="flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  รุ่นปลายทาง:
                </label>
                <input
                  type="text"
                  value={`${selectedModel} — ${currentModelInfo.model_name_thai}`}
                  disabled
                  className="h-7 flex-1 min-w-0 bg-slate-100 border border-slate-300 rounded px-2 font-mono font-bold text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-24">
                  รุ่นต้นทาง: <span className="text-red-500">*</span>
                </label>
                <select
                  value={copySourceModel}
                  onChange={(e) => setCopySourceModel(e.target.value)}
                  className="h-7 flex-1 min-w-0 bg-white border border-slate-300 rounded px-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="">— เลือกรุ่นต้นทาง —</option>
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

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={copyOverwrite}
                    onChange={(e) => setCopyOverwrite(e.target.checked)}
                    className="w-3.5 h-3.5 text-red-600 rounded border-slate-300"
                  />
                  <span className="text-slate-700 font-medium">
                    เขียนทับรายการเดิมทั้งหมดในรุ่น {selectedModel}
                  </span>
                </label>
              </div>
            </div>

            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCopyModalOpen(false)}
                className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก (Esc)
              </button>
              <button
                type="button"
                onClick={handleCopyModel}
                className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>ยืนยันคัดลอก (Enter)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Item Lookup Dialog Modal (F4) */}
      {isLookupOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 text-xs">
            <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-red-600" />
                <h2 className="text-sm font-bold text-slate-900">ค้นหารายการของแถม / อุปกรณ์จากคลังสินค้า</h2>
              </div>
            </div>

            <div className="p-3 border-b border-slate-200 bg-white">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => {
                    setLookupQuery(e.target.value)
                    handleSearchLookup(e.target.value)
                  }}
                  autoFocus
                  maxLength={30}
                  className="h-7 w-full bg-slate-50 border border-slate-300 rounded pl-8 pr-3 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="max-h-[260px] overflow-y-auto p-2">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 font-semibold text-slate-700">
                  <tr>
                    <th className="py-1.5 px-3 w-32">รหัสสินค้า</th>
                    <th className="py-1.5 px-3">ชื่อรายการสินค้า / อุปกรณ์</th>
                    <th className="py-1.5 px-3 w-28 text-right">ราคาต่อหน่วย</th>
                    <th className="py-1.5 px-3 w-16 text-center">เลือก</th>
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
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-1.5 px-3 font-mono font-bold text-red-700">
                          {item.item_code}
                        </td>
                        <td className="py-1.5 px-3 text-slate-900">
                          {item.item_name_thai || item.item_code}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono text-slate-700">
                          ฿{item.unit_price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSelectItem(item)
                            }}
                            className="h-6 px-2 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-semibold cursor-pointer"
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

            <div className="bg-slate-50 px-4 py-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>แสดง {lookupResults.length} รายการ</span>
              <button
                type="button"
                onClick={() => setIsLookupOpen(false)}
                className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ปิด (Esc)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: In-App Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 text-xs">
            <div className="bg-rose-50 px-4 py-2.5 border-b border-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <h2 className="text-sm font-bold text-rose-900">ยืนยันการลบรายการของแถม</h2>
            </div>
            <div className="p-4 space-y-2 text-slate-700">
              <p>
                ต้องการลบรายการ <strong className="font-mono text-rose-700">{deleteTarget.item_code}</strong>{" "}
                {deleteTarget.item_name_thai ? `(${deleteTarget.item_name_thai})` : ""} ลำดับที่{" "}
                <strong>{deleteTarget.seq_no}</strong> ออกจากรุ่นรถ{" "}
                <strong className="font-mono">{deleteTarget.model_code}</strong> ใช่หรือไม่?
              </p>
              <p className="text-[11px] text-slate-500">
                การลบจะมีผลทันทีและไม่สามารถย้อนคืนได้
              </p>
            </div>
            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteItem}
                className="h-7 px-3.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? "กำลังลบ..." : "ยืนยันการลบ"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal 5: Add New Car Model Modal */}
      {isNewModelModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 text-xs">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-red-600 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900">เพิ่มรุ่นรถยนต์ใหม่</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsNewModelModalOpen(false)}
                className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {newModelError && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{newModelError}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-32">
                  รหัสรุ่นรถยนต์ใหม่ *:
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={newModelCode}
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleCreateNewModel()
                    }
                  }}
                  onChange={(e) => {
                    setNewModelCode(e.target.value)
                    if (newModelError) setNewModelError(null)
                  }}
                  placeholder="เช่น 014"
                  className="h-7 flex-1 min-w-0 rounded border border-slate-300 bg-white px-2 text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-32">
                  คัดลอกของแถมจาก:
                </label>
                <select
                  value={newModelCopyFrom}
                  onChange={(e) => setNewModelCopyFrom(e.target.value)}
                  className="h-7 flex-1 min-w-0 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="">— ไม่คัดลอก (เริ่มรายการว่าง) —</option>
                  {models
                    .filter((m) => m.items_count > 0)
                    .map((m) => (
                      <option key={m.model_code} value={m.model_code}>
                        {m.model_code} — {m.model_name_thai} ({m.items_count} รายการ)
                      </option>
                    ))}
                </select>
              </div>
              <p className="text-[11px] text-slate-500">
                ระบบจะบันทึกรุ่นใหม่ลงฐานข้อมูลทันทีเมื่อคัดลอกของแถม หรือเมื่อเพิ่มรายการของแถมอย่างน้อย 1 รายการ
              </p>
            </div>
            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isCreatingModel}
                onClick={() => setIsNewModelModalOpen(false)}
                className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isCreatingModel}
                onClick={handleCreateNewModel}
                className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isCreatingModel ? "กำลังสร้าง..." : "ตกลง"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
