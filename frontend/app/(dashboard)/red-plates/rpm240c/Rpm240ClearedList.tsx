"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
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
import { fmtThaiMoney, getTodayDmy, RED_API_BASE } from "../_shared/redUtils"
import {
  ClearedChequeItem,
  getClearedKey,
  isValidMonthOrDmy,
  LookupOption,
} from "./types"

const PAGE_SIZE = 14

interface Props {
  companyCode: string
  companyName: string
  branchCode: string
  branchName: string
  banks: LookupOption[]
  onExit: () => void
  onSwitchCancel: () => void
}

function downloadClearedCsv(
  items: ClearedChequeItem[],
  companyLabel: string,
  branchLabel: string,
  chequeDateFilter: string,
  totalAmount: number
) {
  const lines: string[] = []
  lines.push(`"บริษัท ระยองอีซูซุเซลส์ จำกัด"`)
  lines.push(`"รายงานเช็คหักบัญชีธนาคารแล้ว (ป้ายแดง)"`)
  lines.push(
    `"วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")} ${new Date().toLocaleTimeString("th-TH")}"`
  )
  lines.push(`"บริษัท","${companyLabel}"`)
  lines.push(`"สาขา","${branchLabel}"`)
  lines.push(`"วันที่เช็ค / เดือน-ปี","${chequeDateFilter || "ทั้งหมด"}"`)
  lines.push("")

  const headers = [
    "ลำดับ",
    "วันที่เช็ค",
    "ธนาคาร",
    "เลขที่เช็ค",
    "เลขที่ใบสำคัญ",
    "วันที่ใบสำคัญ",
    "รหัสลูกค้า",
    "ชื่อลูกค้า",
    "เลขตัวถัง",
    "จำนวนเงิน",
    "เลขที่ใบสำคัญตัดบัญชี",
    "วันที่ตัดบัญชี",
  ]
  lines.push(headers.map((h) => `"${h}"`).join(","))

  items.forEach((it, idx) => {
    const row = [
      String(idx + 1),
      it.cheque_date || "-",
      it.bank_name && it.bank_name !== it.bank_code
        ? `${it.bank_code} (${it.bank_name})`
        : it.bank_code || "-",
      it.cheque_no || "-",
      it.doc_no || "-",
      it.doc_date || "-",
      it.customer_code || "-",
      it.customer_name || "-",
      it.chassis_no || "-",
      (Number(it.amount) || 0).toFixed(2),
      it.gl_doc_no || "-",
      it.clear_date || it.gl_doc_date || "-",
    ]
    lines.push(row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
  })

  lines.push("")
  lines.push(`"รวมจำนวนเช็ค","${items.length} ฉบับ"`)
  lines.push(`"ยอดรวมทั้งสิ้น","${totalAmount.toFixed(2)}"`)

  const csv = "\uFEFF" + lines.join("\r\n")
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  link.href = url
  link.download = `รายงานเช็คหักบัญชีแล้ว_${stamp}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function Rpm240ClearedList({
  companyCode,
  companyName,
  branchCode,
  branchName,
  banks,
  onExit,
  onSwitchCancel,
}: Props) {
  const [chequeDateFilter, setChequeDateFilter] = useState(getTodayDmy)
  const [bankCode, setBankCode] = useState("ALL")
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<ClearedChequeItem[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [formError, setFormError] = useState<string | null>(null)
  const [dateError, setDateError] = useState(false)

  const fetchCleared = useCallback(async () => {
    const cleanDate = chequeDateFilter.trim()
    if (cleanDate && !isValidMonthOrDmy(cleanDate)) {
      setDateError(true)
      setFormError("รูปแบบวันที่เช็คไม่ถูกต้อง กรุณาระบุ วว/ดด/ปป หรือ ดด/ปป เช่น 14/12/26 หรือ 12/26")
      return
    }
    setDateError(false)
    setFormError(null)
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (bankCode !== "ALL") qs.set("bank_code", bankCode)
      if (cleanDate) qs.set("cheque_date", cleanDate)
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
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, bankCode, chequeDateFilter, search])

  useEffect(() => {
    setPage(1)
  }, [companyCode, branchCode])

  useEffect(() => {
    const t = setTimeout(() => fetchCleared(), 180)
    return () => clearTimeout(t)
  }, [fetchCleared])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )

  const handleExport = useCallback(() => {
    if (items.length === 0) return
    downloadClearedCsv(
      items,
      companyCode === "ALL" ? "ทั้งหมด" : `${companyCode} — ${companyName}`,
      branchCode === "ALL" ? "ทั้งหมด" : `${branchCode} — ${branchName}`,
      chequeDateFilter.trim(),
      totalAmount
    )
  }, [items, companyCode, companyName, branchCode, branchName, chequeDateFilter, totalAmount])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        fetchCleared()
      } else if (e.key === "F3") {
        e.preventDefault()
        onExit()
      } else if (e.key === "F5") {
        e.preventDefault()
        onSwitchCancel()
      } else if (e.key === "F12") {
        e.preventDefault()
        setSearch("")
        setBankCode("ALL")
        setChequeDateFilter(getTodayDmy())
        setDateError(false)
        setFormError(null)
        setPage(1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [fetchCleared, onExit, onSwitchCancel])

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Filter Bar */}
      <div className="shrink-0 mx-3 mt-2.5 bg-white rounded-lg border border-slate-200 shadow-sm px-3.5 py-2 space-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label className="text-slate-700 font-semibold whitespace-nowrap">
              วันที่เช็ค / เดือน-ปี:
            </label>
            <div className="w-36">
              <AS400DatePicker
                value={chequeDateFilter}
                onChange={(v) => {
                  setChequeDateFilter(v)
                  setDateError(false)
                  setFormError(null)
                  setPage(1)
                }}
                placeholder="วว/ดด/ปป หรือ ดด/ปป"
                inputClassName={cn(
                  "h-7 text-xs bg-white border-slate-300",
                  dateError &&
                    "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
                )}
              />
            </div>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              (กรองตามเดือน/ปีของวันที่เช็ค)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">ธนาคาร:</label>
            <select
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs max-w-[220px]"
            >
              <option value="ALL">ทั้งหมด</option>
              {banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="ค้นหาเลขเช็ค, ใบสำคัญตัดบัญชี, ลูกค้า..."
                className="h-7 pl-7 text-xs bg-white border-slate-300"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1"
              onClick={fetchCleared}
              disabled={loading}
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              แสดงผล (F1)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              onClick={handleExport}
              disabled={items.length === 0}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              ส่งออก Excel
            </Button>
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-11 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่เช็ค</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ธนาคาร</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">เลขที่เช็ค</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">เลขที่ใบสำคัญ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่ใบสำคัญ</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า</TableHead>
                <TableHead className="w-36 font-bold text-slate-700">เลขตัวถัง</TableHead>
                <TableHead className="w-28 text-right font-bold text-slate-700">จำนวนเงิน</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">เลขที่ใบสำคัญตัดบัญชี</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่ตัดบัญชี</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดรายการเช็คที่ตัดบัญชีแล้ว...
                  </TableCell>
                </TableRow>
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-slate-400">
                    ไม่พบรายการเช็คที่ตัดบัญชีแล้วตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((it, idx) => (
                  <TableRow
                    key={getClearedKey(it)}
                    className="border-b border-slate-100 hover:bg-blue-50/50"
                  >
                    <TableCell className="text-center font-mono text-slate-500">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </TableCell>
                    <TableCell className="text-center font-mono">{it.cheque_date || "-"}</TableCell>
                    <TableCell className="text-center">
                      <span className="font-mono font-semibold">{it.bank_code || "-"}</span>
                      {it.bank_name && it.bank_name !== it.bank_code ? (
                        <span className="text-[11px] text-slate-500 ml-1">({it.bank_name})</span>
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
                  </TableRow>
                ))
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
              ทั้งหมด <strong className="text-slate-900 font-mono">{items.length}</strong> ฉบับ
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

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-100">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1"
            onClick={() => {
              setSearch("")
              setBankCode("ALL")
              setChequeDateFilter(getTodayDmy())
              setDateError(false)
              setFormError(null)
              setPage(1)
            }}
          >
            ล้างตัวกรอง (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs gap-1 border-rose-300 text-rose-700 hover:bg-rose-50"
            onClick={onSwitchCancel}
          >
            ไปหน้ายกเลิกการตัดบัญชี (F5)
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
  )
}
