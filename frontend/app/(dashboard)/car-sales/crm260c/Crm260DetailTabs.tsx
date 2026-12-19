"use client"

import { AlertCircle, CheckCircle2, AlertTriangle } from "lucide-react"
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
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { Crm260OrderDetail, LookupOption } from "./types"

interface Crm260DetailTabsProps {
  detail: Crm260OrderDetail
  rejectReasons: LookupOption[]
  approveCode: "Y" | "N"
  setApproveCode: (v: "Y" | "N") => void
  rejectReason: string
  setRejectReason: (v: string) => void
  note1: string
  setNote1: (v: string) => void
  formError: string | null
  clearError: () => void
}

export function Crm260DetailTabs({
  detail,
  rejectReasons,
  approveCode,
  setApproveCode,
  rejectReason,
  setRejectReason,
  note1,
  setNote1,
  formError,
  clearError,
}: Crm260DetailTabsProps) {
  const canEditApproval = detail.is_approvable

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 text-xs">
      <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 space-y-2 shadow-sm">
        <div className="font-bold text-slate-700 dark:text-slate-200 text-xs">
          1. ข้อมูลหัวเอกสารใบสั่งติดตั้งอุปกรณ์ตกแต่ง
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">เลขที่ใบสั่ง</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {detail.order_no}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">วันที่เอกสาร</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {detail.order_date_formatted || "-"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">บริษัท / สาขา</span>
            <span className="text-slate-800 dark:text-slate-200 truncate">
              {detail.company_code} {detail.company_name} / {detail.branch_code}{" "}
              {detail.branch_name}
            </span>
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <span className="text-slate-500 w-24 shrink-0">ผู้จำหน่าย/ติดตั้ง</span>
            <span className="text-slate-900 dark:text-slate-100 font-medium truncate">
              {detail.vendor_code_formatted
                ? `${detail.vendor_code_formatted} — ${detail.vendor_name}`
                : detail.vendor_name || "-"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">แผนก</span>
            <span className="text-slate-800 dark:text-slate-200 truncate">
              {detail.department_code
                ? `${detail.department_code} — ${detail.department_name || "-"}`
                : "-"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">เลขตัวถัง</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {detail.chassis_no || "-"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">รุ่น / แบบรถ</span>
            <span className="text-slate-800 dark:text-slate-200 truncate">
              {detail.model_name || detail.model_code || "-"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 w-24 shrink-0">สกุลเงิน</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {detail.currency_code} ({detail.currency_rate.toFixed(2)})
            </span>
          </div>
        </div>

        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-sm">
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
              <TableRow>
                <TableHead className="w-10 text-center py-1.5 px-2">#</TableHead>
                <TableHead className="py-1.5 px-2">รหัสอุปกรณ์</TableHead>
                <TableHead className="py-1.5 px-2">สี</TableHead>
                <TableHead className="py-1.5 px-2">ชื่ออุปกรณ์ตกแต่ง</TableHead>
                <TableHead className="text-right py-1.5 px-2">จำนวน #1</TableHead>
                <TableHead className="text-right py-1.5 px-2">จำนวน #2</TableHead>
                <TableHead className="text-right py-1.5 px-2">จำนวนเงิน</TableHead>
                <TableHead className="text-center py-1.5 px-2">คลัง</TableHead>
                <TableHead className="text-center py-1.5 px-2">ตรวจสต็อก</TableHead>
                <TableHead className="text-center py-1.5 px-2">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.items.map((it) => (
                <TableRow
                  key={it.seq}
                  className={cn(
                    "border-b border-slate-100 dark:border-slate-800",
                    it.status !== "A" && "bg-rose-50/40 text-rose-700"
                  )}
                >
                  <TableCell className="text-center py-1.5 px-2 font-mono">{it.seq}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono font-semibold">{it.item_code}</TableCell>
                  <TableCell className="py-1.5 px-2 font-mono">{it.color_code || "-"}</TableCell>
                  <TableCell className="py-1.5 px-2">{it.item_name}</TableCell>
                  <TableCell className="text-right py-1.5 px-2 font-mono">
                    {it.qty1.toLocaleString("th-TH")}
                  </TableCell>
                  <TableCell className="text-right py-1.5 px-2 font-mono">
                    {it.qty2.toLocaleString("th-TH")}
                  </TableCell>
                  <TableCell className="text-right py-1.5 px-2 font-mono font-semibold">
                    {formatCurrency(it.line_amount)}
                  </TableCell>
                  <TableCell className="text-center py-1.5 px-2 font-mono">
                    {it.warehouse_code || "-"}
                  </TableCell>
                  <TableCell className="text-center py-1.5 px-2">
                    {it.stock_ok ? (
                      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                        <CheckCircle2 className="w-3 h-3 mr-1" /> เพียงพอ
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">
                        <AlertTriangle className="w-3 h-3 mr-1" /> ไม่พอ/ไม่พบ
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-center py-1.5 px-2 font-mono">
                    {it.status === "A" ? "ปกติ" : "ยกเลิก"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-600 dark:text-slate-300 font-medium">
            จำนวนเงินตัวอักษร: ({thaiBahtText(detail.total_amount)})
          </span>
          <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400 font-mono">
            รวมเงินทั้งสิ้น: {formatCurrency(detail.total_amount)} บาท
          </div>
        </div>
      </div>

      <div className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 space-y-2 shadow-sm">
        <div className="font-bold text-slate-700 dark:text-slate-200">
          2. บันทึกผลการพิจารณาอนุมัติ
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-2 items-center">
          <div className="flex items-center gap-2">
            <label className="text-slate-600 dark:text-slate-300 font-semibold w-28 shrink-0">
              ผลการอนุมัติ
            </label>
            <select
              disabled={!canEditApproval}
              value={approveCode}
              onChange={(e) => {
                clearError()
                setApproveCode(e.target.value as "Y" | "N")
              }}
              className={cn(
                "h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs",
                !canEditApproval && "opacity-60 cursor-not-allowed bg-slate-100"
              )}
            >
              <option value="Y">อนุมัติการติดตั้ง</option>
              <option value="N">ไม่อนุมัติ</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 dark:text-slate-300 font-semibold w-28 shrink-0">
              เหตุผลไม่อนุมัติ
            </label>
            <select
              disabled={!canEditApproval || approveCode === "Y"}
              value={rejectReason}
              onChange={(e) => {
                clearError()
                setRejectReason(e.target.value)
              }}
              className={cn(
                "h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs",
                (!canEditApproval || approveCode === "Y") && "opacity-60 cursor-not-allowed bg-slate-100",
                formError && approveCode === "N" && !rejectReason && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300"
              )}
            >
              <option value="">-- เลือกเหตุผล --</option>
              {rejectReasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 dark:text-slate-300 font-semibold w-20 shrink-0">
              หมายเหตุ
            </label>
            <Input
              disabled={!canEditApproval}
              value={note1}
              onChange={(e) => setNote1(e.target.value)}
              placeholder="บันทึกเพิ่มเติม..."
              className="h-7 flex-1 text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
