"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react"
import { cn, formatCurrency } from "@/lib/utils"
import { Apm300DocumentDetailModal } from "./Apm300DocumentDetailModal"
import type {
  Apm300DocumentDetail,
  Apm300DocumentItem,
  Apm300Meta,
  Apm300Mode,
} from "./types"

const PAGE_SIZE = 10

interface Apm300ListViewProps {
  meta: Apm300Meta | null
  companyCode: string
  onCompanyChange: (val: string) => void
  branchCode: string
  onBranchChange: (val: string) => void
  dateFrom: string
  onDateFromChange: (val: string) => void
  dateTo: string
  onDateToChange: (val: string) => void
  successMessage: string
  onClearSuccess: () => void
  onSuccessMessage: (msg: string) => void
  refreshToken: number
  onOpenEntry: (initialMode: Apm300Mode) => void
}

export function Apm300ListView({
  meta,
  companyCode,
  onCompanyChange,
  branchCode,
  onBranchChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  successMessage,
  onClearSuccess,
  onSuccessMessage,
  refreshToken,
  onOpenEntry,
}: Apm300ListViewProps) {
  const router = useRouter()

  const [departmentCode, setDepartmentCode] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<Apm300DocumentItem[]>([])
  const [totalAfterVat, setTotalAfterVat] = useState(0)
  const [loading, setLoading] = useState(true)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailData, setDetailData] = useState<Apm300DocumentDetail | null>(null)

  const fetchDocuments = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        department_code: departmentCode,
        status: statusFilter,
        action_mode: actionFilter,
        search: search.trim(),
      })
      if (dateFrom.trim()) params.set("date_from", dateFrom.trim())
      if (dateTo.trim()) params.set("date_to", dateTo.trim())

      const res = await fetch(`/api/v1/tax/apm300c/documents?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
        setTotalAfterVat(Number(json.total_after_vat) || 0)
      } else {
        setItems([])
        setTotalAfterVat(0)
      }
    } catch {
      setItems([])
      setTotalAfterVat(0)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, departmentCode, dateFrom, dateTo, statusFilter, actionFilter, search])

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      fetchDocuments()
    }, 150)
    return () => clearTimeout(timer)
  }, [fetchDocuments, refreshToken])

  const openDocumentDetail = useCallback(async (row: Apm300DocumentItem) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetailData(null)
    try {
      const params = new URLSearchParams({
        company_code: row.company_code,
        branch_code: row.branch_code,
        year: String(row.year),
      })
      const res = await fetch(`/api/v1/tax/apm300c/documents/${row.doc_no}?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setDetailData(json)
      }
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (detailOpen) {
        if (e.key === "F12") {
          e.preventDefault()
          setDetailOpen(false)
        }
        return
      }
      if (e.key === "F1") {
        e.preventDefault()
        onOpenEntry("NEW")
      } else if (e.key === "F5") {
        e.preventDefault()
        onOpenEntry("EDIT")
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/tax")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [detailOpen, onOpenEntry, router])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* ส่วนหัวโปรแกรมภาษาไทยสะอาด ไม่มีปุ่มบนหัวหน้าจอ */}
      <div className="shrink-0 bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600">
            <ArrowLeftRight className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
              เปลี่ยนสถานะใบแจ้งหนี้เป็นใบกำกับภาษี
            </h1>
            <p className="text-[11px] text-slate-500">
              ทั้งหมด <strong className="font-mono text-slate-700 dark:text-slate-300">{items.length}</strong> รายการ · ยอดรวมสะสม{" "}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(totalAfterVat)}</strong> บาท
            </p>
          </div>
        </div>
      </div>

      {/* แถบตัวกรอง 2 แถว Inline Horizontal มาตรฐานกลาง */}
      <div className="shrink-0 bg-slate-50/70 dark:bg-slate-900/60 border-b border-border px-3.5 py-2 space-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">บริษัท</label>
            <select
              value={companyCode}
              onChange={(e) => onCompanyChange(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              {(meta?.companies?.length ? meta.companies : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">สาขา</label>
            <select
              value={branchCode}
              onChange={(e) => onBranchChange(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              <option value="ALL">ทุกสาขา</option>
              {(meta?.branches?.length ? meta.branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">แผนก</label>
            <select
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              <option value="ALL">ทุกแผนก</option>
              {(meta?.departments || []).map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">ช่วงวันที่</label>
            <AS400DatePicker value={dateFrom} onChange={onDateFromChange} className="w-28" inputClassName="h-7 text-xs font-mono" />
            <span className="text-slate-500">ถึง</span>
            <AS400DatePicker value={dateTo} onChange={onDateToChange} className="w-28" inputClassName="h-7 text-xs font-mono" />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">สถานะเอกสาร:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="ACTIVE">ปกติ</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">การจัดการ:</label>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="RESTORABLE">คืนสถานะได้</option>
              <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
            </select>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-52">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">เลขที่/ผู้ขาย</label>
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร / ใบกำกับ / ผู้ขาย..."
                className="h-7 pl-8 text-xs bg-white dark:bg-slate-900"
              />
            </div>
          </div>
        </div>
      </div>

      {successMessage && (
        <div className="shrink-0 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 px-4 py-1.5 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button type="button" onClick={onClearSuccess} className="text-[11px] text-emerald-700 hover:underline">
            ปิด
          </button>
        </div>
      )}

      {/* ตารางรายการเอกสารที่เปลี่ยนเป็นใบกำกับภาษีแล้ว (Scroll ภายในตารางเท่านั้น) */}
      <div className="flex-1 min-h-0 overflow-auto bg-card">
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 border-b border-border">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-12 text-center text-xs font-bold py-1.5">ลำดับ</TableHead>
              <TableHead className="w-16 text-center text-xs font-bold py-1.5">สถานะ</TableHead>
              <TableHead className="w-24 text-center text-xs font-bold py-1.5">เลขที่เอกสาร</TableHead>
              <TableHead className="w-24 text-center text-xs font-bold py-1.5">วันที่ประมวลผล</TableHead>
              <TableHead className="w-32 text-xs font-bold py-1.5">เลขที่ใบกำกับภาษี</TableHead>
              <TableHead className="w-24 text-center text-xs font-bold py-1.5">วันที่ใบกำกับ</TableHead>
              <TableHead className="w-24 text-center text-xs font-bold py-1.5">แผนก</TableHead>
              <TableHead className="text-xs font-bold py-1.5">รหัสผู้จำหน่าย / ชื่อผู้จำหน่าย</TableHead>
              <TableHead className="w-28 text-right text-xs font-bold py-1.5">ก่อนภาษี</TableHead>
              <TableHead className="w-24 text-right text-xs font-bold py-1.5">ภาษี</TableHead>
              <TableHead className="w-28 text-right text-xs font-bold py-1.5">หลังภาษี</TableHead>
              <TableHead className="w-28 text-center text-xs font-bold py-1.5">การจัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={12} className="h-44 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-rose-500" />
                  กำลังโหลดรายการเอกสารที่เปลี่ยนเป็นใบกำกับภาษี...
                </TableCell>
              </TableRow>
            ) : paginatedItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="h-44 text-center text-slate-400">
                  ไม่พบรายการเอกสารในช่วงวันที่และเงื่อนไขที่เลือก
                </TableCell>
              </TableRow>
            ) : (
              paginatedItems.map((row, idx) => {
                const rowNum = (page - 1) * PAGE_SIZE + idx + 1
                const isCancelled = row.status === "I"
                return (
                  <TableRow
                    key={`${row.year}-${row.branch_code}-${row.doc_no}-${row.invoice_no}`}
                    onDoubleClick={() => openDocumentDetail(row)}
                    title="ดับเบิลคลิกเพื่อดูรายละเอียดและรายการลงบัญชี"
                    className={cn(
                      "h-9 cursor-pointer select-none transition-colors border-b",
                      isCancelled
                        ? "bg-slate-50/70 dark:bg-slate-900/40 text-slate-400 line-through"
                        : "hover:bg-blue-50/70 dark:hover:bg-slate-800/60"
                    )}
                  >
                    <TableCell className="text-center font-mono text-slate-400 py-1">{rowNum}</TableCell>
                    <TableCell className="text-center py-1">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1.5 py-0 font-semibold",
                          isCancelled
                            ? "border-rose-300 bg-rose-50 text-rose-700"
                            : "border-emerald-300 bg-emerald-50 text-emerald-700"
                        )}
                      >
                        {row.status_label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-rose-700 dark:text-rose-400 py-1">
                      {row.doc_no_formatted}
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">{row.process_date}</TableCell>
                    <TableCell className="font-mono font-semibold py-1">{row.invoice_no}</TableCell>
                    <TableCell className="text-center font-mono py-1">{row.invoice_date}</TableCell>
                    <TableCell className="text-center py-1 text-slate-600 dark:text-slate-300">
                      {row.department_name}
                    </TableCell>
                    <TableCell className="py-1">
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100 mr-1.5">
                        {row.vendor_code}
                      </span>
                      <span>{row.vendor_name}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono py-1">{formatCurrency(row.amount_before_vat)}</TableCell>
                    <TableCell className="text-right font-mono text-rose-600 py-1">{formatCurrency(row.vat_amount)}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white py-1">
                      {formatCurrency(row.amount_after_vat)}
                    </TableCell>
                    <TableCell className="text-center py-1" onClick={(e) => e.stopPropagation()}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openDocumentDetail(row)}
                        className={cn(
                          "h-6 px-2 text-[11px] gap-1",
                          row.is_restorable
                            ? "text-amber-700 border-amber-300 hover:bg-amber-50"
                            : "text-slate-600"
                        )}
                      >
                        {row.is_restorable ? (
                          <>
                            <RotateCcw className="w-3 h-3" />
                            คืนสถานะ
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" />
                            ดูข้อมูล
                          </>
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* แถบ Footer 2 ชั้นตรึงขอบล่าง 100% (แบบเดียวกับ APM140) */}
      <div className="border-t bg-muted/5 shrink-0 select-none">
        {/* แถวที่ 1: สรุปจำนวน + ยอดรวมสะสม + Pagination */}
        <div className="flex items-center justify-between px-4 py-1.5 border-b border-border/50 text-xs">
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
            <span>
              ทั้งหมด: <strong className="font-mono text-slate-900 dark:text-slate-100">{items.length}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
            </span>
            <div className="h-3 w-px bg-slate-300 dark:bg-slate-700" />
            <span>
              ยอดรวมสะสม: <strong className="font-mono text-slate-900 dark:text-slate-100">{formatCurrency(totalAfterVat)}</strong> บาท
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mr-1">
              หน้า {page} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-6 w-6"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-6 w-6"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* แถวที่ 2: Action Bar (+ เพิ่มเอกสารเปลี่ยนใบแจ้งหนี้ (F1) ก่อน ออก (F3) ขวาสุด) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
          <span className="text-[11px] text-slate-500">
            (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียดและรายการลงบัญชี)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenEntry("EDIT")}
              className="h-7 text-xs gap-1 text-amber-700 border-amber-300 hover:bg-amber-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              คืนสถานะตามปี (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => onOpenEntry("NEW")}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มเอกสารเปลี่ยนใบแจ้งหนี้ (F1)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/tax")}
              className="h-7 text-xs gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      {/* Modal ดูรายละเอียดและคืนสถานะ */}
      <Apm300DocumentDetailModal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        detail={detailData}
        loading={detailLoading}
        onRestored={(msg) => {
          onSuccessMessage(msg)
          fetchDocuments()
        }}
      />
    </div>
  )
}
