"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LogOut,
  Plus,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { as400SortCompare, formatCurrency } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
} from "../_shared/glUtils"
import { GlPrefixLookupModal } from "../_shared/GlLookupModals"
import { Glm140Table } from "./Glm140Table"
import { Glm140FormModal } from "./Glm140FormModal"
import { GlBudgetItem, GlBudgetListResponse, getBudgetRowKey } from "./types"

const PAGE_SIZE = 10

function sortBudgetsEbcdic(list: GlBudgetItem[]): GlBudgetItem[] {
  return [...list].sort((a, b) => {
    const c1 = as400SortCompare(a.account_code, b.account_code)
    if (c1 !== 0) return c1
    return as400SortCompare(a.prefix_code, b.prefix_code)
  })
}

export default function Glm140Page() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [years, setYears] = useState<string[]>([])
  const [companyCode, setCompanyCode] = useState("")
  const [year, setYear] = useState("")
  const [prefixFilter, setPrefixFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<GlBudgetItem[]>([])
  const [grandTotal, setGrandTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageSuccess, setPageSuccess] = useState<string | null>(null)

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<GlBudgetItem | null>(null)
  const [prefixLookupOpen, setPrefixLookupOpen] = useState(false)

  const pendingJumpKeyRef = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    fetchGlCompanies()
      .then((list) => {
        if (!active) return
        setCompanies(list)
        if (list.length > 0) {
          const defaultCmp = list.find((c) => c.code === "99")?.code || list[0].code
          setCompanyCode((prev) => prev || defaultCmp)
        } else {
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!active) return
        setPageError(extractApiError(err, "ไม่สามารถโหลดรายชื่อบริษัทได้"))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!companyCode) return
    let active = true
    fetchGlYears(companyCode)
      .then((yrList) => {
        if (!active) return
        const fallbackYr = String(new Date().getFullYear()).slice(-2)
        const normalized = yrList.length > 0 ? yrList : [fallbackYr]
        setYears(normalized)
        setYear((prev) => (prev && normalized.includes(prev) ? prev : normalized[0]))
      })
      .catch(() => {
        if (!active) return
        const fallbackYr = String(new Date().getFullYear()).slice(-2)
        setYears([fallbackYr])
        setYear((prev) => prev || fallbackYr)
      })
    return () => {
      active = false
    }
  }, [companyCode])

  const fetchBudgets = useCallback(async () => {
    if (!companyCode || !year) return
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        year,
        limit: "2000",
        offset: "0",
      })
      if (prefixFilter.trim()) qs.set("prefix_code", prefixFilter.replace(/[^0-9A-Za-z]/g, "").trim())
      if (statusFilter) qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`/api/v1/gl/budgets?${qs.toString()}`)
      const data: GlBudgetListResponse = await res
        .json()
        .catch(() => ({ total: 0, year, company_code: companyCode, grand_total: 0, items: [] }))
      if (!res.ok) {
        throw new Error(extractApiError(data, "ไม่สามารถโหลดข้อมูลค่างบประมาณได้"))
      }

      const sorted = sortBudgetsEbcdic(data.items || [])
      setItems(sorted)
      setGrandTotal(
        typeof data.grand_total === "number"
          ? data.grand_total
          : sorted.reduce((s, r) => s + (Number(r.total_budget) || 0), 0)
      )

      const jumpKey = pendingJumpKeyRef.current
      if (jumpKey) {
        pendingJumpKeyRef.current = null
        const idx = sorted.findIndex((r) => getBudgetRowKey(r) === jumpKey)
        if (idx >= 0) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
          setSelectedKey(jumpKey)
        }
      } else {
        const maxPage = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
        setPage((prev) => (prev > maxPage ? maxPage : prev))
      }
    } catch (err) {
      setPageError(extractApiError(err, "ไม่สามารถโหลดข้อมูลค่างบประมาณได้"))
      setItems([])
      setGrandTotal(0)
    } finally {
      setLoading(false)
    }
  }, [companyCode, year, prefixFilter, statusFilter, search])

  useEffect(() => {
    if (!companyCode || !year) return
    const timer = setTimeout(() => {
      fetchBudgets()
    }, 120)
    return () => clearTimeout(timer)
  }, [companyCode, year, fetchBudgets])

  const selectedItem = useMemo(
    () => items.find((r) => getBudgetRowKey(r) === selectedKey) || null,
    [items, selectedKey]
  )

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const handleOpenAdd = useCallback(() => {
    setPageSuccess(null)
    setEditItem(null)
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((row: GlBudgetItem) => {
    setPageSuccess(null)
    setSelectedKey(getBudgetRowKey(row))
    setEditItem(row)
    setModalOpen(true)
  }, [])

  useEffect(() => {
    if (modalOpen || prefixLookupOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F4") {
        e.preventDefault()
        if (companyCode) setPrefixLookupOpen(true)
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedItem) {
          handleOpenEdit(selectedItem)
        } else {
          fetchBudgets()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F12" || e.key === "Escape") {
        if (selectedKey) {
          e.preventDefault()
          setSelectedKey(null)
        } else if (prefixFilter) {
          e.preventDefault()
          setPrefixFilter("")
          setPage(1)
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    modalOpen,
    prefixLookupOpen,
    companyCode,
    selectedItem,
    selectedKey,
    prefixFilter,
    handleOpenAdd,
    handleOpenEdit,
    fetchBudgets,
    router,
  ])

  const handleSaved = useCallback(
    (savedKey: string, isEdit: boolean, message: string) => {
      setPageSuccess(message)
      if (isEdit) {
        setSelectedKey(savedKey)
      } else {
        pendingJumpKeyRef.current = savedKey
      }
      fetchBudgets()
    },
    [fetchBudgets]
  )

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกค่างบประมาณ
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              กำหนดและปรับปรุงค่างบประมาณรายงวดบัญชี (12 งวด) แยกตามบริษัท ปีบัญชี รหัสบัญชี และแผนก/หน่วยงาน
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setPrefixFilter("")
                setSelectedKey(null)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ปีบัญชี
            </label>
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value)
                setSelectedKey(null)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-100"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  ปี 20{y.padStart(2, "0")}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              แผนก/หน่วยงาน
            </label>
            <Input
              value={prefixFilter}
              maxLength={8}
              onChange={(e) => {
                setPrefixFilter(e.target.value.toUpperCase())
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
            />
            <Button
              type="button"
              size="sm"
              disabled={!companyCode}
              className="h-7 px-2.5 text-xs gap-1 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => setPrefixLookupOpen(true)}
            >
              <Search className="w-3 h-3" />
              ค้นหา (F4)
            </Button>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              สถานะ
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-9 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ค้นหา
            </label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหารหัสบัญชี ชื่อบัญชี หรือชื่อแผนก/หน่วยงาน..."
                className="h-7 w-full pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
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
        {pageSuccess && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pageSuccess}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <Glm140Table
          items={pagedItems}
          loading={loading}
          page={page}
          pageSize={PAGE_SIZE}
          selectedKey={selectedKey}
          onSelect={(row) => setSelectedKey(getBudgetRowKey(row))}
          onDoubleClick={handleOpenEdit}
        />
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              ทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{items.length.toLocaleString("th-TH")}</strong> รายการ
            </span>
            <span>
              งบประมาณรวมทั้งปี{" "}
              <strong className="text-emerald-700 dark:text-emerald-400 font-mono">
                {formatCurrency(grandTotal)}
              </strong>{" "}
              บาท
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">
              หน้า {page} / {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            คลิกเลือกแถวแล้วกด F5 เพื่อแก้ไข · ดับเบิลคลิกที่แถวเพื่อแก้ไขทันที
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1"
              disabled={!selectedItem}
              onClick={() => selectedItem && handleOpenEdit(selectedItem)}
            >
              <Edit3 className="w-3.5 h-3.5" />
              แก้ไข (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
              onClick={handleOpenAdd}
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มค่างบประมาณ (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs px-3 gap-1"
              onClick={() => router.push("/gl")}
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      <Glm140FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        companies={companies}
        defaultCompany={companyCode}
        defaultYear={year}
        editItem={editItem}
        onSaved={handleSaved}
      />

      <GlPrefixLookupModal
        open={prefixLookupOpen}
        onOpenChange={setPrefixLookupOpen}
        companyCode={companyCode}
        onSelect={(item) => {
          setPrefixFilter(item.prefix_code)
          setPage(1)
        }}
      />
    </div>
  )
}
