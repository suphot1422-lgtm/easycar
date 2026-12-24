"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  FileSpreadsheet,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { fmtThaiInt, fmtThaiMoney, RED_API_BASE } from "../_shared/redUtils"
import { ProvinceLookupItem, ProvinceLookupModal } from "../_shared/RedPlateLookupModals"
import { Rpm110Modal } from "./Rpm110Modal"
import {
  RedPlateItem,
  RedPlateSummary,
  Rpm110LookupOptions,
} from "./types"

const PAGE_SIZE = 10

export default function RPM110CPage() {
  const router = useRouter()

  const [options, setOptions] = useState<Rpm110LookupOptions>({
    companies: [
      { code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." },
      { code: "88", name: "บัญชีผู้บริหาร" },
    ],
    branches: [],
    provinces: [],
    departments: [],
  })

  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [provinceFilter, setProvinceFilter] = useState("")
  const [availableOnly, setAvailableOnly] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<RedPlateItem[]>([])
  const [summary, setSummary] = useState<RedPlateSummary>({
    total_records: 0,
    active_count: 0,
    inactive_count: 0,
    available_count: 0,
    in_use_count: 0,
    total_deposit: 0,
    total_other: 0,
    total_value: 0,
  })
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [pageMsg, setPageMsg] = useState<string | null>(null)

  const [selectedRow, setSelectedRow] = useState<RedPlateItem | null>(null)
  const [openModal, setOpenModal] = useState(false)
  const [editItem, setEditItem] = useState<RedPlateItem | null>(null)
  const [openProvFilter, setOpenProvFilter] = useState(false)
  const [statusTarget, setStatusTarget] = useState<RedPlateItem | null>(null)
  const [togglingStatus, setTogglingStatus] = useState(false)

  const formatPlateDisplay = (r: RedPlateItem) => {
    const pfx = (r.plate_prefix || "").trim()
    const num = String(parseInt(String(r.plate_no ?? "0"), 10) || 0).padStart(4, "0")
    return pfx ? `${pfx}-${num}` : num
  }

  useEffect(() => {
    fetch(`${RED_API_BASE}/lookup/options`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setOptions({
            companies: d.companies || [],
            branches: d.branches || [],
            provinces: d.provinces || [],
            departments: d.departments || [],
          })
        }
      })
      .catch(() => {})
  }, [])

  const fetchPlates = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        status_filter: statusFilter,
        available_only: availableOnly,
        limit: "1000",
        offset: "0",
      })
      if (provinceFilter.trim()) qs.set("province_code", provinceFilter.trim())
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${RED_API_BASE}/rpm110c/plates?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลทะเบียนป้ายแดงได้")
      const data = await res.json()
      setItems(data.items || [])
      if (data.summary) setSummary(data.summary)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล"
      setPageError(msg)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, statusFilter, availableOnly, provinceFilter, search])

  useEffect(() => {
    const timer = setTimeout(fetchPlates, 150)
    return () => clearTimeout(timer)
  }, [fetchPlates])

  const handleConfirmToggleStatus = useCallback(async () => {
    if (!statusTarget) return
    const nextStatus = statusTarget.status_flag === "I" ? "A" : "I"
    setTogglingStatus(true)
    setPageError(null)
    try {
      const res = await fetch(`${RED_API_BASE}/rpm110c/plates/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: statusTarget.company_code,
          branch_code: statusTarget.branch_code,
          province_code: statusTarget.province_code,
          plate_prefix: statusTarget.plate_prefix,
          plate_no: parseInt(String(statusTarget.plate_no), 10),
          status_flag: nextStatus,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setPageError(data.detail || "ไม่สามารถปรับปรุงสถานะทะเบียนป้ายแดงได้")
        return
      }
      setPageMsg(data.message || (nextStatus === "I" ? "ยกเลิกทะเบียนป้ายแดงเรียบร้อยแล้ว" : "เปิดใช้งานทะเบียนป้ายแดงเรียบร้อยแล้ว"))
      setStatusTarget(null)
      setSelectedRow(null)
      fetchPlates()
    } catch {
      setPageError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setTogglingStatus(false)
    }
  }, [statusTarget, fetchPlates])

  const filteredBranches = useMemo(() => {
    if (companyCode === "ALL") return options.branches
    const match = options.branches.filter((b) => b.company_code === companyCode)
    return match.length > 0 ? match : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, companyCode])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const rowId = (r: RedPlateItem) =>
    `${r.company_code}-${r.branch_code}-${r.province_code}-${r.plate_prefix}-${r.plate_no}`

  const handleOpenAdd = useCallback(() => {
    setEditItem(null)
    setOpenModal(true)
  }, [])

  const handleOpenEdit = useCallback((row: RedPlateItem) => {
    setEditItem(row)
    setOpenModal(true)
  }, [])

  const fetchProvinceOptions = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<ProvinceLookupItem>[]> => {
      const qs = new URLSearchParams()
      if (q) qs.set("search", q)
      const res = await fetch(`${RED_API_BASE}/lookup/provinces?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return ((data.items || []) as ProvinceLookupItem[]).map((p) => ({
        key: p.code,
        code: p.code,
        label: p.name || p.eng_name || "",
        raw: p,
      }))
    },
    []
  )

  useEffect(() => {
    if (openModal || openProvFilter) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F2") {
        e.preventDefault()
        setOpenProvFilter(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/red-plates")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) {
          handleOpenEdit(selectedRow)
        } else {
          fetchPlates()
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (selectedRow) setSelectedRow(null)
        else if (provinceFilter) setProvinceFilter("")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [
    openModal,
    openProvFilter,
    selectedRow,
    provinceFilter,
    router,
    handleOpenAdd,
    handleOpenEdit,
    fetchPlates,
  ])

  const handleExportExcel = useCallback(() => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "ทะเบียนป้ายแดง",
      reportTitle: "กำหนดค่าเริ่มต้นทะเบียนป้ายแดง",
      params: {
        "บริษัท": companyCode,
        "สาขา": branchCode,
        "จังหวัด": provinceFilter || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "สาขา",
        "ทะเบียนป้ายแดง",
        "จังหวัด",
        "แผนก",
        "ค่าใบเสร็จ/มัดจำ",
        "ค่าอื่นๆ",
        "รวม",
        "เลขที่ใบอนุญาต",
        "วันที่ใบอนุญาต",
        "สถานะใช้งาน",
      ],
      rows: items.map((r, i) => [
        i + 1,
        r.status_flag === "I" ? "ยกเลิก" : "ปกติ",
        r.branch_name ? `${r.branch_code} ${r.branch_name}` : r.branch_code,
        formatPlateDisplay(r),
        r.province_name ? `${r.province_code} ${r.province_name}` : r.province_code,
        r.department || "-",
        r.deposit_amount,
        r.other_amount ?? r.fee_amount ?? 0,
        r.total_value,
        r.license_no || r.book_no || "-",
        r.license_date || r.purchase_date || "-",
        r.available_flag === "Y" ? "ว่าง (พร้อมใช้งาน)" : "ถูกใช้งาน (ยืม)",
      ]),
    })
  }, [items, companyCode, branchCode, provinceFilter])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
              กำหนดค่าเริ่มต้นทะเบียนป้ายแดง
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จัดการข้อมูลทะเบียนป้ายแดง ค่าใบเสร็จ/มัดจำ ค่าอื่นๆ เลขที่ใบอนุญาต และสถานะการใช้งาน
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท:</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setBranchCode("ALL")
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา:</label>
            <select
              value={branchCode}
              onChange={(e) => {
                setBranchCode(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">จังหวัด:</label>
            <AS400LiveSearchInput<ProvinceLookupItem>
              value={provinceFilter}
              onChange={(val) => {
                setProvinceFilter(val)
                setPage(1)
              }}
              onSelect={(opt) => {
                setProvinceFilter(opt.code)
                setPage(1)
              }}
              fetchOptions={fetchProvinceOptions}
              onOpenLookup={() => setOpenProvFilter(true)}
              maxLength={2}
              placeholder="ทั้งหมด"
              buttonStyle="button"
              buttonLabel="F2"
              buttonTitle="ค้นหาจังหวัด (F2)"
              wrapperClassName="flex-1 min-w-0"
              inputClassName="h-7 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ใช้งาน:</label>
            <select
              value={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="Y">ว่าง (พร้อมใช้งาน)</option>
              <option value="N">ถูกใช้งาน (ยืม)</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สถานะเอกสาร:</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-12 relative min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาหมวด เลขทะเบียน หรือเลขที่ใบอนุญาต..."
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
            />
          </div>
        </div>

        {pageError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pageError}</span>
          </div>
        )}
        {pageMsg && (
          <div className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pageMsg}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-12 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">#</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">สถานะ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-700 dark:text-slate-200">สาขา</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">ทะเบียนป้ายแดง</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-700 dark:text-slate-200">จังหวัด</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">แผนก</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">ค่าใบเสร็จ/มัดจำ</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">ค่าอื่นๆ</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-200">รวม</TableHead>
                <TableHead className="w-32 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">เลขที่ใบอนุญาต</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">วันที่ใบอนุญาต</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">สถานะใช้งาน</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">การจัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดข้อมูลทะเบียนป้ายแดง...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลทะเบียนป้ายแดงตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((row, idx) => {
                  const isSel = selectedRow && rowId(selectedRow) === rowId(row)
                  const isInactive = row.status_flag === "I"
                  const isAvail = row.available_flag === "Y"
                  return (
                    <TableRow
                      key={rowId(row)}
                      onClick={() => setSelectedRow(row)}
                      onDoubleClick={() => handleOpenEdit(row)}
                      className={cn(
                        "cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors",
                        isSel ? "bg-rose-50/90 dark:bg-rose-950/40 font-semibold" : "hover:bg-slate-50 dark:hover:bg-slate-800/60",
                        isInactive && "bg-rose-50/40 dark:bg-rose-950/20 text-slate-500 dark:text-slate-400"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500 dark:text-slate-400">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px] font-semibold",
                            isInactive
                              ? "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800"
                              : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                          )}
                        >
                          {isInactive ? "ยกเลิก" : "ปกติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <span className="font-mono font-semibold">{row.branch_code}</span>
                        {row.branch_name ? <span className="ml-1 text-slate-500 dark:text-slate-400">{row.branch_name}</span> : null}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-rose-700 dark:text-rose-400">
                        {formatPlateDisplay(row)}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {row.province_code} {row.province_name ? `— ${row.province_name}` : ""}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-600">
                        {row.department || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-900">
                        {fmtThaiMoney(row.deposit_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-600">
                        {fmtThaiMoney(row.other_amount ?? row.fee_amount ?? 0)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900">
                        {fmtThaiMoney(row.total_value)}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700">
                        {row.license_no || row.book_no || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-600">
                        {row.license_date || row.purchase_date || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px] font-semibold",
                            isAvail
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                              : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                          )}
                        >
                          {isAvail ? "ว่าง" : "ถูกใช้งาน"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="แก้ไขข้อมูลทะเบียน"
                            className="h-6 px-2 text-[11px] border-slate-300 dark:border-slate-700"
                            onClick={() => handleOpenEdit(row)}
                          >
                            <Edit2 className="w-3 h-3" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title={isInactive ? "เปิดใช้งานทะเบียน" : "ยกเลิกทะเบียน"}
                            className={cn(
                              "h-6 px-2 text-[11px]",
                              isInactive
                                ? "text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                                : "text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                            )}
                            onClick={() => setStatusTarget(row)}
                          >
                            {isInactive ? <RotateCcw className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              ทั้งหมด <strong className="text-slate-900 font-mono">{fmtThaiInt(items.length)}</strong> ป้าย
            </span>
            <span>
              ว่าง <strong className="text-emerald-700 font-mono">{fmtThaiInt(summary.available_count)}</strong>
            </span>
            <span>
              ถูกใช้งาน <strong className="text-amber-700 font-mono">{fmtThaiInt(summary.in_use_count)}</strong>
            </span>
            <span>
              รวมมูลค่า <strong className="text-rose-700 font-mono">฿{fmtThaiMoney(summary.total_value)}</strong>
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="text-[11px] text-slate-500">
            คลิกเลือกแถวแล้วกด F5 เพื่อแก้ไข · ดับเบิลคลิกที่แถวเพื่อแก้ไขทันที
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              onClick={fetchPlates}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              รีเฟรช
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-slate-300 text-slate-700"
              disabled={!selectedRow}
              onClick={() => selectedRow && handleOpenEdit(selectedRow)}
            >
              <Edit2 className="w-3.5 h-3.5" />
              แก้ไข (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              onClick={handleExportExcel}
              disabled={items.length === 0}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              ส่งออกตาราง
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
              onClick={handleOpenAdd}
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มทะเบียนใหม่ (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700"
              onClick={() => router.push("/red-plates")}
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      <Rpm110Modal
        open={openModal}
        onOpenChange={setOpenModal}
        defaultCompany={companyCode}
        defaultBranch={branchCode}
        companies={options.companies}
        branches={options.branches}
        departments={options.departments}
        provinces={options.provinces}
        editItem={editItem}
        onSuccess={(msg) => {
          setPageMsg(msg)
          setSelectedRow(null)
          fetchPlates()
        }}
      />

      <ProvinceLookupModal
        open={openProvFilter}
        onOpenChange={setOpenProvFilter}
        onSelect={(item) => {
          setProvinceFilter(item.code)
          setPage(1)
        }}
      />

      <Dialog open={Boolean(statusTarget)} onOpenChange={(o) => !o && !togglingStatus && setStatusTarget(null)}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              {statusTarget?.status_flag === "I" ? "ยืนยันการเปิดใช้งานทะเบียนป้ายแดง" : "ยืนยันการยกเลิกทะเบียนป้ายแดง"}
            </DialogTitle>
          </DialogHeader>
          <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <p>
              คุณต้องการ{statusTarget?.status_flag === "I" ? "เปิดใช้งาน" : "ยกเลิก"}ทะเบียนป้ายแดง{" "}
              <strong className="font-mono text-rose-700 dark:text-rose-400">
                {statusTarget ? formatPlateDisplay(statusTarget) : ""}
              </strong>{" "}
              (สาขา {statusTarget?.branch_code} · จังหวัด {statusTarget?.province_code} {statusTarget?.province_name || ""}) ใช่หรือไม่?
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={togglingStatus}
              onClick={() => setStatusTarget(null)}
            >
              ปิด
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={togglingStatus}
              onClick={handleConfirmToggleStatus}
              className={cn(
                "h-7 text-xs text-white",
                statusTarget?.status_flag === "I"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              )}
            >
              {togglingStatus
                ? "กำลังบันทึก..."
                : statusTarget?.status_flag === "I"
                ? "ยืนยันเปิดใช้งาน"
                : "ยืนยันยกเลิกทะเบียน"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
