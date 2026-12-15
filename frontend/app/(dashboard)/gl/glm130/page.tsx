"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  BookOpen,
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
import { as400SortCompare } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
} from "../_shared/glUtils"
import { Glm130Table } from "./Glm130Table"
import { Glm130FormModal } from "./Glm130FormModal"
import {
  ACCOUNT_GROUP_OPTIONS,
  ACCOUNT_LEVEL_OPTIONS,
  GlAccountItem,
  GlAccountListResponse,
  STATEMENT_TYPE_OPTIONS,
  getAccountRowKey,
} from "./types"

const PAGE_SIZE = 10

function sortAccountsEbcdic(list: GlAccountItem[]): GlAccountItem[] {
  return [...list].sort((a, b) => {
    const c1 = as400SortCompare(a.acc_grp, b.acc_grp)
    if (c1 !== 0) return c1
    const c2 = as400SortCompare(a.acc_subgrp, b.acc_subgrp)
    if (c2 !== 0) return c2
    const c3 = as400SortCompare(a.acc_type_code, b.acc_type_code)
    if (c3 !== 0) return c3
    return as400SortCompare(a.acc_running, b.acc_running)
  })
}

export default function Glm130Page() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [companyCode, setCompanyCode] = useState("")
  const [accGrpFilter, setAccGrpFilter] = useState("")
  const [sttFilter, setSttFilter] = useState("")
  const [levelFilter, setLevelFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<GlAccountItem[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageSuccess, setPageSuccess] = useState<string | null>(null)

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<GlAccountItem | null>(null)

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

  const fetchAccounts = useCallback(async () => {
    if (!companyCode) return
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        limit: "5000",
        offset: "0",
      })
      if (accGrpFilter) qs.set("account_type", accGrpFilter)
      if (sttFilter) qs.set("stt_code", sttFilter)
      if (levelFilter) qs.set("level", levelFilter)
      if (statusFilter) qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`/api/v1/gl/accounts?${qs.toString()}`)
      const data: GlAccountListResponse = await res.json().catch(() => ({ total: 0, items: [] }))
      if (!res.ok) {
        throw new Error(extractApiError(data, "ไม่สามารถโหลดข้อมูลแผนผังรหัสบัญชีได้"))
      }

      const sorted = sortAccountsEbcdic(data.items || [])
      setItems(sorted)

      const jumpKey = pendingJumpKeyRef.current
      if (jumpKey) {
        pendingJumpKeyRef.current = null
        const idx = sorted.findIndex((r) => getAccountRowKey(r) === jumpKey)
        if (idx >= 0) {
          setPage(Math.floor(idx / PAGE_SIZE) + 1)
          setSelectedKey(jumpKey)
        }
      } else {
        const maxPage = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
        setPage((prev) => (prev > maxPage ? maxPage : prev))
      }
    } catch (err) {
      setPageError(extractApiError(err, "ไม่สามารถโหลดข้อมูลแผนผังรหัสบัญชีได้"))
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, accGrpFilter, sttFilter, levelFilter, statusFilter, search])

  useEffect(() => {
    if (!companyCode) return
    const timer = setTimeout(() => {
      fetchAccounts()
    }, 120)
    return () => clearTimeout(timer)
  }, [companyCode, fetchAccounts])

  const selectedItem = useMemo(
    () => items.find((r) => getAccountRowKey(r) === selectedKey) || null,
    [items, selectedKey]
  )

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const activeCount = useMemo(
    () => items.filter((r) => (r.status || "A").trim().toUpperCase() !== "I").length,
    [items]
  )
  const inactiveCount = items.length - activeCount

  const handleOpenAdd = useCallback(() => {
    setPageSuccess(null)
    setEditItem(null)
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((row: GlAccountItem) => {
    setPageSuccess(null)
    setSelectedKey(getAccountRowKey(row))
    setEditItem(row)
    setModalOpen(true)
  }, [])

  useEffect(() => {
    if (modalOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedItem) {
          handleOpenEdit(selectedItem)
        } else {
          fetchAccounts()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/gl")
      } else if (e.key === "F12" || e.key === "Escape") {
        if (selectedKey) {
          e.preventDefault()
          setSelectedKey(null)
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [modalOpen, selectedItem, selectedKey, handleOpenAdd, handleOpenEdit, fetchAccounts, router])

  const handleSaved = useCallback(
    (savedKey: string, isEdit: boolean, message: string) => {
      setPageSuccess(message)
      if (isEdit) {
        setSelectedKey(savedKey)
      } else {
        pendingJumpKeyRef.current = savedKey
      }
      fetchAccounts()
    },
    [fetchAccounts]
  )

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกแผนผังของรหัสบัญชี
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จัดการโครงสร้างผังรหัสบัญชี 4 ระดับ ชื่อบัญชี ลักษณะบัญชี ประเภทงบ และสถานะการใช้งาน
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              บริษัท
            </label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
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

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              หมวดบัญชี
            </label>
            <select
              value={accGrpFilter}
              onChange={(e) => {
                setAccGrpFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            >
              {ACCOUNT_GROUP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ประเภทงบ
            </label>
            <select
              value={sttFilter}
              onChange={(e) => {
                setSttFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            >
              {STATEMENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              ระดับบัญชี
            </label>
            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
            >
              {ACCOUNT_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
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
                placeholder="ค้นหารหัสบัญชี ชื่อบัญชีภาษาไทย หรือชื่อภาษาอังกฤษ..."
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
        <Glm130Table
          items={pagedItems}
          loading={loading}
          page={page}
          pageSize={PAGE_SIZE}
          selectedKey={selectedKey}
          onSelect={(row) => setSelectedKey(getAccountRowKey(row))}
          onDoubleClick={handleOpenEdit}
        />
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              ทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{items.length.toLocaleString("th-TH")}</strong> รายการ
            </span>
            <span>
              ปกติ <strong className="text-emerald-700 dark:text-emerald-400 font-mono">{activeCount.toLocaleString("th-TH")}</strong>
            </span>
            <span>
              ยกเลิก <strong className="text-rose-700 dark:text-rose-400 font-mono">{inactiveCount.toLocaleString("th-TH")}</strong>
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
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
              onClick={handleOpenAdd}
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มรหัสบัญชี (F1)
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

      <Glm130FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        companies={companies}
        defaultCompany={companyCode}
        editItem={editItem}
        onSaved={handleSaved}
      />
    </div>
  )
}
