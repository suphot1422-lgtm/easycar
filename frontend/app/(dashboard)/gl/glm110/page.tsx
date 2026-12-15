"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Layers,
  LogOut,
  Plus,
  Search,
} from "lucide-react"
import { as400SortCompare } from "@/lib/utils"
import { extractApiError, GL_API_BASE } from "../_shared/glUtils"
import { Glm110Table, getGlm110RowKey } from "./Glm110Table"
import { Glm110FormModal } from "./Glm110FormModal"
import {
  Glm110CategoryItem,
  Glm110CodeItem,
  Glm110ModalTab,
} from "./types"

const PAGE_SIZE = 10
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glm110Page() {
  const router = useRouter()

  const [categories, setCategories] = useState<Glm110CategoryItem[]>([])
  const [items, setItems] = useState<Glm110CodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)

  const [codeIdFilter, setCodeIdFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [pendingJumpKey, setPendingJumpKey] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalTab, setModalTab] = useState<Glm110ModalTab>("detail")
  const [editItem, setEditItem] = useState<Glm110CodeItem | null>(null)

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch(`${GL_API_BASE}/codes/categories`)
      if (!res.ok) return
      const json = await res.json()
      const list: Glm110CategoryItem[] = Array.isArray(json?.items) ? json.items : []
      list.sort((a, b) => as400SortCompare(a.code_id, b.code_id))
      setCategories(list)
    } catch {
      // keep existing categories on transient error
    }
  }, [])

  const fetchCodes = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({ limit: "3000", offset: "0" })
      if (codeIdFilter) qs.set("code_id", codeIdFilter)
      const res = await fetch(`${GL_API_BASE}/codes?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโหลดข้อมูลรหัสหลักได้"))
      }
      setItems(Array.isArray(json?.items) ? json.items : [])
    } catch (err) {
      setPageError(extractApiError(err, "ไม่สามารถโหลดข้อมูลรหัสหลักได้"))
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [codeIdFilter])

  useEffect(() => {
    fetchCategories()
  }, [fetchCategories])

  useEffect(() => {
    fetchCodes()
  }, [fetchCodes])

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of categories) {
      map[c.code_id.trim()] = c.thai_name || c.eng_name || ""
    }
    return map
  }, [categories])

  const filteredData = useMemo(() => {
    let list = [...items]
    if (statusFilter !== "ALL") {
      list = list.filter((r) => {
        const st = (r.status || "A").trim().toUpperCase() || "A"
        return st === statusFilter
      })
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter(
        (r) =>
          (r.code_id || "").toLowerCase().includes(q) ||
          (r.code_no || "").toLowerCase().includes(q) ||
          (r.thai_name || "").toLowerCase().includes(q) ||
          (r.eng_name || "").toLowerCase().includes(q) ||
          (r.short_name || "").toLowerCase().includes(q)
      )
    }
    list.sort((a, b) => {
      const cmpCat = as400SortCompare(a.code_id, b.code_id)
      if (cmpCat !== 0) return cmpCat
      return as400SortCompare(a.code_no, b.code_no)
    })
    return list
  }, [items, statusFilter, search])

  // Jump to newly added record's sorted page without resetting page on normal edits
  useEffect(() => {
    if (!pendingJumpKey || filteredData.length === 0) return
    const idx = filteredData.findIndex((r) => getGlm110RowKey(r) === pendingJumpKey)
    if (idx >= 0) {
      setPage(Math.floor(idx / PAGE_SIZE) + 1)
      setSelectedKey(pendingJumpKey)
      setPendingJumpKey(null)
    }
  }, [pendingJumpKey, filteredData])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)

  const paginatedData = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, safePage])

  const selectedRow = useMemo(() => {
    if (!selectedKey) return null
    return filteredData.find((r) => getGlm110RowKey(r) === selectedKey) || null
  }, [filteredData, selectedKey])

  const handleOpenAdd = useCallback(() => {
    setEditItem(null)
    setModalTab("detail")
    setModalOpen(true)
  }, [])

  const handleOpenCategories = useCallback(() => {
    setEditItem(null)
    setModalTab("category")
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((row: Glm110CodeItem) => {
    setSelectedKey(getGlm110RowKey(row))
    setEditItem(row)
    setModalTab("detail")
    setModalOpen(true)
  }, [])

  useEffect(() => {
    if (modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F2") {
        e.preventDefault()
        handleOpenCategories()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) {
          handleOpenEdit(selectedRow)
        } else {
          fetchCodes()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [
    modalOpen,
    selectedRow,
    router,
    handleOpenAdd,
    handleOpenCategories,
    handleOpenEdit,
    fetchCodes,
  ])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-background text-slate-800 dark:text-foreground">
      {/* Top Header (Icon + Thai Title + Short Subtitle — ZERO buttons) */}
      <div className="shrink-0 bg-white dark:bg-card border-b border-slate-200 dark:border-border px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกข้อมูลรหัสหลักของระบบ
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จัดการหมวดรหัสหลักและรหัสย่อยสำหรับใช้งานในระบบบัญชีแยกประเภท
            </p>
          </div>
        </div>

        {/* Compact Inline Filter Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-border/50 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>หมวดรหัสหลัก</label>
            <select
              value={codeIdFilter}
              onChange={(e) => {
                setCodeIdFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="">ทั้งหมด ({categories.length} หมวด)</option>
              {categories.map((c) => (
                <option key={c.code_id} value={c.code_id}>
                  {c.code_id} — {c.thai_name || c.eng_name || c.code_id}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className={LBL}>สถานะ</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>ค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหา..."
                className="h-7 w-full pl-8 text-xs bg-white dark:bg-background border-slate-300 dark:border-border"
              />
            </div>
          </div>
        </div>

        {pageError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
        {pageMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pageMsg}</span>
          </div>
        )}
      </div>

      {/* Data Table */}
      <Glm110Table
        items={paginatedData}
        loading={loading}
        page={safePage}
        pageSize={PAGE_SIZE}
        selectedKey={selectedKey}
        categoryMap={categoryMap}
        onSelect={(row) => setSelectedKey(getGlm110RowKey(row))}
        onDoubleClick={handleOpenEdit}
      />

      {/* Pinned Sticky Bottom Footer */}
      <div className="shrink-0 bg-white dark:bg-card border-t border-slate-200 dark:border-border px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>
              ทั้งหมด{" "}
              <strong className="text-slate-900 dark:text-slate-100 font-mono">
                {filteredData.length.toLocaleString()}
              </strong>{" "}
              รายการ (หน้าละ {PAGE_SIZE} แถว)
            </span>
            <span className="text-[11px] text-slate-400">
              (ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-border/50">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleOpenAdd}
              className="h-7 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มรหัสย่อย (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenCategories}
              className="h-7 text-xs px-3 gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400"
            >
              <Layers className="w-3.5 h-3.5" />
              จัดการหมวดรหัสหลัก (F2)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selectedRow}
              onClick={() => selectedRow && handleOpenEdit(selectedRow)}
              className="h-7 text-xs px-3 gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              แก้ไข (F5)
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => router.push("/gl")}
            className="h-7 text-xs px-3 gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <Glm110FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        initialTab={modalTab}
        editItem={editItem}
        defaultCodeId={codeIdFilter}
        categories={categories}
        onSavedDetail={(savedKey, isEdit, msg) => {
          setPageMsg(msg)
          setSelectedKey(savedKey)
          if (!isEdit) {
            setPendingJumpKey(savedKey)
          }
          fetchCodes()
          fetchCategories()
        }}
        onSavedCategory={(_cid, msg) => {
          setPageMsg(msg)
          fetchCategories()
        }}
      />
    </div>
  )
}
