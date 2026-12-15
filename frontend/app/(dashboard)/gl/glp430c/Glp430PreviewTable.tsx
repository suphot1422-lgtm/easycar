"use client"

import React from "react"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { formatGlAccountCode, formatGlPrefix } from "../_shared/glUtils"
import { Glp430AccountRow } from "./types"

interface Glp430PreviewTableProps {
  rows: Glp430AccountRow[]
  totalFiltered: number
  loading: boolean
  page: number
  totalPages: number
  pageSize: number
  onPageChange: (p: number) => void
}

export function Glp430PreviewTable({
  rows,
  totalFiltered,
  loading,
  page,
  totalPages,
  pageSize,
  onPageChange,
}: Glp430PreviewTableProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="w-28 text-center whitespace-nowrap">หน่วยงาน</TableHead>
              <TableHead className="w-36 whitespace-nowrap">รหัสบัญชี</TableHead>
              <TableHead className="min-w-[220px]">ชื่อบัญชี</TableHead>
              <TableHead className="w-40 text-right whitespace-nowrap">ยอดยกมาเดบิต (บาท)</TableHead>
              <TableHead className="w-40 text-right whitespace-nowrap">ยอดยกมาเครดิต (บาท)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-emerald-600" />
                  กำลังตรวจสอบยอดคงเหลือบัญชีงบดุล...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบรายการบัญชีงบดุลที่มีคงเหลือปลายปีสำหรับโอนยอดยกมา
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r, idx) => {
                const rowNum = (page - 1) * pageSize + idx + 1
                const codeText =
                  r.full_account_code ||
                  (r.account_code.includes("-")
                    ? r.account_code
                    : formatGlAccountCode(r.account_code)) ||
                  r.account_code
                const dr = r.debit_bf > 0 ? r.debit_bf : r.ending_balance > 0 ? r.ending_balance : 0
                const cr =
                  r.credit_bf > 0 ? r.credit_bf : r.ending_balance < 0 ? Math.abs(r.ending_balance) : 0
                return (
                  <TableRow
                    key={`${r.account_code}-${r.prefix_code || ""}-${idx}`}
                    className="h-8 text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <TableCell className="text-center font-mono text-slate-400 py-1">
                      {rowNum}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 py-1 whitespace-nowrap">
                      {formatGlPrefix(r.prefix_code || "") || r.prefix_code || "-"}
                    </TableCell>
                    <TableCell className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                      {codeText}
                    </TableCell>
                    <TableCell className="py-1 truncate max-w-[280px]">
                      {r.account_name || "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 py-1 whitespace-nowrap">
                      {dr > 0 ? formatCurrency(dr) : ""}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-blue-700 dark:text-blue-400 py-1 whitespace-nowrap">
                      {cr > 0 ? formatCurrency(cr) : ""}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 flex items-center justify-between text-xs text-muted-foreground pt-0.5">
        <span>
          แสดง {rows.length > 0 ? (page - 1) * pageSize + 1 : 0} -{" "}
          {Math.min(page * pageSize, totalFiltered)} จากทั้งหมด{" "}
          {totalFiltered.toLocaleString("en-US")} รายการ
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="h-7 px-2 text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="font-mono px-2">
            หน้า {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="h-7 px-2 text-xs"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
