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
  FileSpreadsheet,
  LogOut,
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
  formatGlPrefix,
  GL_API_BASE,
} from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { GlDocCodeLookupModal } from "../_shared/GlLinkingLookups"
import { Glm220FormModal } from "./Glm220FormModal"
import {
  BranchOption,
  DeptOption,
  getGlm220RowKey,
  Glm220Item,
} from "./types"

const PAGE_SIZE = 10
const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const F4_BTN_CLASS =
  "bg-emerald-600 hover:bg-emerald-700 text-white h-7 px-2 text-xs shrink-0"

export default function Glm220cPage() {
  const router = useRouter()

  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [departments, setDepartments] = useState<DeptOption[]>([])

  const [companyCode, setCompanyCode] = useState("99")
  const [branchFilter, setBranchFilter] = useState("")
  const [deptFilter, setDeptFilter] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")

  const [items, setItems] = useState<Glm220Item[]>([])
  const [nextSeq, setNextSeq] = useState(1)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [pendingJumpKey, setPendingJumpKey] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<Glm220Item | null>(null)
  const [docFilterLookupOpen, setDocFilterLookupOpen] = useState(false)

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

  useEffect(() => {
    let active = true
    const qs = new URLSearchParams({ company_code: companyCode || "99" })
    fetch(`${GL_API_BASE}/lookups/branches?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((json) => {
        if (!active) return
        setBranches(Array.isArray(json?.items) ? json.items : [])
      })
      .catch(() => {
        if (active) setBranches([])
      })
    return () => {
      active = false
    }
  }, [companyCode])

  useEffect(() => {
    let active = true
    const qs = new URLSearchParams({ company_code: companyCode || "99" })
    if (branchFilter) qs.set("branch_code", branchFilter)
    fetch(`${GL_API_BASE}/lookups/departments?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((json) => {
        if (!active) return
        setDepartments(Array.isArray(json?.items) ? json.items : [])
      })
      .catch(() => {
        if (active) setDepartments([])
      })
    return () => {
      active = false
    }
  }, [companyCode, branchFilter])

  const fetchItems = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        limit: "2000",
        offset: "0",
      })
      if (branchFilter) qs.set("branch_code", branchFilter)
      if (deptFilter) qs.set("dept_code", deptFilter)
      if (docCodeFilter.trim()) qs.set("doc_code", docCodeFilter.trim().toUpperCase())
      const res = await fetch(`${GL_API_BASE}/linking/posting-forms?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          extractApiError(json, "ไม่สามารถโหลดข้อมูลแบบฟอร์มที่ลงบัญชีได้")
        )
      }
      setItems(Array.isArray(json?.items) ? json.items : [])
      setNextSeq(Number(json?.next_seq) > 0 ? Number(json.next_seq) : 1)
    } catch (err) {
      setPageError(
        extractApiError(err, "ไม่สามารถโหลดข้อมูลแบบฟอร์มที่ลงบัญชีได้")
      )
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchFilter, deptFilter, docCodeFilter])

  useEffect(() => {
    fetchItems()
  }, [fetchItems])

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
          (r.branch_code || "").toLowerCase().includes(q) ||
          (r.dept_code || "").toLowerCase().includes(q) ||
          (r.doc_code || "").toLowerCase().includes(q) ||
          (r.doc_name || "").toLowerCase().includes(q) ||
          String(r.seq_no ?? "").toLowerCase().includes(q) ||
          (r.prefix_code || "").toLowerCase().includes(q) ||
          (r.prefix_name || "").toLowerCase().includes(q) ||
          (r.account_code || "").toLowerCase().includes(q) ||
          (r.account_name || "").toLowerCase().includes(q) ||
          (r.narration || "").toLowerCase().includes(q)
      )
    }
    list.sort((a, b) => {
      const c1 = as400SortCompare(a.company_code, b.company_code)
      if (c1 !== 0) return c1
      const c2 = as400SortCompare(a.branch_code, b.branch_code)
      if (c2 !== 0) return c2
      const c3 = as400SortCompare(a.dept_code, b.dept_code)
      if (c3 !== 0) return c3
      const c4 = as400SortCompare(a.doc_code, b.doc_code)
      if (c4 !== 0) return c4
      return Number(a.seq_no || 0) - Number(b.seq_no || 0)
    })
    return list
  }, [items, statusFilter, search])

  useEffect(() => {
    if (!pendingJumpKey || filteredData.length === 0) return
    const idx = filteredData.findIndex((r) => getGlm220RowKey(r) === pendingJumpKey)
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
    return filteredData.find((r) => getGlm220RowKey(r) === selectedKey) || null
  }, [filteredData, selectedKey])

  const handleOpenAdd = useCallback(() => {
    setEditItem(null)
    setModalOpen(true)
  }, [])

  const handleOpenEdit = useCallback((row: Glm220Item) => {
    setSelectedKey(getGlm220RowKey(row))
    setEditItem(row)
    setModalOpen(true)
  }, [])

  useEffect(() => {
    if (modalOpen || docFilterLookupOpen) return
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
  }, [
    modalOpen,
    docFilterLookupOpen,
    selectedRow,
    router,
    handleOpenAdd,
    handleOpenEdit,
    fetchItems,
  ])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* Top Header (Icon + Thai Title + Short Subtitle — ZERO buttons) */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              บันทึกเชื่อมประเภทเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              กำหนดแบบฟอร์มการลงบัญชีตามบริษัท สาขา แผนก รหัสเอกสาร ลำดับบรรทัด รหัสหน่วยงาน และรหัสบัญชี
            </p>
          </div>
        </div>

        {/* Inline Horizontal Filter Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-border/50 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setBranchFilter("")
                setDeptFilter("")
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

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>สาขา</label>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value)
                setDeptFilter("")
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="">ทั้งหมด</option>
              {branches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name || b.thai_name || b.code}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>แผนก</label>
            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"
            >
              <option value="">ทั้งหมด</option>
              {departments.map((d) => (
                <option key={`${d.div_code || ""}-${d.code}`} value={d.code}>
                  {d.code} — {d.name || d.thai_name || d.code}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสเอกสาร</label>
            <div className="flex flex-1 min-w-0 items-center gap-1">
              <Input
                value={docCodeFilter}
                maxLength={3}
                onKeyDown={(e) => {
                  if (e.key === "F4") {
                    e.preventDefault()
                    setDocFilterLookupOpen(true)
                  }
                }}
                onChange={(e) => {
                  setDocCodeFilter(e.target.value.toUpperCase())
                  setPage(1)
                }}
                className="h-7 flex-1 min-w-0 text-xs font-mono uppercase bg-white dark:bg-background border-slate-300 dark:border-border"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => setDocFilterLookupOpen(true)}
                className={F4_BTN_CLASS}
              >
                <Search className="w-3 h-3 mr-1" />
                ค้นหา (F4)
              </Button>
            </div>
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

      {/* Table-Only Scroll Region */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-3">
        <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
              <TableRow className="h-8 border-b border-slate-200 dark:border-border hover:bg-transparent">
                <TableHead className="w-10 text-center font-mono text-xs font-semibold">#</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold">สถานะ</TableHead>
                <TableHead className="w-16 text-center font-mono text-xs font-semibold">สาขา</TableHead>
                <TableHead className="w-16 text-center font-mono text-xs font-semibold">แผนก</TableHead>
                <TableHead className="w-24 text-center font-mono text-xs font-semibold">รหัสเอกสาร</TableHead>
                <TableHead className="min-w-[140px] text-xs font-semibold">ชื่อเอกสาร</TableHead>
                <TableHead className="w-16 text-center font-mono text-xs font-semibold">ลำดับ</TableHead>
                <TableHead className="w-28 text-center font-mono text-xs font-semibold">รหัสหน่วยงาน</TableHead>
                <TableHead className="w-28 font-mono text-xs font-semibold">รหัสบัญชี</TableHead>
                <TableHead className="min-w-[160px] text-xs font-semibold">ชื่อบัญชี</TableHead>
                <TableHead className="min-w-[180px] text-xs font-semibold">คำอธิบายรายการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-52 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2 text-emerald-600" />
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-52 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((row, idx) => {
                  const rKey = getGlm220RowKey(row)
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
                      <TableCell className="text-center font-mono py-1">
                        {row.branch_code || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {row.dept_code || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                        {row.doc_code || "-"}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[180px]" title={row.doc_name || ""}>
                        {row.doc_name || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold py-1">
                        {row.seq_no}
                      </TableCell>
                      <TableCell
                        className="text-center font-mono py-1"
                        title={row.prefix_name || ""}
                      >
                        {formatGlPrefix(row.prefix_code) || row.prefix_code || "-"}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200 py-1">
                        {row.full_account_code || formatGlAccountCode(row.account_code) || "-"}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[200px]" title={row.account_name || ""}>
                        {row.account_name || "-"}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[220px]" title={row.narration || ""}>
                        {row.narration || "-"}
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

      <Glm220FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editItem={editItem}
        defaultCompanyCode={companyCode}
        defaultBranchCode={branchFilter}
        defaultDeptCode={deptFilter}
        defaultDocCode={docCodeFilter}
        nextSeq={nextSeq}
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

      <GlDocCodeLookupModal
        open={docFilterLookupOpen}
        onOpenChange={setDocFilterLookupOpen}
        onSelect={(item) => {
          setDocCodeFilter(item.code.slice(0, 3).toUpperCase())
          setPage(1)
          setDocFilterLookupOpen(false)
        }}
      />
    </div>
  )
}
