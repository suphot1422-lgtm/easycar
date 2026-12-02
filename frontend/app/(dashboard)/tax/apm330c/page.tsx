"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LogOut,
  RefreshCw,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import { Apm330HeaderBar } from "./Apm330HeaderBar"
import { Apm330EditModal } from "./Apm330EditModal"
import type { Apm330Meta, Apm330Record } from "./types"

const PAGE_SIZE = 10

function stepMonthString(mmyy: string, delta: number): string {
  const m = mmyy.trim().match(/^(\d{2})\/(\d{2})$/)
  if (!m) return mmyy
  const mm = parseInt(m[1], 10)
  const yy = parseInt(m[2], 10)
  if (mm < 1 || mm > 12) return mmyy
  const total = yy * 12 + (mm - 1) + delta
  if (total < 0) return "01/00"
  const nextYy = Math.floor(total / 12) % 100
  const nextMm = (total % 12) + 1
  return `${String(nextMm).padStart(2, "0")}/${String(nextYy).padStart(2, "0")}`
}

export default function APM330CPage() {
  const router = useRouter()

  const [meta, setMeta] = useState<Apm330Meta | null>(null)
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [month, setMonth] = useState("")
  const [monthInput, setMonthInput] = useState("")
  const [search, setSearch] = useState("")

  const [records, setRecords] = useState<Apm330Record[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null)

  const [criteriaError, setCriteriaError] = useState("")
  const [errorField, setErrorField] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<Apm330Record | null>(null)

  const loadMeta = useCallback(
    async (cmp: string, brn?: string, keepMonthIfAvailable = false) => {
      try {
        const params = new URLSearchParams({ company_code: cmp })
        if (brn) params.set("branch_code", brn)
        const res = await fetch(`/api/v1/tax/apm330c/meta?${params.toString()}`)
        if (!res.ok) return
        const json: Apm330Meta = await res.json()
        setMeta(json)
        setCompanyCode(json.company_code || cmp)
        setBranchCode(json.default_branch || brn || "00")
        const nextMonth =
          keepMonthIfAvailable && month && json.available_months?.some((m) => m.month === month)
            ? month
            : json.default_month || "01/26"
        setMonth(nextMonth)
        setMonthInput(nextMonth)
        setCriteriaError("")
        setErrorField("")
      } catch {
        setCriteriaError("ไม่สามารถโหลดข้อมูลตั้งต้นบริษัทและสาขาได้")
      }
    },
    [month]
  )

  useEffect(() => {
    loadMeta("99")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchRecords = useCallback(async () => {
    if (!companyCode || !branchCode || !month) return
    setLoading(true)
    setCriteriaError("")
    setErrorField("")
    try {
      const params = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        month,
      })
      const res = await fetch(`/api/v1/tax/apm330c/records?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        const detail = json?.detail
        setCriteriaError(detail?.message || "ไม่สามารถดึงข้อมูลใบกำกับภาษีได้")
        setErrorField(detail?.field || "")
        setRecords([])
        return
      }
      setRecords(json.items || [])
    } catch {
      setCriteriaError("ไม่สามารถเชื่อมต่อข้อมูลใบกำกับภาษีได้")
      setRecords([])
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, month])

  useEffect(() => {
    fetchRecords()
  }, [fetchRecords])

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter(
      (item) =>
        item.tax_invoice_no.toLowerCase().includes(q) ||
        item.item_name.toLowerCase().includes(q) ||
        item.vendor_code.toLowerCase().includes(q) ||
        item.vendor_name.toLowerCase().includes(q) ||
        item.tax_date.toLowerCase().includes(q)
    )
  }, [records, search])

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE))

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const paginatedData = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredData.slice(start, start + PAGE_SIZE)
  }, [filteredData, page])

  const totalBase = useMemo(
    () => filteredData.reduce((s, r) => s + (r.base_amount || 0), 0),
    [filteredData]
  )
  const totalVat = useMemo(
    () => filteredData.reduce((s, r) => s + (r.vat_amount || 0), 0),
    [filteredData]
  )

  useEffect(() => {
    if (paginatedData.length === 0) {
      setSelectedRowKey(null)
      return
    }
    if (!selectedRowKey || !paginatedData.some((r) => r.row_key === selectedRowKey)) {
      setSelectedRowKey(paginatedData[0].row_key)
    }
  }, [paginatedData, selectedRowKey])

  const selectedRecord = useMemo(
    () => paginatedData.find((r) => r.row_key === selectedRowKey) || null,
    [paginatedData, selectedRowKey]
  )

  const handleOpenEdit = useCallback((item: Apm330Record) => {
    setSelectedRowKey(item.row_key)
    setEditingRecord(item)
    setIsEditOpen(true)
  }, [])

  useEffect(() => {
    if (isEditOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
        return
      }
      if (e.key === "F5") {
        e.preventDefault()
        if (selectedRecord) {
          handleOpenEdit(selectedRecord)
        } else {
          fetchRecords()
        }
        return
      }
      const tag = (e.target as HTMLElement | null)?.tagName || ""
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return

      if (e.key === "ArrowDown" && paginatedData.length > 0) {
        e.preventDefault()
        const idx = paginatedData.findIndex((r) => r.row_key === selectedRowKey)
        const nextIdx = idx < 0 ? 0 : Math.min(paginatedData.length - 1, idx + 1)
        setSelectedRowKey(paginatedData[nextIdx].row_key)
      } else if (e.key === "ArrowUp" && paginatedData.length > 0) {
        e.preventDefault()
        const idx = paginatedData.findIndex((r) => r.row_key === selectedRowKey)
        const prevIdx = idx <= 0 ? 0 : idx - 1
        setSelectedRowKey(paginatedData[prevIdx].row_key)
      } else if (e.key === "Enter" && selectedRecord) {
        e.preventDefault()
        handleOpenEdit(selectedRecord)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isEditOpen, router, selectedRecord, handleOpenEdit, fetchRecords, paginatedData, selectedRowKey])

  const handleMonthInputChange = (val: string) => {
    setMonthInput(val)
    const trimmed = val.trim()
    const match = trimmed.match(/^(\d{2})\/(\d{2})$/)
    if (!match) {
      if (trimmed.length >= 5) {
        setCriteriaError("รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        setErrorField("month")
      }
      return
    }
    const mm = parseInt(match[1], 10)
    if (mm < 1 || mm > 12) {
      setCriteriaError("เดือนภาษีต้องอยู่ระหว่าง 01 ถึง 12 (รูปแบบ MM/YY)")
      setErrorField("month")
      return
    }
    setCriteriaError("")
    setErrorField("")
    setPage(1)
    setMonth(trimmed)
  }

  const handleMonthStep = (delta: number) => {
    const base = /^\d{2}\/\d{2}$/.test(monthInput.trim()) ? monthInput.trim() : month || "01/26"
    const next = stepMonthString(base, delta)
    setMonthInput(next)
    setMonth(next)
    setCriteriaError("")
    setErrorField("")
    setPage(1)
  }

  const handleSaved = (msg: string, newRowKey: string) => {
    setSuccessMessage(msg)
    setSelectedRowKey(newRowKey)
    fetchRecords()
    setTimeout(() => setSuccessMessage(""), 5000)
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      <Apm330HeaderBar
        meta={meta}
        companyCode={companyCode}
        onCompanyChange={(val) => {
          setCompanyCode(val)
          setPage(1)
          loadMeta(val)
        }}
        branchCode={branchCode}
        onBranchChange={(val) => {
          setBranchCode(val)
          setPage(1)
          loadMeta(companyCode, val, true)
        }}
        monthInput={monthInput}
        onMonthInputChange={handleMonthInputChange}
        onMonthStep={handleMonthStep}
        onSelectAvailableMonth={(val) => {
          setMonthInput(val)
          setMonth(val)
          setCriteriaError("")
          setErrorField("")
          setPage(1)
        }}
        search={search}
        onSearchChange={(val) => {
          setSearch(val)
          setPage(1)
        }}
        criteriaError={criteriaError}
        errorField={errorField}
      />

      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-1.5 flex items-center justify-between gap-3 shrink-0">
        <span className="text-[11px] text-slate-500">
          * ดับเบิลคลิกที่แถวหรือกด Enter / F5 เพื่อแก้ไขเลขที่ใบกำกับภาษีและรหัสผู้ขาย (ใช้ลูกศรขึ้น/ลงเลื่อนแถว)
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">
          ทั้งหมด: <strong className="text-slate-900 dark:text-slate-100">{filteredData.length}</strong> รายการ
        </span>
      </div>

      {successMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 px-4 py-2 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-semibold shrink-0">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto p-3 bg-white dark:bg-slate-900">
        <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="hover:bg-transparent border-b border-slate-200 dark:border-slate-700">
                <TableHead className="w-11 text-center text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">#</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-center">วันที่ใบกำกับ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">เลขที่ใบกำกับภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">ชื่อรายการ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-center">รหัสผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">ชื่อผู้ขาย</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-center">สาขาที่</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-right">มูลค่าฐานภาษี</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-right">ภาษีซื้อ</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5 text-center w-20">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-48 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบกำกับภาษีซื้อ...
                  </TableCell>
                </TableRow>
              ) : paginatedData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-48 text-center text-slate-400">
                    ไม่พบรายการใบกำกับภาษีซื้อในงวดเดือน {month}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((item, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedRowKey === item.row_key
                  return (
                    <TableRow
                      key={item.row_key}
                      onClick={() => setSelectedRowKey(item.row_key)}
                      onDoubleClick={() => handleOpenEdit(item)}
                      title="ดับเบิลคลิกเพื่อแก้ไขรายละเอียดใบกำกับภาษี"
                      className={cn(
                        "h-8 border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer select-none transition-colors",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                      )}
                    >
                      <TableCell className="text-center text-xs font-mono text-slate-400 py-1">{globalIdx}</TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.tax_date}</TableCell>
                      <TableCell className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                        {item.tax_invoice_no}
                      </TableCell>
                      <TableCell className="text-xs py-1 max-w-56 truncate" title={item.item_name}>
                        {item.item_name || "-"}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.vendor_code}</TableCell>
                      <TableCell className="text-xs py-1">
                        {item.vendor_missing ? (
                          <Badge className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 border font-medium text-[11px]">
                            ไม่พบในทะเบียนผู้ขาย
                          </Badge>
                        ) : (
                          item.vendor_name
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-center py-1">{item.branch_no_display}</TableCell>
                      <TableCell className="text-xs font-mono text-right py-1">{formatCurrency(item.base_amount)}</TableCell>
                      <TableCell className="text-xs font-mono text-right py-1 font-semibold text-rose-600">
                        {formatCurrency(item.vat_amount)}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenEdit(item)
                          }}
                          className="h-6 text-[11px] px-2 text-slate-700 dark:text-slate-200 border-slate-300 gap-1 hover:bg-rose-50"
                        >
                          <Edit3 className="h-3 w-3 text-rose-600" />
                          แก้ไข
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-x-auto whitespace-nowrap shrink-0 text-xs select-none">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400 mr-4 min-w-0">
          <span>
            แสดง {paginatedData.length} จากทั้งหมด{" "}
            <strong className="text-slate-900 dark:text-slate-100 font-mono">{filteredData.length}</strong> รายการ
          </span>
          <span className="hidden md:inline text-slate-300">|</span>
          <span className="hidden md:inline font-mono">
            ฐานภาษี <strong className="text-slate-900 dark:text-slate-100">{formatCurrency(totalBase)}</strong>
            {" · "}ภาษีซื้อ <strong className="text-rose-600">{formatCurrency(totalVat)}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1 text-slate-700 dark:text-slate-300">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!selectedRecord}
            onClick={() => selectedRecord && handleOpenEdit(selectedRecord)}
            className="h-7 text-xs px-2.5 gap-1 border-slate-300 dark:border-slate-700"
          >
            <Edit3 className="h-3.5 w-3.5 text-rose-600" />
            แก้ไข (F5)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={fetchRecords}
            className="h-7 text-xs px-2.5 gap-1 border-slate-300 dark:border-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            รีเฟรช
          </Button>
          <Button
            type="button"
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white shrink-0"
            onClick={() => router.push("/tax")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      <Apm330EditModal
        open={isEditOpen}
        record={editingRecord}
        onOpenChange={setIsEditOpen}
        onSaved={handleSaved}
      />
    </div>
  )
}
