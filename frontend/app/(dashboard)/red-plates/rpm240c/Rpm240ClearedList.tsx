"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FileSpreadsheet,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  fmtThaiInt,
  fmtThaiMoney,
  getMonthStartDmy,
  getTodayDmy,
  RED_API_BASE,
} from "../_shared/redUtils"
import { Rpm240DetailModal } from "./Rpm240DetailModal"
import {
  BranchOption,
  ClearedChequeDetail,
  ClearedChequeItem,
  getClearedKey,
  LookupOption,
} from "./types"

const PAGE_SIZE = 10

interface Props {
  companyCode: string
  companyName: string
  branchCode: string
  branchName: string
  companies: LookupOption[]
  branches: BranchOption[]
  banks: LookupOption[]
  refreshTick: number
  bannerMsg: string | null
  onClearBanner: () => void
  onChangeCompany: (code: string) => void
  onChangeBranch: (code: string) => void
  onOpenClear: () => void
  onOpenCancelBatch: () => void
  onExit: () => void
}

export function Rpm240ClearedList({
  companyCode,
  companyName,
  branchCode,
  branchName,
  companies,
  branches,
  banks,
  refreshTick,
  bannerMsg,
  onClearBanner,
  onChangeCompany,
  onChangeBranch,
  onOpenClear,
  onOpenCancelBatch,
  onExit,
}: Props) {
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [bankCode, setBankCode] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionFilter, setActionFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<ClearedChequeItem[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [formError, setFormError] = useState<string | null>(null)
  const [localMsg, setLocalMsg] = useState<string | null>(null)
  const [selectedRow, setSelectedRow] = useState<ClearedChequeItem | null>(null)
  const [detailData, setDetailData] = useState<ClearedChequeDetail | null>(null)
  const [detailCancelMode, setDetailCancelMode] = useState(false)

  const fetchCleared = useCallback(async () => {
    setFormError(null)
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (bankCode !== "ALL") qs.set("bank_code", bankCode)
      if (dateFrom.trim()) qs.set("date_from", dateFrom.trim())
      if (dateTo.trim()) qs.set("date_to", dateTo.trim())
      if (statusFilter !== "ALL") qs.set("status_filter", statusFilter)
      if (actionFilter !== "ALL") qs.set("action_filter", actionFilter)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${RED_API_BASE}/rpm240c/cleared?${qs.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        throw new Error(err?.detail || "ไม่สามารถโหลดรายการเช็คที่ตัดบัญชีแล้วได้")
      }
      const data = await res.json()
      const nextItems: ClearedChequeItem[] = Array.isArray(data.items) ? data.items : []
      setItems(nextItems)
      setTotalAmount(
        typeof data.total_amount === "number"
          ? data.total_amount
          : nextItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0)
      )
      setPage(1)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, bankCode, dateFrom, dateTo, statusFilter, actionFilter, search])

  useEffect(() => {
    const t = setTimeout(() => fetchCleared(), 160)
    return () => clearTimeout(t)
  }, [fetchCleared, refreshTick])

  const openDetail = useCallback(async (row: ClearedChequeItem, cancelMode = false) => {
    setFormError(null)
    try {
      const res = await fetch(
        `${RED_API_BASE}/rpm240c/cleared/${row.yar}/${row.company_code}/${row.branch_code}/${row.doc_no_num}?seq=${row.seq_no || 1}`
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.detail || "ไม่พบรายละเอียดเช็คหักบัญชีธนาคาร")
        return
      }
      setDetailCancelMode(cancelMode)
      setDetailData(data as ClearedChequeDetail)
    } catch {
      setFormError("เกิดข้อผิดพลาดในการโหลดรายละเอียดเช็ค")
    }
  }, [])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const handleExportExcel = useCallback(() => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "เช็คหักบัญชีป้ายแดง",
      reportTitle: "รายการเช็คหักบัญชีธนาคารตามเลขที่เช็ค (ป้ายแดง)",
      params: {
        "บริษัท": companyCode === "ALL" ? "ทั้งหมด" : `${companyCode} — ${companyName}`,
        "สาขา": branchCode === "ALL" ? "ทั้งหมด" : `${branchCode} — ${branchName}`,
        "ช่วงวันที่": `${dateFrom} ถึง ${dateTo}`,
        "ธนาคาร": bankCode === "ALL" ? "ทั้งหมด" : bankCode,
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "วันที่เช็ค",
        "ธนาคาร",
        "เลขที่เช็ค",
        "เลขที่ใบสำคัญ",
        "วันที่ใบสำคัญ",
        "ลูกค้า",
        "เลขตัวถัง",
        "จำนวนเงิน",
        "ใบสำคัญตัดบัญชี",
        "วันที่ตัดบัญชี",
      ],
      rows: items.map((it, idx) => [
        idx + 1,
        it.status_flag === "I" ? "ยกเลิก" : "ปกติ",
        it.cheque_date || "-",
        it.bank_name && it.bank_name !== it.bank_code ? `${it.bank_code} (${it.bank_name})` : it.bank_code || "-",
        it.cheque_no || "-",
        it.doc_no || "-",
        it.doc_date || "-",
        `${it.customer_code ? `${it.customer_code} — ` : ""}${it.customer_name || "-"}`,
        it.chassis_no || "-",
        it.amount,
        it.gl_doc_no || "-",
        it.clear_date || it.gl_doc_date || "-",
      ]),
    })
  }, [items, companyCode, companyName, branchCode, branchName, dateFrom, dateTo, bankCode])

  useEffect(() => {
    if (detailData) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        onOpenClear()
      } else if (e.key === "F3") {
        e.preventDefault()
        onExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        onOpenCancelBatch()
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        setSelectedRow(null)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [detailData, onOpenClear, onOpenCancelBatch, onExit])

  const activeSuccessMsg = localMsg || bannerMsg
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Header + 2-Row Inline Horizontal Filter Bar (h-7) */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 space-y-2 text-xs">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ตรวจสอบรายการเช็คที่หักบัญชีธนาคารแล้ว ดูรายละเอียดการลงบัญชีแยกประเภท และบันทึกตัดเช็คหักบัญชีหรือยกเลิก
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท:</label>
              <select
                value={companyCode}
                onChange={(e) => onChangeCompany(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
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
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา:</label>
              <select
                value={branchCode}
                onChange={(e) => onChangeBranch(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="ALL">ทั้งหมด</option>
                {branches.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ธนาคาร:</label>
              <select
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="ALL">ทั้งหมด</option>
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ช่วงวันที่:</label>
              <div className="flex-1 min-w-[96px]">
                <AS400DatePicker value={dateFrom} onChange={setDateFrom} inputClassName="h-7" />
              </div>
              <span className="text-slate-400 shrink-0">ถึง</span>
              <div className="flex-1 min-w-[96px]">
                <AS400DatePicker value={dateTo} onChange={setDateTo} inputClassName="h-7" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานะเอกสาร:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="ACTIVE">ปกติ</option>
                <option value="CANCELLED">ยกเลิก</option>
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">การจัดการ:</label>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="CANCELLABLE">ยกเลิกการตัดบัญชีได้</option>
                <option value="VIEW_ONLY">ดูข้อมูลอย่างเดียว</option>
              </select>
            </div>

            <div className="md:col-span-6 relative min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขเช็ค เลขใบสำคัญ เลขใบสำคัญตัดบัญชี ชื่อลูกค้า เลขตัวถัง..."
                className="h-7 pl-8 text-xs bg-white border-slate-300"
              />
            </div>
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {activeSuccessMsg && (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{activeSuccessMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalMsg(null)
                onClearBanner()
              }}
              className="text-[11px] text-emerald-700 hover:underline"
            >
              ปิด
            </button>
          </div>
        )}
      </div>
      {/* Table Area */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-11 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">สถานะ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-200">วันที่เช็ค</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700 dark:text-slate-200">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">เลขที่เช็ค</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">เลขที่ใบสำคัญ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่ใบสำคัญ</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า</TableHead>
                <TableHead className="w-32 font-bold text-slate-700">เลขตัวถัง</TableHead>
                <TableHead className="w-24 text-right font-bold text-slate-700">จำนวนเงิน</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ใบสำคัญตัดบัญชี</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่ตัดบัญชี</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดรายการเช็คที่ตัดบัญชีแล้ว...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-32 text-center text-slate-400">
                    ไม่พบรายการเช็คที่ตัดบัญชีแล้วตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((it, idx) => {
                  const key = getClearedKey(it)
                  const isSel = selectedRow && getClearedKey(selectedRow) === key
                  const isCancelled = it.status_flag === "I"
                  return (
                    <TableRow
                      key={key}
                      onClick={() => setSelectedRow(it)}
                      onDoubleClick={() => openDetail(it, false)}
                      className={cn(
                        "cursor-pointer border-b border-slate-100 transition-colors",
                        isSel ? "bg-emerald-50/90 font-semibold" : "hover:bg-slate-50",
                        isCancelled && "bg-rose-50/40 text-slate-500"
                      )}
                    >
                      <TableCell className="text-center font-mono text-slate-500">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px] font-semibold",
                            isCancelled
                              ? "bg-rose-50 text-rose-700 border-rose-300"
                              : "bg-emerald-50 text-emerald-700 border-emerald-300"
                          )}
                        >
                          {isCancelled ? "ยกเลิก" : "ปกติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-mono">{it.cheque_date || "-"}</TableCell>
                      <TableCell className="text-center">
                        <span className="font-mono font-semibold">{it.bank_code || "-"}</span>
                        {it.bank_name && it.bank_name !== it.bank_code ? (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                            ({it.bank_name})
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900">
                        {it.cheque_no || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono">{it.doc_no || "-"}</TableCell>
                      <TableCell className="text-center font-mono">{it.doc_date || "-"}</TableCell>
                      <TableCell className="font-medium text-slate-800">
                        {it.customer_code ? `${it.customer_code} — ` : ""}
                        {it.customer_name || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-slate-700">{it.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">
                        {fmtThaiMoney(it.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className="bg-emerald-50 text-emerald-800 border-emerald-200 font-mono text-[11px]"
                        >
                          {it.gl_doc_no || "-"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-mono font-semibold text-emerald-700">
                        {it.clear_date || it.gl_doc_date || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="ดูรายละเอียดและบัญชีแยกประเภท"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => openDetail(it, false)}
                          >
                            <Eye className="w-3 h-3" />
                          </Button>
                          {it.is_cancellable !== false && !isCancelled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title="ยกเลิกการตัดบัญชี"
                              className="h-6 px-2 text-[11px] text-rose-700 border-rose-200 hover:bg-rose-50"
                              onClick={() => openDetail(it, true)}
                            >
                              <Ban className="w-3 h-3" />
                            </Button>
                          )}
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

      {/* 2-Tier Sticky Footer */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs select-none">
        <div className="flex flex-wrap items-center justify-between gap-3 text-slate-600">
          <div className="flex items-center gap-4">
            <span>
              ทั้งหมด <strong className="text-slate-900 dark:text-slate-100 font-mono">{fmtThaiInt(items.length)}</strong> ฉบับ{" "}
              <span className="text-slate-500 dark:text-slate-400">(แสดงหน้าละ {PAGE_SIZE} แถว)</span>
            </span>
            <span>
              ยอดรวมสะสม <strong className="text-emerald-700 font-mono text-sm">{fmtThaiMoney(totalAmount)}</strong> บาท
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
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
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
          <span className="text-[11px] text-slate-500">
            ดับเบิลคลิกที่แถวเพื่อดูรายละเอียดและรายการลงบัญชี · กด F1 เพื่อตัดเช็คหักบัญชี · กด F5 เพื่อยกเลิกแบบกลุ่ม
          </span>
          <div className="flex items-center gap-2">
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
              variant="outline"
              className="h-7 text-xs gap-1 border-rose-300 text-rose-700 hover:bg-rose-50"
              onClick={onOpenCancelBatch}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              ยกเลิกแบบกลุ่ม (F5)
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
              onClick={onOpenClear}
            >
              <Plus className="w-3.5 h-3.5" />
              ตัดเช็คหักบัญชี (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs px-3 gap-1 border-slate-300 text-slate-700"
              onClick={onExit}
            >
              <LogOut className="w-3.5 h-3.5" />
              ออก (F3)
            </Button>
          </div>
        </div>
      </div>

      <Rpm240DetailModal
        detail={detailData}
        initialCancelMode={detailCancelMode}
        onClose={() => {
          setDetailData(null)
          setDetailCancelMode(false)
        }}
        onCancelled={(msg) => {
          setDetailData(null)
          setDetailCancelMode(false)
          setLocalMsg(msg)
          setSelectedRow(null)
          fetchCleared()
        }}
      />
    </div>
  )
}
