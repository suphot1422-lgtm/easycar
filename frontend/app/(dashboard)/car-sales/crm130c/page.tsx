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
  ArrowLeft,
  CheckCircle,
  AlertCircle,
  HelpCircle,
  X,
  Save,
  Package,
  Layers,
  Sparkles,
} from "lucide-react"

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
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0)

  // Feedback Notification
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

  // Shortcuts Guide Modal (F1)
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false)

  // Show notification helper
  const showToast = (message: string, type: "success" | "error" = "success") => {
    setNotification({ type, message })
    setTimeout(() => setNotification(null), 4000)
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

  // Keyboard navigation & AS/400 Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in text inputs or modals open
      const isInput = ["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)

      if (e.key === "F1") {
        e.preventDefault()
        setIsHelpOpen((prev) => !prev)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (!isModalOpen && !isLookupOpen) {
          setIsCopyModalOpen(true)
        }
      } else if (e.key === "F6") {
        e.preventDefault()
        if (!isModalOpen && !isLookupOpen) {
          handleOpenAdd()
        }
      } else if (e.key === "F9") {
        e.preventDefault()
        loadItems(selectedModel, searchQuery)
        loadModels()
      } else if (e.key === "F12" || e.key === "Escape") {
        if (isLookupOpen) {
          setIsLookupOpen(false)
        } else if (isCopyModalOpen) {
          setIsCopyModalOpen(false)
        } else if (isModalOpen) {
          setIsModalOpen(false)
        } else if (isHelpOpen) {
          setIsHelpOpen(false)
        }
      }

      // Arrow keys navigation in table
      if (!isInput && !isModalOpen && !isLookupOpen && !isCopyModalOpen && items.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.min(prev + 1, items.length - 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.max(prev - 1, 0))
        } else if (e.key === "Enter") {
          e.preventDefault()
          if (items[selectedRowIndex]) {
            handleOpenEdit(items[selectedRowIndex])
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [items, selectedRowIndex, isModalOpen, isLookupOpen, isCopyModalOpen, isHelpOpen, selectedModel, searchQuery, loadItems, loadModels, router])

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
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-100 dark:bg-slate-950 font-sans">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-[9999] flex items-center gap-2 px-4 py-3 rounded-lg shadow-xl text-white text-sm font-medium transition-all transform animate-in fade-in slide-in-from-top-2 ${
            notification.type === "success" ? "bg-emerald-600 border border-emerald-500" : "bg-red-600 border border-red-500"
          }`}
        >
          {notification.type === "success" ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header Bar */}
      <header className="bg-slate-900 border-b border-slate-800 text-white px-5 py-3 flex-shrink-0 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="bg-blue-600/30 text-blue-400 border border-blue-500/40 px-2.5 py-1 rounded font-mono font-bold text-sm">
            CRM130C
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-100">
                บันทึก/แก้ไข การจัดของแถมตามสินค้ารถยนต์ (Accessories & Free Gifts Standards)
              </h1>
              <span className="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded font-mono">
                ISZLIB/CARSRC — BIKFQT, BIKPM1
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              กำหนดชุดของแถม อุปกรณ์ตกแต่ง และงบประมาณมาตรฐานจำแนกตามรุ่นรถยนต์
            </p>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="flex items-center gap-3">
          <div className="bg-slate-800/80 border border-slate-700 px-3 py-1 rounded text-right">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">รุ่นที่กำหนดไว้</div>
            <div className="text-sm font-bold text-amber-400 font-mono">{models.length} รุ่น</div>
          </div>
          <div className="bg-slate-800/80 border border-slate-700 px-3 py-1 rounded text-right">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">จำนวนรายการ</div>
            <div className="text-sm font-bold text-sky-400 font-mono">{items.length} รายการ</div>
          </div>
          <div className="bg-slate-800/80 border border-slate-700 px-3 py-1 rounded text-right min-w-[120px]">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">มูลค่ารวมมาตรฐาน</div>
            <div className="text-sm font-bold text-emerald-400 font-mono">
              ฿{totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </header>

      {/* Model Selector & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-2.5 flex-shrink-0 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1">
          {/* Model Selector */}
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 shadow-sm">
            <Car className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              รุ่นรถยนต์ (Model):
            </span>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="bg-transparent text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {models.map((m) => (
                <option key={m.model_code} value={m.model_code} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                  {m.model_code} — {m.model_name_thai} ({m.items_count} รายการ)
                </option>
              ))}
            </select>
          </div>

          {/* Model Badges */}
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-xs font-mono font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded-md border border-blue-200 dark:border-blue-800">
              รหัส: {currentModelInfo.model_code}
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {currentModelInfo.model_name_thai}
            </span>
          </div>

          {/* Search items inside model */}
          <div className="relative flex-1 max-w-xs ml-auto">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              maxLength={30}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold shadow-sm transition-all active:scale-95"
            title="กด F6 เพื่อเพิ่มรายการ"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายการ [F6]</span>
          </button>
          <button
            onClick={() => setIsCopyModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white rounded-md text-xs font-semibold shadow-sm transition-all active:scale-95"
            title="กด F5 เพื่อคัดลอกจากรุ่นอื่น"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>คัดลอก [F5]</span>
          </button>
          <button
            onClick={() => {
              loadItems(selectedModel, searchQuery)
              loadModels()
            }}
            className="p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            title="กด F9 เพื่อรีเฟรช"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsHelpOpen(true)}
            className="p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            title="ช่วยเหลือ / คีย์ลัด [F1]"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Subfile Table (SCRCT02 / SCRDA02) */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-900">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200">
            <tr>
              <th className="py-2.5 px-3 w-12 text-center">#</th>
              <th className="py-2.5 px-3 w-16 text-center">ลำดับ</th>
              <th className="py-2.5 px-3 w-40">รหัสของแถม/อุปกรณ์</th>
              <th className="py-2.5 px-3">ชื่อรายการของแถม / อุปกรณ์ตกแต่ง</th>
              <th className="py-2.5 px-3 w-24 text-right">จำนวน 1</th>
              <th className="py-2.5 px-3 w-20 text-right">จำนวน 2</th>
              <th className="py-2.5 px-3 w-32 text-right">ราคา/หน่วย (บาท)</th>
              <th className="py-2.5 px-3 w-36 text-right">รวมเป็นเงิน (บาท)</th>
              <th className="py-2.5 px-3 w-24 text-center">สถานะ</th>
              <th className="py-2.5 px-3 w-24 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                  กำลังโหลดรายการของแถมของรุ่น {selectedModel}...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-16 text-center text-slate-500">
                  <Gift className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                  ไม่พบรายการของแถมสำหรับรุ่น {selectedModel}
                  <div className="mt-3">
                    <button
                      onClick={handleOpenAdd}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 shadow"
                    >
                      + เพิ่มรายการแรกเลย
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const isSelected = idx === selectedRowIndex
                return (
                  <tr
                    key={`${item.model_code}-${item.seq_no}`}
                    onClick={() => setSelectedRowIndex(idx)}
                    onDoubleClick={() => handleOpenEdit(item)}
                    className={`cursor-pointer transition-colors duration-75 select-none ${
                      isSelected
                        ? "bg-amber-100/90 dark:bg-amber-950/40 text-slate-900 dark:text-slate-100 font-medium"
                        : idx % 2 === 0
                        ? "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        : "bg-slate-50/50 dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                      {isSelected ? <span className="text-amber-600 dark:text-amber-400 font-bold">▶</span> : idx + 1}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-300">
                      {item.seq_no}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">
                      {item.item_code}
                    </td>
                    <td className="py-2 px-3 text-slate-900 dark:text-slate-100 font-medium">
                      {item.item_name_thai || item.item_code}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800 dark:text-slate-200">
                      {item.qty1.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">
                      {item.qty2 || 0}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {item.unit_price1.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {item.line_amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full ${
                          item.status === "A"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                            : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border border-slate-300"
                        }`}
                      >
                        {item.status === "A" ? "ใช้งาน (A)" : "ยกเลิก (I)"}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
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

      {/* Footer AS/400 Function Key Bar */}
      <footer className="bg-slate-900 border-t border-slate-800 text-slate-300 px-5 py-2 flex-shrink-0 flex items-center justify-between text-xs font-mono select-none">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-amber-400 rounded">F1</kbd>
            <span>ช่วยเหลือ</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-amber-400 rounded">F3</kbd>
            <span>ออก</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-amber-400 rounded">F5</kbd>
            <span>คัดลอกรุ่น</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-amber-400 rounded">F6</kbd>
            <span>เพิ่มรายการ</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-amber-400 rounded">F9</kbd>
            <span>รีเฟรช</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 text-amber-400 rounded">Enter</kbd>
            <span>ดู/แก้ไขแถวที่เลือก</span>
          </span>
        </div>
        <div className="text-slate-400 font-sans text-[11px]">
          ดับเบิลคลิกที่แถว หรือกด Enter เพื่อแก้ไขรายการ
        </div>
      </footer>

      {/* Add / Edit Line Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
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
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    รหัสรุ่นรถยนต์ (Model Code)
                  </label>
                  <input
                    type="text"
                    value={editForm.model_code}
                    disabled
                    className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    ลำดับรายการ (Seq No.)
                  </label>
                  <input
                    type="text"
                    value={editForm.seq_no !== null ? String(editForm.seq_no) : "อัตโนมัติ (ถัดไป)"}
                    disabled
                    className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              {/* Item Code & Lookup */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  รหัสของแถม / อุปกรณ์ตกแต่ง <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editForm.item_code}
                    onChange={(e) => setEditForm({ ...editForm, item_code: e.target.value })}
                    maxLength={20}
                    autoFocus
                    className="flex-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono font-bold text-blue-700 dark:text-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsLookupOpen(true)
                      handleSearchLookup("")
                    }}
                    className="flex items-center gap-1 px-3 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-md font-semibold"
                    title="ค้นหารายการอุปกรณ์ [F4]"
                  >
                    <Search className="w-4 h-4" />
                    <span>ค้นหา [F4]</span>
                  </button>
                </div>
              </div>

              {/* Item Name */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  ชื่อรายการของแถม / อุปกรณ์
                </label>
                <input
                  type="text"
                  value={editForm.item_name_thai}
                  onChange={(e) => setEditForm({ ...editForm, item_name_thai: e.target.value })}
                  maxLength={40}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Quantities & Prices */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    จำนวน 1 (Qty 1)
                  </label>
                  <input
                    type="number"
                    value={editForm.qty1}
                    onChange={(e) => setEditForm({ ...editForm, qty1: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    ราคาต่อหน่วย 1 (บาท)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editForm.unit_price1}
                    onChange={(e) => setEditForm({ ...editForm, unit_price1: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    จำนวน 2 (Qty 2)
                  </label>
                  <input
                    type="number"
                    value={editForm.qty2}
                    onChange={(e) => setEditForm({ ...editForm, qty2: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    ราคาต่อหน่วย 2 (บาท)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    value={editForm.unit_price2}
                    onChange={(e) => setEditForm({ ...editForm, unit_price2: Number(e.target.value) })}
                    onFocus={(e) => e.target.select()}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Total Calculation Preview */}
              <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg p-3 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  รวมมูลค่ารายการนี้:
                </span>
                <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                  ฿{(editForm.qty1 * editForm.unit_price1).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>

              {/* Status Toggle */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  สถานะการใช้งาน
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, status: "A" })}
                    className={`flex-1 py-1.5 rounded-md font-semibold text-xs border transition-colors ${
                      editForm.status === "A"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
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
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    ระงับใช้งาน (Inactive - I)
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-100 dark:bg-slate-800/80 px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-md font-semibold text-xs transition-colors"
              >
                ยกเลิก [F12]
              </button>
              <button
                type="button"
                onClick={handleSaveItem}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-semibold text-xs shadow transition-all active:scale-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>บันทึก [Enter]</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copy From Other Model Modal (F5) */}
      {isCopyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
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
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  รุ่นปลายทางที่จะรับข้อมูล (Target Model)
                </label>
                <input
                  type="text"
                  value={`${selectedModel} — ${currentModelInfo.model_name_thai}`}
                  disabled
                  className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 font-mono font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  เลือกรุ่นต้นทางที่ต้องการคัดลอก (Source Model) <span className="text-red-500">*</span>
                </label>
                <select
                  value={copySourceModel}
                  onChange={(e) => setCopySourceModel(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    เขียนทับรายการเดิมทั้งหมดในรุ่น {selectedModel} (Overwrite)
                  </span>
                </label>
              </div>
            </div>

            <div className="bg-slate-100 dark:bg-slate-800/80 px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCopyModalOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-md font-semibold text-xs transition-colors"
              >
                ยกเลิก [F12]
              </button>
              <button
                type="button"
                onClick={handleCopyModel}
                className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-semibold text-xs shadow transition-all active:scale-95"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>ยืนยันคัดลอก [Enter]</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item Lookup Dialog Modal (F4) */}
      {isLookupOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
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

            <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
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
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-auto p-2">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="py-2 px-3 w-36">รหัสสินค้า</th>
                    <th className="py-2 px-3">ชื่อรายการสินค้า / อุปกรณ์</th>
                    <th className="py-2 px-3 w-28 text-right">ราคาต่อหน่วย</th>
                    <th className="py-2 px-3 w-20 text-center">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                        className="hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-3 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {item.item_code}
                        </td>
                        <td className="py-2 px-3 text-slate-900 dark:text-slate-100">
                          {item.item_name_thai || item.item_code}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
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

            <div className="bg-slate-100 dark:bg-slate-800/80 px-5 py-2.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-500">
              <span>แสดง {lookupResults.length} รายการ</span>
              <button
                type="button"
                onClick={() => setIsLookupOpen(false)}
                className="px-3 py-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded font-semibold text-xs"
              >
                ปิด [F12]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal (F1) */}
      {isHelpOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-400" />
                <h2 className="text-sm font-bold">คีย์ลัดระบบ CRM130C</h2>
              </div>
              <button
                onClick={() => setIsHelpOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">เปิดหน้าต่างช่วยเหลือ</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F1</kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">กลับสู่หน้ารวมงานขายรถยนต์</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F3</kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">ค้นหารายการอุปกรณ์ (ในฟอร์ม)</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F4</kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">คัดลอกชุดของแถมจากรุ่นอื่น</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F5</kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">เพิ่มรายการของแถมใหม่</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F6</kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">รีเฟรชข้อมูล</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F9</kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-700 dark:text-slate-300">ปิดหน้าต่าง / ยกเลิก</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">F12 / Esc</kbd>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-700 dark:text-slate-300">เลื่อนแถวในตาราง</span>
                <kbd className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-amber-600 rounded">↑ / ↓</kbd>
              </div>
            </div>
            <div className="bg-slate-100 dark:bg-slate-800/80 px-5 py-2.5 border-t border-slate-200 dark:border-slate-700 text-right">
              <button
                type="button"
                onClick={() => setIsHelpOpen(false)}
                className="px-3 py-1 bg-blue-600 text-white rounded font-semibold text-xs"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
