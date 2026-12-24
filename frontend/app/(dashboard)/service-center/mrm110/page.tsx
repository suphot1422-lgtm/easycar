"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Pencil, Plus, RefreshCw, Search } from "lucide-react"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { getStatusBadgeClass, getStatusLabel } from "../_shared/service-utils"
import { Mrm110EditModal } from "./Mrm110Modals"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

interface MappingRow {
  status: string
  mapping_type: "P" | "S"
  mapping_type_label: string
  mirai_code: string
  obss_code: string
  obss_name: string
}

export default function MRM110MappingPage() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()

  const [tab, setTab] = useState<"vendors" | "customers">("vendors")
  const [mappingType, setMappingType] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<MappingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string>("")

  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<MappingRow | null>(null)
  const preservePageRef = useRef(false)

  const fetchData = useCallback(async (keepPage = false) => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (mappingType !== "ALL") qs.set("mapping_type", mappingType)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())
      const ep = tab === "vendors" ? "/api/v1/service-center/mrm110/vendors" : "/api/v1/service-center/mrm110/customers"
      const res = await fetch(`${API_BASE}${ep}?${qs.toString()}`)
      const data = await res.json()
      const nextItems: MappingRow[] = Array.isArray(data.items) ? data.items : []
      setItems(nextItems)
      if (!keepPage && !preservePageRef.current) {
        setPage(1)
      } else {
        const maxPg = Math.max(1, Math.ceil(nextItems.length / PAGE_SIZE))
        setPage((p) => Math.min(p, maxPg))
      }
      preservePageRef.current = false
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [tab, mappingType, statusFilter, search])

  useEffect(() => {
    const t = setTimeout(() => fetchData(false), 150)
    return () => clearTimeout(t)
  }, [fetchData])

  const handleExit = useCallback(() => {
    clearGuard()
    router.push("/service-center")
  }, [clearGuard, router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        setEditTarget(null)
        setModalOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        handleExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [modalOpen, handleExit, fetchData])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(() => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [items, page])

  const openEdit = (row: MappingRow) => {
    setSelectedKey(`${row.mapping_type}-${row.mirai_code}`)
    setEditTarget(row)
    setModalOpen(true)
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">โอนย้ายรหัส เจ้าหนี้/ลูกหนี้</h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ทั้งหมด <strong className="text-slate-700 dark:text-slate-200">{items.length.toLocaleString()}</strong> รายการ
          </span>
        </div>
        <div className="flex items-center bg-white dark:bg-slate-950 p-0.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
          <button
            type="button"
            onClick={() => { setTab("vendors"); setSelectedKey(""); setPage(1) }}
            className={`h-6 px-3 rounded-xs font-semibold cursor-pointer ${
              tab === "vendors" ? "bg-orange-600 text-white" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            โอนย้ายรหัสเจ้าหนี้
          </button>
          <button
            type="button"
            onClick={() => { setTab("customers"); setSelectedKey(""); setPage(1) }}
            className={`h-6 px-3 rounded-xs font-semibold cursor-pointer ${
              tab === "customers" ? "bg-orange-600 text-white" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            โอนย้ายรหัสลูกหนี้
          </button>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทงาน</label>
            <select
              value={mappingType}
              onChange={(e) => { setMappingType(e.target.value); setPage(1) }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="P">อะไหล่</option>
              <option value="S">บริการ</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สถานะ</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => fetchData(true)}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>ดึงข้อมูล (F5)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 px-3 text-center w-12">#</th>
                <th className="py-2 px-3 text-center w-20">สถานะ</th>
                <th className="py-2 px-3 text-center w-24">ประเภทงาน</th>
                <th className="py-2 px-3 text-left w-40">
                  {tab === "vendors" ? "รหัสเจ้าหนี้ต้นทาง" : "รหัสลูกหนี้ต้นทาง"}
                </th>
                <th className="py-2 px-3 text-left w-36">
                  {tab === "vendors" ? "รหัสเจ้าหนี้ระบบบัญชี" : "รหัสลูกหนี้ระบบบัญชี"}
                </th>
                <th className="py-2 px-3 text-left">
                  {tab === "vendors" ? "ชื่อเจ้าหนี้ในระบบบัญชี" : "ชื่อลูกหนี้ในระบบบัญชี"}
                </th>
                <th className="py-2 px-3 text-center w-20">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    ไม่พบข้อมูลการโอนย้ายรหัส
                  </td>
                </tr>
              ) : (
                pagedItems.map((row, idx) => {
                  const rowKey = `${row.mapping_type}-${row.mirai_code}`
                  const isSelected = selectedKey === rowKey
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => setSelectedKey(rowKey)}
                      onDoubleClick={() => openEdit(row)}
                      title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล"
                      className={`cursor-pointer ${
                        isSelected
                          ? "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-inset ring-blue-300 dark:ring-blue-700"
                          : "hover:bg-blue-50/40 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <td className="py-1.5 px-3 text-center font-mono text-slate-400">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${getStatusBadgeClass(row.status)}`}>
                          {getStatusLabel(row.status)}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-center font-medium text-slate-800 dark:text-slate-200">{row.mapping_type_label}</td>
                      <td className="py-1.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">{row.mirai_code}</td>
                      <td className="py-1.5 px-3 font-mono font-semibold text-blue-700 dark:text-blue-400">{row.obss_code}</td>
                      <td className="py-1.5 px-3 text-slate-900 dark:text-slate-100">{row.obss_name || "-"}</td>
                      <td className="py-1.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); openEdit(row) }}
                          className="h-6 px-2 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>แก้ไข</span>
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs">
        <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
          <span>
            หน้า <strong className="text-slate-900 dark:text-slate-100">{page}</strong> / {totalPages} (รวม {items.length.toLocaleString()} รายการ • ดับเบิลคลิกแถวเพื่อแก้ไข)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="px-4 py-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => { setEditTarget(null); setModalOpen(true) }}
            className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายการ (F1)</span>
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="h-7 px-3.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ออก (F3)</span>
          </button>
        </div>
      </div>

      <Mrm110EditModal
        open={modalOpen}
        tab={tab}
        isEdit={Boolean(editTarget)}
        initialType={editTarget?.mapping_type || (mappingType === "S" ? "S" : "P")}
        initialMiraiCode={editTarget?.mirai_code || ""}
        initialObssCode={editTarget?.obss_code || ""}
        initialObssName={editTarget?.obss_name || ""}
        initialStatus={editTarget?.status || "A"}
        onClose={() => setModalOpen(false)}
        onSaved={(savedKey) => {
          setModalOpen(false)
          setSelectedKey(savedKey)
          preservePageRef.current = true
          fetchData(true)
        }}
      />
    </div>
  )
}
