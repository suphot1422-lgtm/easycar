"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react"
import { as400SortCompare, cn } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  fetchGlCompanies,
  formatGlAccountCode,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { Glm200FormModal } from "./Glm200FormModal"
import { getGlm200RowKey, Glm200Item } from "./types"

const PAGE_SIZE = 10
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

export default function Glm200cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [companyCode, setCompanyCode] = useState("99")
  const [moveTypes, setMoveTypes] = useState<string[]>([])
  const [moveTypeFilter, setMoveTypeFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<Glm200Item[]>([])
  const [nextLevel, setNextLevel] = useState(1)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [pendingJumpKey, setPendingJumpKey] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<Glm200Item | null>(null)

  useEffect(() => {
    let active = true
    fetchGlCompanies().then((list) => {
      if (!active || list.length === 0) return
      setCompanies(list)
      setCompanyCode((prev) =>
        list.some((c) => c.code === prev) ? prev : list[0].code
      )
    })
    return () => {
      active = false
    }
  }, [])

  const fetchItems = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        limit: "2000",
        offset: "0",
      })
      const res = await fetch(`${GL_API_BASE}/linking/inventory?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          extractApiError(json, "ไม่สามารถโหลดข้อมูลสินค้าคงเหลือกับระบบบัญชีได้")
        )
      }
      setItems(Array.isArray(json?.items) ? json.items : [])
      setNextLevel(Number(json?.next_level) > 0 ? Number(json.next_level) : 1)
      const rawTypes = Array.isArray(json?.move_types) ? json.move_types : []
      const cleaned = rawTypes
        .map((t: unknown) => String(t ?? "").trim().toUpperCase())
        .filter(Boolean)
      cleaned.sort((a: string, b: string) => as400SortCompare(a, b))
      setMoveTypes(cleaned)
    } catch (err) {
      setPageError(
        extractApiError(err, "ไม่สามารถโหลดข้อมูลสินค้าคงเหลือกับระบบบัญชีได้")
      )
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode])

  useEffect(() => {
    fetchItems()
  }, [fetchItems])

  const filteredData = useMemo(() => {
    let list = [...items]
    if (moveTypeFilter) {
      list = list.filter(
        (r) => (r.move_type || "").trim().toUpperCase() === moveTypeFilter
      )
    }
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
          String(r.level ?? "").toLowerCase().includes(q) ||
          (r.move_type || "").toLowerCase().includes(q) ||
          (r.from_item || "").toLowerCase().includes(q) ||
          (r.to_item || "").toLowerCase().includes(q) ||
          (r.acc1_code || "").toLowerCase().includes(q) ||
          (r.acc1_name || "").toLowerCase().includes(q) ||
          (r.acc2_code || "").toLowerCase().includes(q) ||
          (r.acc2_name || "").toLowerCase().includes(q)
      )
    }
    list.sort((a, b) => {
      const cmp = as400SortCompare(a.company_code, b.company_code)
      if (cmp !== 0) return cmp
      return Number(a.level || 0) - Number(b.level || 0)
    })
    return list
  }, [items, moveTypeFilter, statusFilter, search])

  useEffect(() => {
    if (!pendingJumpKey || filteredData.length === 0) return
    const idx = filteredData.findIndex((r) => getGlm200RowKey(r) === pendingJumpKey)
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
    return filteredData.find((r) => getGlm200RowKey(r) === selectedKey) || null
  }, [filteredData, selectedKey])

  const handleOpenAdd = useCallback(() => {
    setEditItem(null)
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((row: Glm200Item) => {
    setSelectedKey(getGlm200RowKey(row))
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
        if (selectedRow) handleOpenEdit(selectedRow)
        else fetchItems()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [modalOpen, selectedRow, router, handleOpenAdd, handleOpenEdit, fetchItems])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Top Header (Icon + Thai Title + Short Subtitle — ZERO buttons) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกข้อมูลสินค้าคงเหลือกับระบบบัญชี
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              กำหนดประเภทความเคลื่อนไหวและช่วงรหัสสินค้าเพื่อเชื่อมโยงบัญชีเดบิตและบัญชีเครดิต
            </p>
          </div>
        </div>

        {/* Inline Horizontal Filter Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-border/50 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setMoveTypeFilter("")
                setPage(1)
                setSelectedKey(null)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              {companies.length > 0 ? (
                companies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))
              ) : (
                <option value={companyCode}>{companyCode}</option>
              )}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>ประเภทความเคลื่อนไหว</label>
            <select
              value={moveTypeFilter}
              onChange={(e) => {
                setMoveTypeFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="">ทั้งหมด</option>
              {moveTypes.map((mt) => (
                <option key={mt} value={mt}>
                  {mt}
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

      {/* Table-Only Scroll Region */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3">
        <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                <TableHead className="w-16 text-center font-mono text-xs font-semibold">ลำดับ</TableHead>
                <TableHead className="w-20 text-center font-mono text-xs font-semibold">ประเภท</TableHead>
                <TableHead className="w-36 font-mono text-xs font-semibold">รหัสสินค้าตั้งแต่</TableHead>
                <TableHead className="w-36 font-mono text-xs font-semibold">ถึงสินค้า</TableHead>
                <TableHead className="w-28 font-mono text-xs font-semibold">บัญชีเดบิต</TableHead>
                <TableHead className="min-w-[160px] text-xs font-semibold">ชื่อบัญชีเดบิต</TableHead>
                <TableHead className="w-28 font-mono text-xs font-semibold">บัญชีเครดิต</TableHead>
                <TableHead className="min-w-[160px] text-xs font-semibold">ชื่อบัญชีเครดิต</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-52 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-52 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((row, idx) => {
                  const rKey = getGlm200RowKey(row)
                  const isSelected = selectedKey === rKey
                  const isCancelled = (row.status || "A").trim().toUpperCase() === "I"
                  return (
                    <TableRow
                      key={rKey}
                      onClick={() => setSelectedKey(rKey)}
                      onDoubleClick={() => handleOpenEdit(row)}
                      title="ดับเบิลคลิกเพื่อแก้ไขข้อมูล"
                      className={cn(
                        "h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-border/50 transition-colors",
                        isSelected
                          ? "bg-emerald-50 dark:bg-emerald-950/30 font-medium"
                          : "hover:bg-slate-50 dark:hover:bg-muted/40",
                        isCancelled && !isSelected && "bg-rose-50/30 text-slate-500"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {(safePage - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <GlStatusBadge status={row.status} statusText={row.status_text} />
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                        {row.level}
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-slate-700 dark:text-slate-200 py-1">
                        {row.move_type || "-"}
                      </TableCell>
                      <TableCell className="font-mono py-1 truncate max-w-[160px]" title={row.from_item}>
                        {row.from_item || "-"}
                      </TableCell>
                      <TableCell className="font-mono py-1 truncate max-w-[160px]" title={row.to_item}>
                        {row.to_item || "-"}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200 py-1">
                        {formatGlAccountCode(row.acc1_code) || "-"}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[200px]" title={row.acc1_name || ""}>
                        {row.acc1_name || "-"}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200 py-1">
                        {formatGlAccountCode(row.acc2_code) || "-"}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[200px]" title={row.acc2_name || ""}>
                        {row.acc2_name || "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pinned Footer */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 space-y-1.5 text-xs select-none">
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
              className="h-7 w-7 p-0"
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
              className="h-7 w-7 p-0"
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
              เพิ่มข้อมูล (F1)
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

      <Glm200FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editItem={editItem}
        defaultCompanyCode={companyCode}
        defaultMoveType={moveTypeFilter}
        nextLevel={nextLevel}
        companies={companies}
        onSaved={(savedKey, isEdit, msg) => {
          setPageMsg(msg)
          setSelectedKey(savedKey)
          if (!isEdit) {
            setPendingJumpKey(savedKey)
          }
          fetchItems()
        }}
      />
    </div>
  )
}
