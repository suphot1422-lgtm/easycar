"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LogOut,
  Plus,
  Search,
} from "lucide-react"
import { as400SortCompare } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  GL_API_BASE,
} from "../_shared/glUtils"
import { Glm120Table, getGlm120RowKey } from "./Glm120Table"
import { Glm120FormModal } from "./Glm120FormModal"
import { Glm120OrgItem } from "./types"

const PAGE_SIZE = 10
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glm120Page() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [levelFilter, setLevelFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<Glm120OrgItem[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [pendingJumpKey, setPendingJumpKey] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<Glm120OrgItem | null>(null)

  const loadCompanies = useCallback(async () => {
    const list = await fetchGlCompanies()
    setCompanies(list)
    if (list.length > 0) {
      setCompanyCode((prev) => {
        if (prev === "ALL") return prev
        if (list.some((c) => c.code === prev)) return prev
        const default99 = list.find((c) => c.code === "99")
        return default99 ? "99" : list[0].code
      })
    }
  }, [])

  const fetchOrgChart = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({ limit: "2000", offset: "0" })
      if (companyCode && companyCode !== "ALL") {
        qs.set("company_code", companyCode)
      }
      const res = await fetch(`${GL_API_BASE}/org-chart?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโหลดข้อมูลแผนผังองค์กรได้"))
      }
      const raw: Record<string, unknown>[] = Array.isArray(json?.items) ? json.items : []
      const normalized: Glm120OrgItem[] = raw.map((r) => {
        const div = String(r.div_code ?? r.division_code ?? "").trim()
        const dep = String(r.dep_code ?? r.department_code ?? "").trim()
        const sec = String(r.sec_code ?? r.section_code ?? "").trim()
        const cmp = String(r.company_code ?? "").trim()
        const lvl =
          typeof r.level === "number"
            ? r.level
            : !div
              ? 1
              : !dep
                ? 2
                : !sec
                  ? 3
                  : 4
        return {
          status: String(r.status ?? "A").trim() || "A",
          status_text: typeof r.status_text === "string" ? r.status_text : undefined,
          company_code: cmp,
          div_code: div,
          dep_code: dep,
          sec_code: sec,
          prefix_code: String(r.prefix_code ?? `${div}${dep}${sec}`).trim(),
          level: lvl,
          level_label: typeof r.level_label === "string" ? r.level_label : undefined,
          thai_name: String(r.thai_name ?? "").trim(),
          eng_name: String(r.eng_name ?? "").trim(),
          display_name: typeof r.display_name === "string" ? r.display_name : undefined,
        }
      })
      setItems(normalized)
    } catch (err) {
      setPageError(extractApiError(err, "ไม่สามารถโหลดข้อมูลแผนผังองค์กรได้"))
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    loadCompanies()
  }, [loadCompanies])

  useEffect(() => {
    fetchOrgChart()
  }, [fetchOrgChart])

  const filteredData = useMemo(() => {
    let list = [...items]
    if (levelFilter !== "ALL") {
      const targetLvl = Number(levelFilter)
      list = list.filter((r) => r.level === targetLvl)
    }
    if (statusFilter !== "ALL") {
      list = list.filter((r) => {
        const st = (r.status || "A").trim().toUpperCase() || "A"
        return st === statusFilter
      })
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      const qNoDash = q.replace(/-/g, "")
      list = list.filter((r) => {
        const fullCode = `${r.company_code}${r.div_code}${r.dep_code}${r.sec_code}`.toLowerCase()
        const pfx = (r.prefix_code || "").toLowerCase()
        return (
          fullCode.includes(qNoDash) ||
          pfx.includes(qNoDash) ||
          (r.thai_name || "").toLowerCase().includes(q) ||
          (r.eng_name || "").toLowerCase().includes(q)
        )
      })
    }
    list.sort((a, b) => {
      const c1 = as400SortCompare(a.company_code, b.company_code)
      if (c1 !== 0) return c1
      const c2 = as400SortCompare(a.div_code, b.div_code)
      if (c2 !== 0) return c2
      const c3 = as400SortCompare(a.dep_code, b.dep_code)
      if (c3 !== 0) return c3
      return as400SortCompare(a.sec_code, b.sec_code)
    })
    return list
  }, [items, levelFilter, statusFilter, search])

  useEffect(() => {
    if (!pendingJumpKey || filteredData.length === 0) return
    const idx = filteredData.findIndex((r) => getGlm120RowKey(r) === pendingJumpKey)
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
    return filteredData.find((r) => getGlm120RowKey(r) === selectedKey) || null
  }, [filteredData, selectedKey])

  const handleOpenAdd = useCallback(() => {
    setEditItem(null)
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((row: Glm120OrgItem) => {
    setSelectedKey(getGlm120RowKey(row))
    setEditItem(row)
    setModalOpen(true)
  }, [])

  useEffect(() => {
    if (modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) {
          handleOpenEdit(selectedRow)
        } else {
          fetchOrgChart()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [modalOpen, selectedRow, router, handleOpenAdd, handleOpenEdit, fetchOrgChart])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-background text-slate-800 dark:text-foreground">
      {/* Top Header (Icon + Thai Title + Short Subtitle — ZERO buttons) */}
      <div className="shrink-0 bg-white dark:bg-card border-b border-slate-200 dark:border-border px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกแผนผังขององค์กร
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จัดการโครงสร้างองค์กร 4 ระดับ ได้แก่ บริษัท สาขา ฝ่าย/แผนก และหน่วยงานย่อย
            </p>
          </div>
        </div>

        {/* Compact Inline Filter Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-border/50 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="ALL">ทั้งหมด</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>ระดับโครงสร้าง</label>
            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="1">บริษัท</option>
              <option value="2">สาขา</option>
              <option value="3">ฝ่าย/แผนก</option>
              <option value="4">หน่วยงานย่อย</option>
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

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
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
      <Glm120Table
        items={paginatedData}
        loading={loading}
        page={safePage}
        pageSize={PAGE_SIZE}
        selectedKey={selectedKey}
        onSelect={(row) => setSelectedKey(getGlm120RowKey(row))}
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
              เพิ่มหน่วยงาน (F1)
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

      <Glm120FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editItem={editItem}
        defaultCompanyCode={companyCode}
        companies={companies}
        allOrgItems={items}
        onSaved={(savedKey, isEdit, level, msg) => {
          setPageMsg(msg)
          setSelectedKey(savedKey)
          if (!isEdit) {
            setPendingJumpKey(savedKey)
          }
          fetchOrgChart()
          if (level === 1) {
            loadCompanies()
          }
        }}
      />
    </div>
  )
}
