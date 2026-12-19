"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LogOut,
  Plus,
  Scale,
  Search,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import { fetchGlPrefixLiveOptions } from "../_shared/glLiveSearchFetchers"
import { as400SortCompare, cn, formatCurrency } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  fetchGlYears,
} from "../_shared/glUtils"
import { GlPrefixLookupModal } from "../_shared/GlLookupModals"
import { Glm150Table } from "./Glm150Table"
import { Glm150BfModal } from "./Glm150BfModal"
import { Glm150PeriodDatesModal } from "./Glm150PeriodDatesModal"
import {
  GlBalanceForwardItem,
  GlBalanceForwardListResponse,
  getBfRowKey,
} from "./types"

const PAGE_SIZE = 10

function sortBfEbcdic(list: GlBalanceForwardItem[]): GlBalanceForwardItem[] {
  return [...list].sort((a, b) => {
    const c1 = as400SortCompare(a.account_code, b.account_code)
    if (c1 !== 0) return c1
    return as400SortCompare(a.prefix_code, b.prefix_code)
  })
}

export default function Glm150Page() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [years, setYears] = useState<string[]>([])
  const [companyCode, setCompanyCode] = useState("")
  const [year, setYear] = useState("")
  const [prefixFilter, setPrefixFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<GlBalanceForwardItem[]>([])
  const [totalDebit, setTotalDebit] = useState(0)
  const [totalCredit, setTotalCredit] = useState(0)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageSuccess, setPageSuccess] = useState<string | null>(null)

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [bfModalOpen, setBfModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<GlBalanceForwardItem | null>(null)
  const [periodModalOpen, setPeriodModalOpen] = useState(false)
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

  const fetchBalanceForward = useCallback(async () => {
    if (!companyCode || !year) return
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        year,
        limit: "5000",
        offset: "0",
      })
      if (prefixFilter.trim()) {
        qs.set("prefix_code", prefixFilter.replace(/[^0-9A-Za-z]/g, "").trim())
      }
      if (statusFilter) qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`/api/v1/gl/balance-forward?${qs.toString()}`)
      const data: GlBalanceForwardListResponse = await res.json().catch(() => ({
        total: 0,
        year,
        company_code: companyCode,
        total_debit: 0,
        total_credit: 0,
        items: [],
      }))
      if (!res.ok) {
        throw new Error(extractApiError(data, "ไม่สามารถโหลดข้อมูลยอดยกมาต้นงวดได้"))
      }

      const sorted = sortBfEbcdic(data.items || [])
      setItems(sorted)
      setTotalDebit(
        typeof data.total_debit === "number"
          ? data.total_debit
          : sorted.reduce((s, r) => s + (Number(r.debit_bf) || 0), 0)
      )
      setTotalCredit(
        typeof data.total_credit === "number"
          ? data.total_credit
          : sorted.reduce((s, r) => s + (Number(r.credit_bf) || 0), 0)
      )

      const jumpKey = pendingJumpKeyRef.current
      if (jumpKey) {
        pendingJumpKeyRef.current = null
        const idx = sorted.findIndex((r) => getBfRowKey(r) === jumpKey)
        if (idx >= 0) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
          setSelectedKey(jumpKey)
        }
      } else {
        const maxPage = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
        setPage((prev) => (prev > maxPage ? maxPage : prev))
      }
    } catch (err) {
      setPageError(extractApiError(err, "ไม่สามารถโหลดข้อมูลยอดยกมาต้นงวดได้"))
      setItems([])
      setTotalDebit(0)
      setTotalCredit(0)
    } finally {
      setLoading(false)
    }
  }, [companyCode, year, prefixFilter, statusFilter, search])

  useEffect(() => {
    if (!companyCode || !year) return
    const timer = setTimeout(() => {
      fetchBalanceForward()
    }, 120)
    return () => clearTimeout(timer)
  }, [companyCode, year, fetchBalanceForward])

  const selectedItem = useMemo(
    () => items.find((r) => getBfRowKey(r) === selectedKey) || null,
    [items, selectedKey]
  )

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const diffAmount = Math.round((totalDebit - totalCredit) * 100) / 100
  const isBalanced = Math.abs(diffAmount) < 0.005

  const handleOpenAddBf = useCallback(() => {
    setPageSuccess(null)
    setEditItem(null)
    setBfModalOpen(true)
  }, [])

  const handleOpenEditBf = useCallback((row: GlBalanceForwardItem) => {
    setPageSuccess(null)
    setSelectedKey(getBfRowKey(row))
    setEditItem(row)
    setBfModalOpen(true)
  }, [])

  const handleOpenPeriodDates = useCallback(() => {
    setPageSuccess(null)
    setPeriodModalOpen(true)
  }, [])

  useEffect(() => {
    if (bfModalOpen || periodModalOpen || prefixLookupOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (companyCode && year) handleOpenPeriodDates()
      } else if (e.key === "F2") {
        e.preventDefault()
        handleOpenAddBf()
      } else if (e.key === "F4") {
        e.preventDefault()
        if (companyCode) setPrefixLookupOpen(true)
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedItem) {
          handleOpenEditBf(selectedItem)
        } else {
          fetchBalanceForward()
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
    bfModalOpen,
    periodModalOpen,
    prefixLookupOpen,
    companyCode,
    year,
    selectedItem,
    selectedKey,
    prefixFilter,
    handleOpenPeriodDates,
    handleOpenAddBf,
    handleOpenEditBf,
    fetchBalanceForward,
    router,
  ])

  const handleBfSaved = useCallback(
    (savedKey: string, isEdit: boolean, message: string) => {
      setPageSuccess(message)
      if (isEdit) {
        setSelectedKey(savedKey)
      } else {
        pendingJumpKeyRef.current = savedKey
      }
      fetchBalanceForward()
    },
    [fetchBalanceForward]
  )

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกยอดยกมาต้นงวด
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จัดการยอดยกมาต้นงวดรายบัญชีและแผนก/หน่วยงาน พร้อมกำหนดวันที่เริ่มต้น-สิ้นสุดของงวดบัญชี 12 งวด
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
            <AS400LiveSearchInput
              value={prefixFilter}
              maxLength={8}
              uppercase
              stripDashes
              wrapperClassName="flex-1 min-w-0"
              buttonStyle="button"
              buttonLabel="ค้นหา (F4)"
              buttonTitle="ค้นหาแผนก/หน่วยงาน (F4)"
              buttonClassName="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={!companyCode}
              fetchOptions={(q) => fetchGlPrefixLiveOptions(companyCode, q)}
              onOpenLookup={!companyCode ? undefined : () => setPrefixLookupOpen(true)}
              onChange={(next) => {
                setPrefixFilter(next)
                setPage(1)
              }}
              onSelect={(opt) => {
                setPrefixFilter(opt.raw.prefix_code)
                setPage(1)
              }}
              inputClassName="h-7 w-full text-xs font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
            />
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

        <div className="flex flex-wrap items-center gap-4 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">ยอดยกมาเดบิตรวม:</span>
            <strong className="font-mono text-blue-700 dark:text-blue-400">
              {formatCurrency(totalDebit)}
            </strong>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">ยอดยกมาเครดิตรวม:</span>
            <strong className="font-mono text-amber-700 dark:text-amber-400">
              {formatCurrency(totalCredit)}
            </strong>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">ผลต่าง:</span>
            <strong
              className={cn(
                "font-mono",
                isBalanced
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
              )}
            >
              {formatCurrency(Math.abs(diffAmount))}
            </strong>
            <Badge
              variant="outline"
              className={cn(
                "text-[11px] font-semibold",
                isBalanced
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300"
              )}
            >
              {isBalanced ? "สมดุล" : "ไม่สมดุล"}
            </Badge>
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
        <Glm150Table
          items={pagedItems}
          loading={loading}
          page={page}
          pageSize={PAGE_SIZE}
          selectedKey={selectedKey}
          onSelect={(row) => setSelectedKey(getBfRowKey(row))}
          onDoubleClick={handleOpenEditBf}
        />
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <span>
            ทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{items.length.toLocaleString("th-TH")}</strong> รายการ
          </span>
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
              disabled={!companyCode || !year}
              onClick={handleOpenPeriodDates}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              กำหนดวันที่งวดบัญชี (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
              onClick={handleOpenAddBf}
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มยอดยกมา (F2)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1"
              disabled={!selectedItem}
              onClick={() => selectedItem && handleOpenEditBf(selectedItem)}
            >
              <Edit3 className="w-3.5 h-3.5" />
              แก้ไข (F5)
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

      <Glm150BfModal
        open={bfModalOpen}
        onOpenChange={setBfModalOpen}
        companies={companies}
        defaultCompany={companyCode}
        defaultYear={year}
        editItem={editItem}
        onSaved={handleBfSaved}
      />

      <Glm150PeriodDatesModal
        open={periodModalOpen}
        onOpenChange={setPeriodModalOpen}
        companies={companies}
        companyCode={companyCode}
        year={year}
        onSaved={(msg) => setPageSuccess(msg)}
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
