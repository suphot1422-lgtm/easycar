"use client"

import React, { useMemo, useState } from "react"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { CheckCircle2, FileText, RotateCcw, Search } from "lucide-react"
import { as400SortCompare, cn, formatCurrency } from "@/lib/utils"
import type { Apm320Mode, Apm320Record, CodeOption, LookupKind } from "./types"

interface Apm320LookupModalProps {
  open: boolean
  kind: LookupKind | null
  options: CodeOption[]
  selectedCode: string
  onSelect: (code: string) => void
  onClose: () => void
}

export function Apm320LookupModal({
  open,
  kind,
  options,
  selectedCode,
  onSelect,
  onClose,
}: Apm320LookupModalProps) {
  const [query, setQuery] = useState("")

  const title =
    kind === "company"
      ? "ค้นหารหัสบริษัท"
      : kind === "branch"
      ? "ค้นหารหัสสาขา"
      : "ค้นหารหัสแผนก"

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = kind === "department" ? [{ code: "ALL", name: "ทุกแผนก" }, ...options] : options
    const matched = q
      ? base.filter(
          (o) =>
            o.code.toLowerCase().includes(q) ||
            o.name.toLowerCase().includes(q)
        )
      : base
    return [...matched].sort((a, b) => {
      if (a.code === "ALL") return -1
      if (b.code === "ALL") return 1
      return as400SortCompare(a.code, b.code)
    })
  }, [kind, options, query])

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setQuery("")
          onClose()
        }
      }}
    >
      <DialogContent
        showClose={false}
        className="max-w-lg max-h-[85vh] flex flex-col overflow-hidden p-0 gap-0 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
      >
        <div className="shrink-0 bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between">
          <span className="text-sm font-bold">{title}</span>
          <span className="text-[11px] text-slate-300">คลิกเลือกรายการที่ต้องการ</span>
        </div>

        <div className="shrink-0 p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อเพื่อกรองทันที..."
              className="h-7 pl-8 text-xs bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-[220px] max-h-[380px]">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="w-24 text-xs font-bold py-1.5">รหัส</TableHead>
                <TableHead className="text-xs font-bold py-1.5">คำอธิบาย</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={2} className="h-28 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((opt) => (
                  <TableRow
                    key={opt.code}
                    onClick={() => {
                      onSelect(opt.code)
                      setQuery("")
                      onClose()
                    }}
                    className={cn(
                      "cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/70 h-8",
                      selectedCode === opt.code && "bg-rose-50 dark:bg-rose-950/40 font-semibold"
                    )}
                  >
                    <TableCell className="text-xs font-mono font-bold text-rose-700 dark:text-rose-400 py-1">
                      {opt.code === "ALL" ? "ทั้งหมด" : opt.code}
                    </TableCell>
                    <TableCell className="text-xs py-1">{opt.name}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="shrink-0 px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setQuery("")
              onClose()
            }}
            className="h-7 text-xs"
          >
            ปิด (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface Apm320ConfirmModalProps {
  open: boolean
  mode: Apm320Mode
  month: string
  period: number
  companyLabel: string
  branchLabel: string
  selectedRows: Apm320Record[]
  submitting: boolean
  onConfirm: () => void
  onClose: () => void
}

export function Apm320ConfirmModal({
  open,
  mode,
  month,
  period,
  companyLabel,
  branchLabel,
  selectedRows,
  submitting,
  onConfirm,
  onClose,
}: Apm320ConfirmModalProps) {
  const isCorrect = mode === "CORRECT"
  const totalBase = selectedRows.reduce((sum, r) => sum + (Number(r.base_amount) || 0), 0)
  const totalVat = selectedRows.reduce((sum, r) => sum + (Number(r.vat_amount) || 0), 0)
  const totalGrand = totalBase + totalVat

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !submitting) onClose()
      }}
    >
      <DialogContent
        showClose={false}
        className="max-w-4xl max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
      >
        <div
          className={cn(
            "shrink-0 px-4 py-2.5 text-white flex items-center justify-between",
            isCorrect ? "bg-amber-700" : "bg-slate-900"
          )}
        >
          <div className="flex items-center gap-2">
            {isCorrect ? (
              <RotateCcw className="w-4 h-4 text-amber-200" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-rose-400" />
            )}
            <span className="text-sm font-bold">
              {isCorrect
                ? "ยืนยันการถอนรายการใบกำกับภาษีซื้อออกจากงวดยื่น"
                : "ยืนยันการเลือกรายการใบกำกับภาษีซื้อเพื่อยื่น ภ.พ.30"}
            </span>
          </div>
          <span className="text-xs font-mono text-slate-200">
            เดือนภาษี {month} · งวด {period}
          </span>
        </div>

        <div className="shrink-0 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-slate-700 dark:text-slate-300">
            <span>
              <strong>บริษัท:</strong> {companyLabel}
            </span>
            <span>
              <strong>สาขา:</strong> {branchLabel}
            </span>
          </div>
          <div className="font-mono text-slate-700 dark:text-slate-200">
            จำนวนที่เลือก: <strong className="text-rose-600">{selectedRows.length}</strong> รายการ
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-[220px] max-h-[400px] p-3">
          <div className="rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-10 text-center text-xs font-bold py-1.5">#</TableHead>
                  <TableHead className="w-24 text-center text-xs font-bold py-1.5">วันที่ใบกำกับ</TableHead>
                  <TableHead className="text-xs font-bold py-1.5">เลขที่ใบกำกับภาษี</TableHead>
                  {isCorrect && (
                    <TableHead className="w-24 text-center text-xs font-bold py-1.5">เลขที่รันยื่น</TableHead>
                  )}
                  <TableHead className="text-xs font-bold py-1.5">รายละเอียด / ผู้จำหน่าย</TableHead>
                  <TableHead className="w-28 text-right text-xs font-bold py-1.5">มูลค่าฐานภาษี</TableHead>
                  <TableHead className="w-28 text-right text-xs font-bold py-1.5">ภาษีซื้อ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selectedRows.map((r, i) => (
                  <TableRow key={r.row_key} className="h-8 border-b border-slate-100 dark:border-slate-800">
                    <TableCell className="text-center text-xs font-mono text-slate-400 py-1">{i + 1}</TableCell>
                    <TableCell className="text-center text-xs font-mono py-1">{r.tax_date}</TableCell>
                    <TableCell className="text-xs font-mono font-bold text-red-700 dark:text-red-400 py-1">
                      {r.tax_invoice_no}
                    </TableCell>
                    {isCorrect && (
                      <TableCell className="text-center text-xs font-mono font-bold text-slate-700 dark:text-slate-200 py-1">
                        {r.gen_no > 0 ? r.gen_no : "-"}
                      </TableCell>
                    )}
                    <TableCell className="text-xs py-1">
                      <span className="font-medium">{r.description}</span>
                      <span className="text-slate-400 ml-1.5">({r.vendor_code})</span>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right py-1">
                      {formatCurrency(r.base_amount)}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right font-semibold text-rose-600 py-1">
                      {formatCurrency(r.vat_amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="shrink-0 px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span>
              ฐานภาษีรวม: <strong>฿{formatCurrency(totalBase)}</strong>
            </span>
            <span>
              ภาษีซื้อรวม: <strong className="text-rose-600">฿{formatCurrency(totalVat)}</strong>
            </span>
            <span>
              รวมทั้งสิ้น: <strong className="text-emerald-700 dark:text-emerald-400">฿{formatCurrency(totalGrand)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={onClose}
              className="h-7 text-xs"
            >
              ย้อนกลับ (F12)
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting || selectedRows.length === 0}
              onClick={onConfirm}
              className={cn(
                "h-7 text-xs text-white",
                isCorrect ? "bg-amber-600 hover:bg-amber-700" : "bg-rose-600 hover:bg-rose-700"
              )}
            >
              {submitting
                ? "กำลังบันทึก..."
                : isCorrect
                ? "ยืนยันถอนรายการ (F1)"
                : "ยืนยันบันทึกยื่นภาษี (F1)"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface Apm320DetailModalProps {
  open: boolean
  record: Apm320Record | null
  deptNameMap: Record<string, string>
  onClose: () => void
}

export function Apm320DetailModal({
  open,
  record,
  deptNameMap,
  onClose,
}: Apm320DetailModalProps) {
  const deptLabel = record
    ? `${record.dept_code} — ${deptNameMap[record.dept_code] || record.dept_code}`
    : "-"

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        showClose={false}
        className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-xs"
      >
        <div className="shrink-0 flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-rose-400" />
            <span className="font-bold text-sm">
              รายละเอียดใบกำกับภาษีซื้อ #{record?.tax_invoice_no}
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-300">
            {record?.vup === "Y" ? "เลือกยื่นแล้ว" : "ยังไม่เลือกยื่น"}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <span className="text-slate-500">เลขที่ใบกำกับภาษี:</span>{" "}
              <strong className="font-mono text-red-700 dark:text-red-400">{record?.tax_invoice_no}</strong>
            </div>
            <div>
              <span className="text-slate-500">วันที่ใบกำกับ:</span>{" "}
              <strong className="font-mono">{record?.tax_date}</strong>
            </div>
            <div>
              <span className="text-slate-500">แผนก:</span>{" "}
              <strong>{deptLabel}</strong>
            </div>
            <div>
              <span className="text-slate-500">เลขที่ใบสำคัญอ้างอิง:</span>{" "}
              <strong className="font-mono">{record?.ref_voucher_no || "-"}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">ผู้จำหน่าย:</span>{" "}
              <strong>{record?.vendor_code} — {record?.vendor_name}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">เลขประจำตัวผู้เสียภาษี:</span>{" "}
              <strong className="font-mono">{record?.tax_id || "-"}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">รายละเอียด:</span>{" "}
              <strong>{record?.description || "-"}</strong>
            </div>
            <div>
              <span className="text-slate-500">เลขที่รันยื่นภาษี:</span>{" "}
              <strong className="font-mono">{record && record.gen_no > 0 ? record.gen_no : "-"}</strong>
            </div>
            <div>
              <span className="text-slate-500">งวดที่ยื่น ภ.พ.30:</span>{" "}
              <strong className="font-mono">
                {record?.vat_period ? `${record.vat_period} (ครั้งที่ ${record.filing_period})` : "-"}
              </strong>
            </div>
            {record?.bill_inv_no && (
              <div className="sm:col-span-2 border-t border-slate-200 dark:border-slate-700 pt-1.5 mt-1">
                <span className="text-slate-500">อ้างอิงใบส่งของ / ใบกำกับเดิม:</span>{" "}
                <strong className="font-mono text-blue-700 dark:text-blue-400">
                  {record.bill_inv_no} ({record.bill_doc_code}-{String(record.bill_doc_no).padStart(6, "0")})
                </strong>
              </div>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-700 rounded p-3 bg-slate-50 dark:bg-slate-800/40 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">มูลค่าฐานภาษี:</span>
              <span className="font-mono font-semibold">฿{formatCurrency(record?.base_amount || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">ภาษีซื้อ ({record?.vat_pct || 0}%):</span>
              <span className="font-mono font-bold text-rose-600">฿{formatCurrency(record?.vat_amount || 0)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-1.5 font-bold">
              <span>ยอดรวมทั้งสิ้น:</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                ฿{formatCurrency(record?.total_amount || 0)}
              </span>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-4 py-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>
            ปิด (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
