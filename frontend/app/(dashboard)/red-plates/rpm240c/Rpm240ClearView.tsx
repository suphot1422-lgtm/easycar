"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  RefreshCw,
  Search,
  ShieldCheck,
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
  BranchOption,
  ClearChequeResponse,
  getPendingKey,
  isValidDmyDate,
  LookupOption,
  PendingChequeItem,
} from "./types"

const PAGE_SIZE = 10

interface Props {
  companyCode: string
  branchCode: string
  companies: LookupOption[]
  branches: BranchOption[]
  banks: LookupOption[]
  onChangeCompany: (code: string) => void
  onChangeBranch: (code: string) => void
  onBack: () => void
  onSaved: (message: string) => void
}

export function Rpm240ClearView({
  companyCode,
  branchCode,
  companies,
  branches,
  banks,
  onChangeCompany,
  onChangeBranch,
  onBack,
  onSaved,
}: Props) {
  const [clearDate, setClearDate] = useState(getTodayDmy)
  const [bankCode, setBankCode] = useState("ALL")
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<PendingChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [page, setPage] = useState(1)

  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({})
  const [step, setStep] = useState<"select" | "preview">("select")

  const [formError, setFormError] = useState<string | null>(null)
  const [clearDateError, setClearDateError] = useState(false)

  const fetchPending = useCallback(async () => {
    setLoading(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (bankCode !== "ALL") qs.set("bank_code", bankCode)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`${RED_API_BASE}/rpm240c/pending?${qs.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        throw new Error(err?.detail || "ไม่สามารถโหลดรายการเช็ครอหักบัญชีได้")
      }
      const data = await res.json()
      const nextItems: PendingChequeItem[] = Array.isArray(data.items) ? data.items : []
      setItems(nextItems)
      setSelectedKeys((prev) => {
        const valid = new Set(nextItems.map(getPendingKey))
        const filtered: Record<string, boolean> = {}
        Object.keys(prev).forEach((k) => {
          if (prev[k] && valid.has(k)) filtered[k] = true
        })
        return filtered
      })
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, bankCode, search])

  useEffect(() => {
    setStep("select")
    setPage(1)
  }, [companyCode, branchCode])

  useEffect(() => {
    const t = setTimeout(() => fetchPending(), 150)
    return () => clearTimeout(t)
  }, [fetchPending])

  const selectedItems = useMemo(
    () => items.filter((it) => selectedKeys[getPendingKey(it)]),
    [items, selectedKeys]
  )
  const selectedTotal = useMemo(
    () => selectedItems.reduce((acc, it) => acc + (Number(it.amount) || 0), 0),
    [selectedItems]
  )
  const listTotal = useMemo(
    () => items.reduce((acc, it) => acc + (Number(it.amount) || 0), 0),
    [items]
  )
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const pagedItems = useMemo(
    () => items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [items, page]
  )
  const allSelected = items.length > 0 && selectedItems.length === items.length

  const selectAll = () => {
    setFormError(null)
    const next: Record<string, boolean> = {}
    items.forEach((it) => {
      next[getPendingKey(it)] = true
    })
    setSelectedKeys(next)
  }

  const clearSelection = () => {
    setFormError(null)
    setSelectedKeys({})
  }

  const toggleRow = (it: PendingChequeItem) => {
    setFormError(null)
    const key = getPendingKey(it)
    setSelectedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleEnterPreview = useCallback(() => {
    setFormError(null)
    setClearDateError(false)
    if (!clearDate.trim() || !isValidDmyDate(clearDate)) {
      setClearDateError(true)
      setFormError("วันที่หักบัญชีไม่ถูกต้อง กรุณาระบุในรูปแบบ วว/ดด/ปป")
      return
    }
    if (selectedItems.length === 0) {
      setFormError("กรุณาเลือกเช็คที่ต้องการตัดบัญชีอย่างน้อย 1 รายการ")
      return
    }
    setStep("preview")
  }, [clearDate, selectedItems.length])

  const handleConfirmClear = useCallback(async () => {
    if (submitting) return
    setFormError(null)
    if (!clearDate.trim() || !isValidDmyDate(clearDate)) {
      setClearDateError(true)
      setFormError("วันที่หักบัญชีไม่ถูกต้อง กรุณาระบุในรูปแบบ วว/ดด/ปป")
      return
    }
    if (selectedItems.length === 0) {
      setFormError("กรุณาเลือกเช็คที่ต้องการตัดบัญชีอย่างน้อย 1 รายการ")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch(`${RED_API_BASE}/rpm240c/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clear_date: clearDate.trim(),
          items: selectedItems.map((it) => ({
            yar: it.yar,
            company_code: it.company_code,
            branch_code: it.branch_code,
            doc_code: it.doc_code,
            doc_no_num: it.doc_no_num,
            doc_no: it.doc_no,
            seq_no: it.seq_no,
            cheque_date_num: it.cheque_date_num,
            bank_code: it.bank_code,
            cheque_no: it.cheque_no,
            nty_code: it.nty_code,
            customer_code: it.customer_code,
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.detail || "บันทึกตัดเช็คหักบัญชีธนาคารไม่สำเร็จ")
      }
      const resData = data as ClearChequeResponse
      const glList = Array.isArray(resData.gl_doc_nos) ? resData.gl_doc_nos.filter(Boolean) : []
      const glSuffix = glList.length > 0 ? ` (เลขที่ใบสำคัญตัดบัญชี: ${glList.join(", ")})` : ""
      const msg =
        (resData.message ||
          `บันทึกตัดเช็คหักบัญชีจำนวน ${resData.cleared_count} ฉบับ ยอดรวม ${fmtThaiMoney(
            resData.total_amount
          )} บาท เรียบร้อยแล้ว`) + glSuffix
      setSelectedKeys({})
      setStep("select")
      onSaved(msg)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการบันทึกตัดบัญชี")
    } finally {
      setSubmitting(false)
    }
  }, [submitting, clearDate, selectedItems, onSaved])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (step === "select") handleEnterPreview()
        else handleConfirmClear()
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (step === "preview") {
          setStep("select")
          setFormError(null)
        } else {
          onBack()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, handleEnterPreview, handleConfirmClear, onBack])

  const lockedInputCls =
    step === "preview"
      ? "text-red-700 dark:text-red-300 font-bold bg-slate-50 dark:bg-slate-800/70 [&:disabled]:[-webkit-text-fill-color:currentColor] [&:disabled]:opacity-100"
      : ""

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Clean White Header + Inline Horizontal Form (h-7) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 space-y-2 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 leading-tight">
              บันทึกตัดเช็คหักบัญชีธนาคาร ตามเลขที่เช็ค
            </h2>
            <p className="text-[11px] text-slate-500">
              ระบุวันที่หักบัญชีและเลือกรายการเช็ครอหักบัญชี ระบบจะออกใบสำคัญลงบัญชีและกลับหน้ารายการให้อัตโนมัติ
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท:</label>
            <select
              value={companyCode}
              disabled={step === "preview"}
              onChange={(e) => onChangeCompany(e.target.value)}
              className={cn(
                "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs",
                lockedInputCls
              )}
            >
              <option value="ALL">ทั้งหมด</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา:</label>
            <select
              value={branchCode}
              disabled={step === "preview"}
              onChange={(e) => onChangeBranch(e.target.value)}
              className={cn(
                "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs",
                lockedInputCls
              )}
            >
              <option value="ALL">ทั้งหมด</option>
              {branches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-700 shrink-0 whitespace-nowrap">
              วันที่หักบัญชี <span className="text-rose-600">*</span>:
            </label>
            <div className="flex-1 min-w-[100px]">
              <AS400DatePicker
                value={clearDate}
                disabled={step === "preview"}
                onChange={(v) => {
                  setClearDate(v)
                  setClearDateError(false)
                  setFormError(null)
                }}
                placeholder="วว/ดด/ปป"
                inputClassName={cn(
                  "h-7 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700",
                  lockedInputCls,
                  clearDateError &&
                    "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 ring-1 ring-rose-300 text-rose-700 dark:text-rose-300"
                )}
              />
            </div>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ธนาคาร:</label>
            <select
              value={bankCode}
              disabled={step === "preview"}
              onChange={(e) => {
                setBankCode(e.target.value)
                setPage(1)
              }}
              className={cn(
                "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs",
                lockedInputCls
              )}
            >
              <option value="ALL">ทั้งหมด</option>
              {banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                disabled={step === "preview"}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="เลขเช็ค ใบสำคัญ ลูกค้า ตัวถัง..."
                className={cn(
                  "h-7 pl-7 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700",
                  lockedInputCls
                )}
              />
            </div>
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {step === "preview" && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                กรุณาตรวจสอบรายการเช็คและวันที่หักบัญชี ({clearDate}) แล้วกดปุ่ม
                &ldquo;ยืนยันบันทึกหักบัญชี (F1)&rdquo; เพื่อยืนยันการทำรายการ
              </span>
            </div>
            <span className="font-mono text-[11px] text-amber-800">
              เลือก {selectedItems.length} ฉบับ · ยอดรวม {fmtThaiMoney(selectedTotal)} บาท
            </span>
          </div>
        )}
      </div>

      {/* Table Area */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col gap-2">
        {step === "select" && items.length > 0 && (
          <div className="shrink-0 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs border-slate-300 dark:border-slate-700"
                disabled={allSelected}
                onClick={selectAll}
              >
                เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs border-slate-300 dark:border-slate-700"
                disabled={selectedItems.length === 0}
                onClick={clearSelection}
              >
                ยกเลิกการเลือก
              </Button>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              เลือกแล้ว <strong className="font-mono text-emerald-700 dark:text-emerald-400">{selectedItems.length}</strong> / {items.length} ฉบับ
            </span>
          </div>
        )}
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                {step === "select" && (
                  <TableHead className="w-12 text-center font-bold text-slate-700 dark:text-slate-200">
                    เลือก
                  </TableHead>
                )}
                <TableHead className="w-11 text-center font-bold text-slate-700">#</TableHead>
                <TableHead className="w-20 text-center font-bold text-slate-700">สถานะ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่เช็ค</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">ธนาคาร</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">เลขที่เช็ค</TableHead>
                <TableHead className="w-28 text-center font-bold text-slate-700">เลขที่ใบสำคัญ</TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700">วันที่ใบสำคัญ</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า</TableHead>
                <TableHead className="w-40 font-bold text-slate-700">เลขตัวถัง</TableHead>
                <TableHead className="w-28 text-right font-bold text-slate-700">จำนวนเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={step === "select" ? 11 : 10} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดรายการเช็ครอหักบัญชี...
                  </TableCell>
                </TableRow>
              ) : (step === "preview" ? selectedItems : pagedItems).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={step === "select" ? 11 : 10} className="h-32 text-center text-slate-400">
                    ไม่พบรายการเช็ครอหักบัญชีตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                (step === "preview" ? selectedItems : pagedItems).map((it, idx) => {
                  const key = getPendingKey(it)
                  const checked = !!selectedKeys[key]
                  const rowNum = step === "preview" ? idx + 1 : (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow
                      key={key}
                      onClick={() => step === "select" && toggleRow(it)}
                      className={cn(
                        "border-b border-slate-100",
                        step === "select" && "cursor-pointer hover:bg-blue-50/70",
                        step === "select" && checked && "bg-emerald-50/80",
                        step === "preview" && "bg-amber-50/30"
                      )}
                    >
                      {step === "select" && (
                        <TableCell className="text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="cursor-pointer"
                          />
                        </TableCell>
                      )}
                      <TableCell className="text-center font-mono text-slate-500">{rowNum}</TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-300"
                        >
                          ปกติ
                        </Badge>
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
          <div className="flex flex-wrap items-center gap-4">
            <span>
              รอหักบัญชีทั้งหมด <strong className="text-slate-900 font-mono">{items.length}</strong> ฉบับ
              {" "}(<strong className="font-mono text-slate-900">{fmtThaiMoney(listTotal)}</strong> บาท)
            </span>
            <span>
              เลือกแล้ว <strong className="font-mono text-emerald-700">{selectedItems.length}</strong> ฉบับ
              {" "}ยอดรวมที่เลือก <strong className="font-mono text-emerald-700 text-sm">{fmtThaiMoney(selectedTotal)}</strong> บาท
            </span>
          </div>
          {step === "select" && (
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
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <span className="text-[11px] text-slate-500">
            บันทึกบัญชีอัตโนมัติ: เดบิต เช็คจ่ายรอตัดบัญชี / เครดิต เงินฝากธนาคาร (แยกเลขที่ใบสำคัญรายฉบับ)
          </span>
          <div className="flex items-center gap-2">
            {step === "select" ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1 border-slate-300"
                  onClick={onBack}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  กลับหน้ารายการ (F12)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                  onClick={handleEnterPreview}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ตรวจสอบและยืนยัน (F1)
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  disabled={submitting}
                  onClick={() => {
                    setStep("select")
                    setFormError(null)
                  }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  กลับแก้ไขรายการ (F12)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                  disabled={submitting}
                  onClick={handleConfirmClear}
                >
                  {submitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  ยืนยันบันทึกหักบัญชี (F1)
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
