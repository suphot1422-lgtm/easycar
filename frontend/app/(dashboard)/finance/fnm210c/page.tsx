"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  FileText,
  Edit2,
  RefreshCw,
  LogOut,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Search,
  Check,
  X,
  Calculator,
  Sliders,
} from "lucide-react"

interface ReportItem {
  report_code: string
  report_name: string
  layout_code: string
  status: string
  need_calc?: string
}

const COMPANIES = [
  { code: "99", name: "99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)" },
  { code: "77", name: "77 — บ.ระยองอีซูซุ บอดี้แอนด์เพ้นท์ จก." },
  { code: "88", name: "88 — บัญชีผู้บริหาร / กลาง" },
]

export default function FNM210CPage() {
  const router = useRouter()
  const [companyCode, setCompanyCode] = useState("99")
  const [reports, setReports] = useState<ReportItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")

  // Edit Modal State (SCRN03 in AS/400)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ReportItem | null>(null)
  const [formData, setFormData] = useState({
    report_code: "",
    report_name: "",
    layout_code: "01",
    status: "A",
    need_calc: "Y",
  })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ text: string; type: "success" | "error" } | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/v1/finance/setup/reports")
      if (res.ok) {
        const data = await res.json()
        setReports(data.reports || [])
      }
    } catch {
      // error handled
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Global F-Keys Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/finance")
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

  const handleOpenEdit = (item: ReportItem) => {
    setEditingItem(item)
    setFormData({
      report_code: item.report_code,
      report_name: item.report_name,
      layout_code: item.layout_code,
      status: item.status,
      need_calc: item.need_calc || "Y",
    })
    setModalOpen(true)
  }

  const handleToggleNeedCalc = async (item: ReportItem) => {
    const nextVal = item.need_calc === "Y" ? "N" : "Y"
    try {
      const res = await fetch("/api/v1/finance/setup/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_code: item.report_code,
          need_calc: nextVal,
        }),
      })
      if (res.ok) {
        setMsg({
          text: `สลับสถานะคำนวณงบ ${item.report_code} เป็น ${nextVal === "Y" ? "คำนวณ (Yes)" : "ข้าม (No)"} แล้ว`,
          type: "success",
        })
        setTimeout(() => setMsg(null), 3000)
        fetchData()
      }
    } catch {
      // error handled
    }
  }

  const handleToggleStatus = async (item: ReportItem) => {
    const nextVal = item.status === "A" ? "I" : "A"
    try {
      const res = await fetch("/api/v1/finance/setup/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_code: item.report_code,
          status: nextVal,
        }),
      })
      if (res.ok) {
        setMsg({
          text: `สลับสถานะรูปแบบ ${item.report_code} เป็น ${nextVal === "A" ? "Active" : "Inactive"} แล้ว`,
          type: "success",
        })
        setTimeout(() => setMsg(null), 3000)
        fetchData()
      }
    } catch {
      // error handled
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/v1/finance/setup/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (res.ok) {
        setMsg({ text: `ปรับปรุงการตั้งค่ารูปแบบ ${formData.report_code} สำเร็จ`, type: "success" })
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

  const filteredReports = reports.filter(
    (item) =>
      item.report_code.toLowerCase().includes(search.toLowerCase()) ||
      item.report_name.toLowerCase().includes(search.toLowerCase())
  )

  const activeReportsCount = reports.filter((r) => r.status === "A").length
  const needCalcCount = reports.filter((r) => r.need_calc === "Y" && r.status === "A").length

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-16">
      {/* 1. Header Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl">
              <Calculator className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  FNM210C
                </span>
                <span className="text-xs text-slate-500 font-mono">ISZLIB/GLSRC (FNM210 / FNM210S / SCRN01-03)</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                กำหนดรูปแบบรายงานที่ต้องการคำนวณ (Select Financial Reports For Calculation)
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

      {/* 3. Summary Cards */}
      <div className="max-w-7xl mx-auto px-6 mt-6 w-full space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">รูปแบบรายงานทั้งหมด</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
                {reports.length} <span className="text-xs font-normal text-slate-500">รูปแบบ</span>
              </p>
            </div>
            <div className="p-3 bg-blue-50 dark:bg-blue-950 text-blue-600 rounded-lg">
              <FileText className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">สถานะ Active</p>
              <p className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                {activeReportsCount} <span className="text-xs font-normal text-slate-500">รูปแบบ</span>
              </p>
            </div>
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 rounded-lg">
              <Check className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">กำหนดให้คำนวณงบ (FNP230C)</p>
              <p className="text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1">
                {needCalcCount} <span className="text-xs font-normal text-slate-500">รูปแบบ</span>
              </p>
            </div>
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 rounded-lg">
              <Sliders className="w-5 h-5" />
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
                placeholder="ค้นหารหัส หรือชื่อรูปแบบ..."
                className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="text-xs text-slate-500">
              แสดง {filteredReports.length} จากทั้งหมด {reports.length} รายการ (PAGE_SIZE = 10)
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 text-xs">
                <tr>
                  <th className="px-6 py-3 text-center w-28">รหัสรูปแบบ</th>
                  <th className="px-6 py-3">ชื่อรูปแบบรายงานทางการเงิน</th>
                  <th className="px-6 py-3 text-center w-36">Layout เริ่มต้น</th>
                  <th className="px-6 py-3 text-center w-36">สถานะ (Activity)</th>
                  <th className="px-6 py-3 text-center w-36">คำนวณงบ (Need)</th>
                  <th className="px-6 py-3 text-center w-28">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                      กำลังโหลดข้อมูล...
                    </td>
                  </tr>
                ) : filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      ไม่พบรูปแบบรายงาน
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((item) => (
                    <tr
                      key={item.report_code}
                      onDoubleClick={() => handleOpenEdit(item)}
                      title="ดับเบิลคลิกเพื่อแก้ไขรายการ (Edit)"
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition"
                    >
                      <td className="px-6 py-3.5 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                        {item.report_code}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-white">
                        {item.report_name}
                      </td>
                      <td className="px-6 py-3.5 text-center font-mono text-xs">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          Layout {item.layout_code}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-center">
                        <button
                          onClick={() => handleToggleStatus(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition ${
                            item.status === "A"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-200"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200"
                          }`}
                          title="คลิกเพื่อสลับสถานะ Active / Inactive"
                        >
                          {item.status === "A" ? "Active (A)" : "Inactive (I)"}
                        </button>
                      </td>
                      <td className="px-6 py-3.5 text-center">
                        <button
                          onClick={() => handleToggleNeedCalc(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition ${
                            item.need_calc === "Y"
                              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 hover:bg-indigo-200"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 hover:bg-rose-200"
                          }`}
                          title="คลิกเพื่อสลับการคำนวณงบ Yes / No"
                        >
                          {item.need_calc === "Y" ? "คำนวณ (Y)" : "ข้าม (N)"}
                        </button>
                      </td>
                      <td className="px-6 py-3.5 text-center">
                        <button
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition"
                          title="แก้ไขรายละเอียด"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 5. Edit Modal (AS/400 SCRN03) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-blue-600" />
                กำหนดค่ารูปแบบงบ {formData.report_code}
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
                  รหัสรูปแบบรายงาน (Report Code)
                </label>
                <input
                  type="text"
                  value={formData.report_code}
                  disabled
                  className="w-full px-3 py-2 border rounded-lg text-sm font-mono focus:outline-none bg-slate-100 dark:bg-slate-800 text-red-700 dark:text-red-400 font-bold border-slate-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  ชื่อรูปแบบรายงานทางการเงิน
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={formData.report_name}
                  onChange={(e) => setFormData({ ...formData, report_name: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  สถานะการใช้งาน (Record Activity - STS#)
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="A">A — Active (ใช้งาน)</option>
                  <option value="I">I — Inactive (ระงับชั่วคราว)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  ต้องการให้คำนวณงบ (Report Code As Need - NEED#)
                </label>
                <select
                  value={formData.need_calc}
                  onChange={(e) => setFormData({ ...formData, need_calc: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Y">Y — Yes (นำเข้าคำนวณใน FNP230C)</option>
                  <option value="N">N — No (ไม่ต้องคำนวณ)</option>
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
                  {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Strict Rule 10: Sticky Bottom Footer */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800 px-6 py-2.5 shadow-2xl flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="font-mono text-emerald-400 font-bold">FNM210C</span>
          <span className="hidden sm:inline text-slate-500">|</span>
          <span className="hidden sm:inline">คลิกที่ปุ่มสถานะ หรือ [F5] เพื่อรีเฟรชข้อมูล</span>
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
