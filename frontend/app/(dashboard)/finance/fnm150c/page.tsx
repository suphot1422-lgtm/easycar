"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  PieChart,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  LogOut,
  Building2,
  Percent,
  CheckCircle2,
  AlertTriangle,
  Search,
  Check,
  X,
} from "lucide-react"

interface AllocationItem {
  dept_code: string
  dept_name: string
  percent: number
  status: string
}

const COMPANIES = [
  { code: "99", name: "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)" },
  { code: "77", name: "77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก." },
  { code: "88", name: "88 — บัญชีผู้บริหาร / กลาง" },
]

export default function FNM150CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [allocations, setAllocations] = useState<AllocationItem[]>([])
  const [totalPercent, setTotalPercent] = useState<number>(100.0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")

  // Modal State
  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<AllocationItem | null>(null)
  const [formData, setFormData] = useState({
    dept_code: "",
    dept_name: "",
    percent: 0,
    status: "A",
  })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/v1/finance/setup/allocations?company_code=${companyCode}`)
      if (res.ok) {
        const data = await res.json()
        setAllocations(data.allocations || [])
        setTotalPercent(data.total_percent ?? 100.0)
      }
    } catch {
      // error handled
    } finally {
      setLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Global F-Keys Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "Escape" && modalOpen) {
        e.preventDefault()
        setModalOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, fetchData])

  const handleOpenAdd = () => {
    setEditingItem(null)
    setFormData({
      dept_code: "",
      dept_name: "",
      percent: 0,
      status: "A",
    })
    setModalOpen(true)
  }

  const handleOpenEdit = (item: AllocationItem) => {
    setEditingItem(item)
    setFormData({
      dept_code: item.dept_code,
      dept_name: item.dept_name,
      percent: item.percent,
      status: item.status,
    })
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.dept_code || !formData.dept_name) {
      alert("กรุณากรอกรหัสและชื่อแผนก/หน่วยงาน")
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/v1/finance/setup/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (res.ok) {
        setMsg({ text: `บันทึกข้อมูลแผนก ${formData.dept_code} สำเร็จ`, type: "success" })
        setTimeout(() => setMsg(null), 3000)
        setModalOpen(false)
        fetchData()
      } else {
        setMsg({ text: "เกิดข้อผิดพลาดในการบันทึก", type: "error" })
      }
    } catch {
      setMsg({ text: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (dept_code: string) => {
    if (!confirm(`ยืนยันการลบแผนก ${dept_code}?`)) return
    try {
      const res = await fetch(`/api/v1/finance/setup/allocations/${dept_code}`, {
        method: "DELETE",
      })
      if (res.ok) {
        setMsg({ text: `ลบแผนก ${dept_code} สำเร็จ`, type: "success" })
        setTimeout(() => setMsg(null), 3000)
        fetchData()
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการลบ")
    }
  }

  const filteredAllocations = allocations.filter(
    (item) =>
      item.dept_code.toLowerCase().includes(search.toLowerCase()) ||
      item.dept_name.toLowerCase().includes(search.toLowerCase())
  )

  const isBalanced = Math.abs(totalPercent - 100.0) < 0.01

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-16">
      {/* 1. Header Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl">
              <PieChart className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  FNM150C
                </span>
                <span className="text-xs text-slate-500 font-mono">ISZLIB/GLSRC (FNM150 / FNM150S)</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                บันทึก %การปันส่วนของรายได้และค่าใช้จ่าย (Maintain Revenue & Expense Allocation %)
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <Building2 className="w-4 h-4 text-slate-500" />
              <select
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                className="bg-transparent text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                {COMPANIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              เพิ่มแผนก (F1)
            </button>
          </div>
        </div>
      </div>

      {/* 2. Notification */}
      {msg && (
        <div className="max-w-7xl mx-auto px-6 mt-4 w-full">
          <div
            className={`p-3 rounded-lg text-sm font-medium flex items-center gap-2 ${
              msg.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300"
            }`}
          >
            {msg.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {msg.text}
          </div>
        </div>
      )}

      {/* 3. Summary & Filter Cards */}
      <div className="max-w-7xl mx-auto px-6 mt-6 w-full space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">จำนวนแผนก/หน่วยงาน</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                {allocations.length} <span className="text-xs font-normal text-slate-500">หน่วยงาน</span>
              </p>
            </div>
            <div className="p-3 bg-blue-50 dark:bg-blue-950 text-blue-600 rounded-lg">
              <Building2 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">สัดส่วนปันส่วนรวม (Active)</p>
              <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                {totalPercent.toFixed(2)}%
              </p>
            </div>
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 rounded-lg">
              <Percent className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">สถานะความสมบูรณ์</p>
              <div className="mt-1">
                {isBalanced ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-semibold text-xs rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> ครบถ้วน 100.00%
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-semibold text-xs rounded-full">
                    <AlertTriangle className="w-3.5 h-3.5" /> ต่างอยู่ {(100.0 - totalPercent).toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
            <div
              className={`p-3 rounded-lg ${
                isBalanced ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950" : "bg-amber-50 text-amber-600 dark:bg-amber-950"
              }`}
            >
              {isBalanced ? <Check className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </div>
          </div>
        </div>

        {/* 4. Table Controls */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหารหัส หรือชื่อหน่วยงาน..."
                className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="text-xs text-slate-500">
              แสดง {filteredAllocations.length} จากทั้งหมด {allocations.length} รายการ (PAGE_SIZE = 10)
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 text-xs">
                <tr>
                  <th className="px-6 py-3 text-center w-28">รหัสแผนก/สาขา</th>
                  <th className="px-6 py-3">ชื่อแผนก/หน่วยงาน</th>
                  <th className="px-6 py-3 text-right w-36">% สัดส่วนปันส่วน</th>
                  <th className="px-6 py-3 text-center w-28">สถานะ</th>
                  <th className="px-6 py-3 text-center w-36">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                      กำลังโหลดข้อมูล...
                    </td>
                  </tr>
                ) : filteredAllocations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      ไม่พบข้อมูลแผนกปันส่วน
                    </td>
                  </tr>
                ) : (
                  filteredAllocations.map((item) => (
                    <tr
                      key={item.dept_code}
                      onDoubleClick={() => handleOpenEdit(item)}
                      title="ดับเบิลคลิกเพื่อแก้ไขรายการ (Edit)"
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition"
                    >
                      <td className="px-6 py-3.5 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                        {item.dept_code}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-white">
                        {item.dept_name}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono font-bold text-slate-800 dark:text-slate-200 text-base">
                        {item.percent.toFixed(2)}%
                      </td>
                      <td className="px-6 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                            item.status === "A"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {item.status === "A" ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition"
                            title="แก้ไข (F5)"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item.dept_code)}
                            className="p-1.5 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-600 rounded-md transition"
                            title="ลบ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-800/50 font-bold border-t border-slate-200 dark:border-slate-800 text-sm">
                <tr>
                  <td colSpan={2} className="px-6 py-3 text-right text-slate-700 dark:text-slate-300">
                    รวมสัดส่วน % ปันส่วนทั้งหมด:
                  </td>
                  <td
                    className={`px-6 py-3 text-right font-mono text-base ${
                      isBalanced ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {totalPercent.toFixed(2)}%
                  </td>
                  <td colSpan={2} className="px-6 py-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* 5. Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <PieChart className="w-5 h-5 text-blue-600" />
                {editingItem ? "แก้ไขสัดส่วนปันส่วน" : "เพิ่มแผนกปันส่วนใหม่"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  รหัสแผนก/สาขา
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={formData.dept_code}
                  disabled={!!editingItem}
                  onChange={(e) => setFormData({ ...formData, dept_code: e.target.value })}
                  className={`w-full px-3 py-2 border rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    editingItem
                      ? "bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  }`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  ชื่อแผนก/หน่วยงาน
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={formData.dept_name}
                  onChange={(e) => setFormData({ ...formData, dept_name: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  สัดส่วน % ปันส่วน
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={formData.percent}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setFormData({ ...formData, percent: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  สถานะ
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="A">Active (นำไปคำนวณ)</option>
                  <option value="I">Inactive (ระงับชั่วคราว)</option>
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                >
                  ยกเลิก (Esc)
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Strict Rule 10: Sticky Bottom Footer */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800 px-6 py-2.5 shadow-2xl flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="font-mono text-emerald-400 font-bold">FNM150C</span>
          <span className="hidden sm:inline text-slate-500">|</span>
          <span className="hidden sm:inline">กด [F1] เพิ่มแผนก | [F5] รีเฟรช</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-semibold transition"
          >
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช (F5)
          </button>
          <button
            onClick={() => router.push("/finance")}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold transition shadow-sm"
          >
            <LogOut className="w-3.5 h-3.5" /> ออก (F3)
          </button>
        </div>
      </footer>
    </div>
  )
}
