"use client"

import React, { useCallback, useEffect, useState } from "react"
import { AlertCircle, CalendarRange, CheckCircle2, Loader2, RefreshCw, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { cn } from "@/lib/utils"
import { CompanyOption, extractApiError } from "../_shared/glUtils"
import {
  GlPeriodDateRow,
  GlPeriodDatesResponse,
  isValidDmyDate,
} from "./types"

interface Glm150PeriodDatesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companies: CompanyOption[]
  companyCode: string
  year: string
  onSaved: (message: string) => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const LOCKED_CLS =
  "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800/60 opacity-100 disabled:opacity-100 disabled:text-red-700 dark:disabled:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

function createEmptyPeriods(): GlPeriodDateRow[] {
  return Array.from({ length: 12 }, (_, idx) => ({
    period: idx + 1,
    start_date: "",
    end_date: "",
  }))
}

export function Glm150PeriodDatesModal({
  open,
  onOpenChange,
  companies,
  companyCode,
  year,
  onSaved,
}: Glm150PeriodDatesModalProps) {
  const [status, setStatus] = useState("A")
  const [periods, setPeriods] = useState<GlPeriodDateRow[]>(createEmptyPeriods)
  const [exists, setExists] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidCell, setInvalidCell] = useState<string | null>(null)

  const companyName =
    companies.find((c) => c.code === companyCode)?.name || ""

  const loadPeriodDates = useCallback(async () => {
    if (!companyCode || !year) return
    setLoading(true)
    setFormError(null)
    setInvalidCell(null)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        year,
      })
      const res = await fetch(`/api/v1/gl/period-dates?${qs.toString()}`)
      const data: GlPeriodDatesResponse = await res.json().catch(() => ({
        company_code: companyCode,
        year,
        status: "A",
        status_text: "ปกติ",
        exists: false,
        periods: createEmptyPeriods(),
      }))
      if (!res.ok) {
        throw new Error(extractApiError(data, "ไม่สามารถโหลดข้อมูลวันที่งวดบัญชีได้"))
      }

      setStatus((data.status || "A").trim().toUpperCase() === "I" ? "I" : "A")
      setExists(Boolean(data.exists))

      const mapByPeriod = new Map<number, GlPeriodDateRow>()
      for (const row of data.periods || []) {
        mapByPeriod.set(Number(row.period), row)
      }
      setPeriods(
        Array.from({ length: 12 }, (_, idx) => {
          const p = idx + 1
          const found = mapByPeriod.get(p)
          return {
            period: p,
            start_date: (found?.start_date || "").trim(),
            end_date: (found?.end_date || "").trim(),
          }
        })
      )
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถโหลดข้อมูลวันที่งวดบัญชีได้"))
      setPeriods(createEmptyPeriods())
    } finally {
      setLoading(false)
    }
  }, [companyCode, year])

  useEffect(() => {
    if (!open) return
    loadPeriodDates()
  }, [open, loadPeriodDates])

  const updateDate = (idx: number, field: "start_date" | "end_date", val: string) => {
    const cleaned = val.replace(/[^0-9/]/g, "").slice(0, 8)
    setPeriods((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: cleaned } : row))
    )
    setFormError(null)
    const cellKey = `${idx + 1}-${field}`
    if (invalidCell === cellKey) setInvalidCell(null)
  }

  const handleSubmit = useCallback(async () => {
    if (saving || loading) return
    const yrNum = parseInt(year.trim(), 10)
    if (!companyCode || !Number.isInteger(yrNum) || yrNum <= 0) {
      setFormError("กรุณาเลือกบริษัทและปีบัญชีให้ถูกต้อง")
      return
    }

    for (const row of periods) {
      const s = row.start_date.trim()
      const e = row.end_date.trim()
      if (s && !isValidDmyDate(s)) {
        setInvalidCell(`${row.period}-start_date`)
        setFormError(
          `วันที่เริ่มต้นของงวดที่ ${row.period} ไม่ถูกต้อง กรุณากรอกรูปแบบ วว/ดด/ปป`
        )
        return
      }
      if (e && !isValidDmyDate(e)) {
        setInvalidCell(`${row.period}-end_date`)
        setFormError(
          `วันที่สิ้นสุดของงวดที่ ${row.period} ไม่ถูกต้อง กรุณากรอกรูปแบบ วว/ดด/ปป`
        )
        return
      }
    }

    setSaving(true)
    setFormError(null)
    setInvalidCell(null)
    try {
      const res = await fetch("/api/v1/gl/period-dates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          year: yrNum,
          status,
          periods: periods.map((r) => ({
            period: r.period,
            start_date: r.start_date.trim(),
            end_date: r.end_date.trim(),
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(extractApiError(data, "ไม่สามารถบันทึกวันที่งวดบัญชีได้"))
        return
      }
      onOpenChange(false)
      onSaved(`บันทึกวันที่งวดบัญชีทั้ง 12 งวด สำหรับปี 20${year.padStart(2, "0")} เรียบร้อยแล้ว`)
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกวันที่งวดบัญชีได้"))
    } finally {
      setSaving(false)
    }
  }, [saving, loading, companyCode, year, status, periods, onOpenChange, onSaved])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (!saving) onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, saving, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        showClose={false}
        className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
      >
        <DialogHeader className="shrink-0 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                กำหนดวันที่งวดบัญชี (12 งวด)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                ระบุวันที่เริ่มต้นและวันที่สิ้นสุดของแต่ละงวดบัญชี รูปแบบ วว/ดด/ปป
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSubmit()
          }}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-3">
            {formError && (
              <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 px-3.5 py-2.5 text-xs">
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>บริษัท</label>
                <Input
                  value={companyName ? `${companyCode} — ${companyName}` : companyCode}
                  disabled
                  className={cn("h-7 flex-1 min-w-0 text-xs", LOCKED_CLS)}
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={LBL}>ปีบัญชี</label>
                <Input
                  value={`ปี 20${year.padStart(2, "0")}${!exists && !loading ? " (ใหม่)" : ""}`}
                  disabled
                  className={cn("h-7 flex-1 min-w-0 text-xs font-mono text-center", LOCKED_CLS)}
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={LBL}>สถานะ</label>
                <select
                  value={status}
                  disabled={saving || loading}
                  onChange={(e) => {
                    setStatus(e.target.value)
                    setFormError(null)
                  }}
                  className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                >
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                กำลังโหลดข้อมูลวันที่งวดบัญชี...
              </div>
            ) : (
              <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden">
                <Table className="w-full text-xs border-collapse">
                  <TableHeader className="bg-slate-100 dark:bg-slate-800">
                    <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                      <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                        งวดบัญชี
                      </TableHead>
                      <TableHead className="text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                        วันที่เริ่มต้น
                      </TableHead>
                      <TableHead className="text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                        วันที่สิ้นสุด
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {periods.map((row, idx) => {
                      const startErr = invalidCell === `${row.period}-start_date`
                      const endErr = invalidCell === `${row.period}-end_date`
                      return (
                        <TableRow
                          key={row.period}
                          className="border-b border-slate-100 dark:border-slate-800/70"
                        >
                          <TableCell className="py-1 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                            งวด {row.period}
                          </TableCell>
                          <TableCell className="p-1">
                            <Input
                              value={row.start_date}
                              maxLength={8}
                              disabled={saving}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => updateDate(idx, "start_date", e.target.value)}
                              className={cn(
                                "h-7 text-xs font-mono text-center",
                                startErr && ERR_CLS
                              )}
                            />
                          </TableCell>
                          <TableCell className="p-1">
                            <Input
                              value={row.end_date}
                              maxLength={8}
                              disabled={saving}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => updateDate(idx, "end_date", e.target.value)}
                              className={cn(
                                "h-7 text-xs font-mono text-center",
                                endErr && ERR_CLS
                              )}
                            />
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-row items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              กด Enter เพื่อบันทึก · กด F12 หรือ Esc เพื่อยกเลิก
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={saving}
                onClick={() => onOpenChange(false)}
              >
                <X className="w-3.5 h-3.5" />
                ยกเลิก (F12)
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                disabled={saving || loading}
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                บันทึกวันที่งวดบัญชี
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
