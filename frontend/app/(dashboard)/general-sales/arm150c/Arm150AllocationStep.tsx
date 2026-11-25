"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Check, RefreshCw, RotateCcw } from "lucide-react"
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
import { cn, formatCurrency } from "@/lib/utils"
import { Arm150SettlementLine } from "./types"

interface Arm150AllocationStepProps {
  isReadOnly: boolean
  isEditMode: boolean
  docNo: string
  docDate: string
  docGroup: string
  docAction: string
  companyCode: string
  branchCode: string
  branchName: string
  departmentCode: string
  customerCode: string
  customerName: string
  totalAmount: number
  allocatedAmount: number
  unallocatedAmount: number
  settlements: Arm150SettlementLine[]
  loadingSettlements: boolean
  formError?: string
  onBackToStep1: () => void
  onReloadSettlements: () => void
  onAutoAllocateSettlements: () => void
  onClearSettlements: () => void
  onUpdateSettlementAmount: (idx: number, val: number) => void
}

export function Arm150AllocationStep(props: Arm150AllocationStepProps) {
  const {
    isReadOnly,
    isEditMode,
    docNo,
    docDate,
    docGroup,
    docAction,
    companyCode,
    branchCode,
    branchName,
    departmentCode,
    customerCode,
    customerName,
    totalAmount,
    allocatedAmount,
    unallocatedAmount,
    settlements,
    loadingSettlements,
    formError,
    onBackToStep1,
    onReloadSettlements,
    onAutoAllocateSettlements,
    onClearSettlements,
    onUpdateSettlementAmount,
  } = props

  const isDebitNote = docGroup === "13"
  const [selectedIdx, setSelectedIdx] = useState<number>(0)
  const [adjustInputStr, setAdjustInputStr] = useState<string>("")
  const [stepError, setStepError] = useState<string>("")

  const safeIdx = settlements.length > 0 ? Math.min(selectedIdx, settlements.length - 1) : -1
  const selectedRow = safeIdx >= 0 ? settlements[safeIdx] : null

  const docTypeLabel = useMemo(() => {
    const code = `${docGroup}${docAction}`
    const g = isDebitNote ? "เพิ่มหนี้" : "ลดหนี้"
    const a = docAction === "1" ? "ปรับราคาขาย" : docAction === "3" ? "รับคืนสินค้า/รถ" : "ยกเลิกใบกำกับ"
    return `${code} — ${g}-${a}`
  }, [docGroup, docAction, isDebitNote])

  useEffect(() => {
    if (!selectedRow) {
      setAdjustInputStr("0.00")
      return
    }
    const suggested =
      selectedRow.allocated_amount > 0
        ? selectedRow.allocated_amount
        : isDebitNote
          ? Math.max(0, unallocatedAmount)
          : Math.max(0, Math.min(unallocatedAmount, selectedRow.open_balance))
    setAdjustInputStr(suggested.toFixed(2))
  }, [safeIdx, selectedRow?.invoice_no, selectedRow?.allocated_amount, unallocatedAmount, isDebitNote])

  const parsedInputAmt = Math.max(0, parseFloat(adjustInputStr.replace(/,/g, "")) || 0)

  const handleApplyToRow = (idx: number, customAmt?: number) => {
    if (isReadOnly) return
    setStepError("")
    const row = settlements[idx]
    if (!row) return
    const remainingBeforeThisRow = Math.max(0, Math.round((unallocatedAmount + (row.allocated_amount || 0)) * 100) / 100)
    if (remainingBeforeThisRow <= 0) {
      setStepError(
        isDebitNote
          ? "ยอดเงินใบเพิ่มหนี้ถูกจัดสรรครบถ้วนแล้ว หากต้องการเปลี่ยนกรุณากด [ยกเลิกเพิ่ม] ที่แถวเดิมก่อน"
          : "ยอดเงินใบลดหนี้ถูกตัดครบถ้วนแล้ว หากต้องการเปลี่ยนกรุณากด [ยกเลิกตัด] ที่แถวเดิมก่อน"
      )
      return
    }
    const maxForRow = isDebitNote ? remainingBeforeThisRow : Math.min(remainingBeforeThisRow, row.open_balance)
    const amt = customAmt !== undefined ? Math.min(customAmt, maxForRow) : maxForRow
    if (amt <= 0) {
      setStepError("กรุณาระบุจำนวนเงินมากกว่า 0.00")
      return
    }
    onUpdateSettlementAmount(idx, Math.round(amt * 100) / 100)
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-2 overflow-hidden">
      {/* แถบสรุปหัวเอกสารบรรทัดเดียว (เหมือน apm150 ภาพที่ 3) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 text-xs flex-wrap min-w-0">
          <div className="p-1 bg-rose-600/10 text-rose-600 rounded shrink-0">
            <RotateCcw className="w-3.5 h-3.5" />
          </div>
          <span className="font-bold text-slate-900 dark:text-slate-100 text-xs shrink-0">
            ใบลดหนี้/ใบเพิ่มหนี้
          </span>
          <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
          <Badge className={cn(
            "text-white font-mono text-[11px] h-5 px-2 shrink-0",
            isDebitNote ? "bg-amber-600 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-600"
          )}>
            {docTypeLabel}
          </Badge>
          <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
          <span className="text-slate-600 dark:text-slate-400 font-mono text-[11px] shrink-0">
            บริษัท <strong className="text-slate-800 dark:text-slate-200">{companyCode}</strong> ({branchCode} {branchName || "สำนักงานใหญ่"})
          </span>
          <span className="text-slate-300 dark:text-slate-700 shrink-0">|</span>
          <span className="text-purple-700 dark:text-purple-400 font-bold font-mono text-[11px] truncate">
            ลูกค้า: {customerCode || "-"} {customerName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] shrink-0">
          <button
            type="button"
            onClick={onBackToStep1}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
          >
            <Check className="w-3 h-3" />
            <span>1. ข้อมูลหัวเอกสาร</span>
          </button>
          <span className="text-slate-400 text-[10px]">→</span>
          <div className={cn(
            "flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-white shadow-xs",
            isDebitNote ? "bg-amber-600" : "bg-blue-600"
          )}>
            <span>{isDebitNote ? "2. ปรับเพิ่มหนี้ใบกำกับลูกหนี้" : "2. ตัดยอดใบกำกับลูกหนี้"}</span>
          </div>
        </div>
      </div>

      {(formError || stepError) && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>{formError || stepError}</span>
        </div>
      )}
      {/* ตารางรายการใบกำกับภาษีลูกหนี้ที่จะตัดยอด/เพิ่มหนี้ (Scroll เฉพาะตาราง) */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xs flex flex-col overflow-hidden">
        <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
            <span>{isDebitNote ? "รายการใบกำกับภาษีลูกหนี้ที่จะปรับเพิ่มหนี้" : "รายการใบกำกับภาษีลูกหนี้ที่จะตัดลดหนี้"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="text-[11px] font-mono bg-white dark:bg-slate-900">
              พบ {settlements.length} ใบกำกับ
            </Badge>
            {!isReadOnly && (
              <>
                <Button type="button" variant="outline" size="sm" onClick={onReloadSettlements} disabled={loadingSettlements} className="h-6 px-2 text-[11px]">
                  <RefreshCw className={cn("w-3 h-3 mr-1", loadingSettlements && "animate-spin")} />
                  ดึงใบกำกับล่าสุด
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={onAutoAllocateSettlements} className="h-6 px-2 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50">
                  จัดสรรอัตโนมัติ
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={onClearSettlements} className="h-6 px-2 text-[11px]">
                  ล้างยอดจัดสรร
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10">
              <TableRow className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                <TableHead className="w-16 text-center py-1.5">ลำดับ</TableHead>
                <TableHead className="w-16 text-center py-1.5">แผนก</TableHead>
                <TableHead className="w-14 text-center py-1.5">ปี</TableHead>
                <TableHead className="w-40 py-1.5">เลขที่ใบกำกับภาษี</TableHead>
                <TableHead className="w-24 text-center py-1.5">วันที่</TableHead>
                <TableHead className="w-24 text-center py-1.5">ครบกำหนด</TableHead>
                <TableHead className="w-32 text-right py-1.5">ยอดตามใบกำกับ</TableHead>
                <TableHead className="w-32 text-right py-1.5">ยอดคงเหลือ</TableHead>
                <TableHead className="w-28 text-right py-1.5">{isDebitNote ? "จัดสรรเพิ่มหนี้" : "จัดสรรลดหนี้"}</TableHead>
                <TableHead className="w-28 text-center py-1.5">{isDebitNote ? "เลือกเพิ่ม" : "เลือกตัด"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800">
              {settlements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-10 text-slate-400">
                    ไม่พบใบกำกับภาษีตั้งหนี้คงค้างของลูกค้ารายนี้ (หากไม่จัดสรร ระบบจะบันทึกตั้งพักไว้กับเอกสารใบนี้โดยอัตโนมัติ)
                  </TableCell>
                </TableRow>
              ) : (
                settlements.map((s, idx) => {
                  const isSelected = idx === safeIdx
                  const hasAlloc = (s.allocated_amount || 0) > 0
                  return (
                    <TableRow
                      key={`${s.invoice_year}-${s.invoice_doc_code}-${s.invoice_no}-${s.invoice_seq}-${idx}`}
                      onClick={() => setSelectedIdx(idx)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected
                          ? "bg-blue-600 text-white hover:bg-blue-600"
                          : hasAlloc
                            ? "bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-50"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      )}
                    >
                      <TableCell className="text-center font-mono py-1.5">{String(idx + 1).padStart(4, "0")}</TableCell>
                      <TableCell className="text-center font-mono py-1.5">{s.department_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono py-1.5">{String(s.invoice_year).slice(-2)}</TableCell>
                      <TableCell className={cn("font-mono font-bold py-1.5", !isSelected && "text-blue-700 dark:text-blue-400")}>
                        {s.invoice_no}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1.5">{s.invoice_date}</TableCell>
                      <TableCell className="text-center font-mono py-1.5">{s.due_date || "-"}</TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1.5">{formatCurrency(s.invoice_amount)}</TableCell>
                      <TableCell className="text-right font-mono font-bold py-1.5">{formatCurrency(s.open_balance)}</TableCell>
                      <TableCell className={cn("text-right font-mono font-bold py-1.5", !isSelected && hasAlloc && "text-emerald-700")}>
                        {hasAlloc ? formatCurrency(s.allocated_amount) : "-"}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        {!isReadOnly && (
                          hasAlloc ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                onUpdateSettlementAmount(idx, 0)
                              }}
                              className={cn(
                                "h-5 px-2 text-[10px] font-semibold",
                                isSelected
                                  ? "bg-rose-500 text-white border-rose-400 hover:bg-rose-600"
                                  : "text-rose-600 border-rose-300 hover:bg-rose-50"
                              )}
                            >
                              {isDebitNote ? "ยกเลิกเพิ่ม" : "ยกเลิกตัด"}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              disabled={!isDebitNote && s.open_balance <= 0}
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedIdx(idx)
                                handleApplyToRow(idx)
                              }}
                              className={cn(
                                "h-5 px-2 text-[10px] font-semibold",
                                isSelected
                                  ? "bg-white text-blue-700 hover:bg-blue-50"
                                  : unallocatedAmount <= 0
                                    ? "bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-200"
                                    : isDebitNote
                                      ? "bg-amber-600 hover:bg-amber-700 text-white"
                                      : "bg-blue-600 hover:bg-blue-700 text-white"
                              )}
                            >
                              {isDebitNote ? "+ เพิ่มหนี้" : "ตัดยอด"}
                            </Button>
                          )
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* กล่องจัดสรรยอดด้านล่างตาราง (เหมือน apm150 ภาพที่ 3) */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-2 shadow-2xs shrink-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 text-[11px]">
          <div className="bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-500">เลขที่เอกสาร:</span>
            <strong className={cn("font-mono font-bold", isEditMode ? "text-red-700" : "text-blue-600")}>
              {docNo ? `#${docNo}` : "(สร้างอัตโนมัติ)"}
            </strong>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-500">วันที่:</span>
            <strong className="font-mono font-bold text-slate-800 dark:text-slate-200">{docDate}</strong>
          </div>
          <div className="bg-amber-50/60 dark:bg-amber-950/20 px-2.5 py-1 rounded border border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
            <span className="text-amber-800 dark:text-amber-300 font-semibold">{isDebitNote ? "ยอดเพิ่มหนี้รวม:" : "ยอดลดหนี้รวม:"}</span>
            <strong className="font-mono font-bold text-amber-700 dark:text-amber-300">{formatCurrency(totalAmount)} บาท</strong>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-500">ลำดับ/แผนก:</span>
            <strong className="font-mono font-bold text-slate-800 dark:text-slate-200">
              #{safeIdx >= 0 ? safeIdx + 1 : 0} | {branchCode} / {departmentCode}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[150px_150px_1fr] gap-x-3 gap-y-1.5 items-center">
          <span className="text-left md:text-right font-semibold text-slate-700 dark:text-slate-300">อ้างอิงลำดับที่:</span>
          <Input
            type="number"
            min={1}
            max={Math.max(1, settlements.length)}
            disabled={isReadOnly || settlements.length === 0}
            value={safeIdx >= 0 ? safeIdx + 1 : ""}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10)
              if (!isNaN(n) && n >= 1 && n <= settlements.length) setSelectedIdx(n - 1)
            }}
            className="h-7 text-xs text-center font-mono font-bold"
          />
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            {selectedRow ? (
              <>
                <span>
                  {isDebitNote ? "ยอดหนี้ก่อนเพิ่ม:" : "ยอดหนี้ก่อนตัด:"}{" "}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">{formatCurrency(selectedRow.open_balance)} บาท</strong>
                </span>
                <span>|</span>
                <span>
                  ใบกำกับที่เลือก:{" "}
                  <strong className="font-mono text-blue-700 dark:text-blue-400">{selectedRow.invoice_no}</strong>
                </span>
              </>
            ) : (
              <span>ยังไม่ได้เลือกใบกำกับภาษี</span>
            )}
          </div>

          <span className="text-left md:text-right font-semibold text-slate-700 dark:text-slate-300">
            {isDebitNote ? "จำนวนเงินเพิ่มหนี้:" : "จำนวนเงินตัดหนี้:"}
          </span>
          <Input
            disabled={isReadOnly || !selectedRow}
            value={adjustInputStr}
            onChange={(e) => setAdjustInputStr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && selectedRow) {
                e.preventDefault()
                handleApplyToRow(safeIdx, parsedInputAmt)
              }
            }}
            className={cn(
              "h-7 text-xs text-right font-mono font-bold border-blue-400 bg-blue-50/40",
              isDebitNote ? "text-amber-700" : "text-blue-700"
            )}
          />
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {!isReadOnly && selectedRow && (
              <Button
                type="button"
                size="sm"
                onClick={() => handleApplyToRow(safeIdx, parsedInputAmt)}
                className={cn(
                  "h-7 px-2.5 text-white text-[11px] font-semibold gap-1",
                  isDebitNote ? "bg-amber-600 hover:bg-amber-700" : "bg-blue-600 hover:bg-blue-700"
                )}
              >
                <Check className="w-3 h-3" />
                <span>{isDebitNote ? "เพิ่มหนี้ใบนี้ (Enter)" : "ตัดยอดใบนี้ (Enter)"}</span>
              </Button>
            )}
            {selectedRow && (
              <span className="text-slate-500 text-[11px]">
                {isDebitNote ? "ยอดหนี้ยกไปหลังเพิ่มหนี้:" : "ยอดหนี้ยกไปหลังตัด:"}{" "}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {formatCurrency(
                    isDebitNote
                      ? selectedRow.open_balance + (selectedRow.allocated_amount > 0 ? selectedRow.allocated_amount : parsedInputAmt)
                      : Math.max(0, selectedRow.open_balance - (selectedRow.allocated_amount > 0 ? selectedRow.allocated_amount : parsedInputAmt))
                  )}{" "}
                  บาท
                </strong>
              </span>
            )}
          </div>

          <span className="text-left md:text-right font-semibold text-slate-700 dark:text-slate-300">
            {isDebitNote ? "ยอดคงเหลือที่ต้องเพิ่มหนี้:" : "ยอดคงเหลือที่ต้องตัดหนี้:"}
          </span>
          <div
            className={cn(
              "h-7 px-2.5 flex items-center justify-end rounded font-mono font-bold text-xs border",
              unallocatedAmount <= 0.009
                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                : "bg-amber-50 text-amber-700 border-amber-300"
            )}
          >
            <span>{formatCurrency(unallocatedAmount)}</span>
            <span className="ml-1 text-[10px] font-normal text-slate-500">บาท</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {unallocatedAmount <= 0.009 ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1 text-[11px] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>จัดสรรครบถ้วน 100% พร้อมบันทึกเอกสาร</span>
              </span>
            ) : (
              <span className="text-amber-700 font-bold flex items-center gap-1 text-[11px] bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  {isDebitNote
                    ? `ยังมียอดคงเหลือที่ยังไม่ได้เพิ่มหนี้อีก ${formatCurrency(unallocatedAmount)} บาท`
                    : `ยังมียอดคงเหลือที่ยังไม่ได้ตัดอีก ${formatCurrency(unallocatedAmount)} บาท (หากไม่ตัดระบบจะตั้งพักไว้ให้อัตโนมัติ)`}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
