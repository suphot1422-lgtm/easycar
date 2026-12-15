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
import { formatGlAccountCode } from "../_shared/glUtils"
import { GlStatusBadge } from "../_shared/GlStatusBadge"
import { Glp120RuleRow } from "./types"

interface Glp120PreviewTableProps {
  rows: Glp120RuleRow[]
  totalFiltered: number
  loading: boolean
  page: number
  totalPages: number
  pageSize: number
  onPageChange: (p: number) => void
}

export function Glp120PreviewTable({
  rows,
  totalFiltered,
  loading,
  page,
  totalPages,
  pageSize,
  onPageChange,
}: Glp120PreviewTableProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col border border-border rounded-lg overflow-hidden bg-card shadow-xs">
        <Table containerClassName="flex-1 min-h-0 overflow-auto">
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] border-b border-slate-200 dark:border-slate-700 font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="w-20 text-center whitespace-nowrap">สถานะ</TableHead>
              <TableHead className="w-16 text-center whitespace-nowrap">ลำดับ</TableHead>
              <TableHead className="w-20 text-center whitespace-nowrap">ประเภท</TableHead>
              <TableHead className="w-36 whitespace-nowrap">รหัสสินค้าตั้งแต่</TableHead>
              <TableHead className="w-36 whitespace-nowrap">ถึงสินค้า</TableHead>
              <TableHead className="min-w-[180px] whitespace-nowrap">บัญชีเดบิต</TableHead>
              <TableHead className="min-w-[180px] whitespace-nowrap">บัญชีเครดิต</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-emerald-600" />
                  กำลังตรวจสอบข้อมูลเชื่อมโยงสินค้าคงเหลือ...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบเงื่อนไขการเชื่อมโยงสินค้าคงเหลือกับผังบัญชี
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r, idx) => {
                const rowNum = (page - 1) * pageSize + idx + 1
                const drCode = formatGlAccountCode(r.account1_code || "") || "-"
                const crCode = formatGlAccountCode(r.account2_code || "") || "-"
                return (
                  <TableRow
                    key={`${r.item_type || ""}-${r.level_no ?? idx}-${idx}`}
                    className="h-8 text-xs border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <TableCell className="text-center font-mono text-slate-400 py-1">
                      {rowNum}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <GlStatusBadge status={r.status} statusText={r.status_text} />
                    </TableCell>
                    <TableCell className="text-center font-mono py-1">
                      {r.level_no ?? "-"}
                    </TableCell>
                    <TableCell className="text-center font-mono font-semibold py-1">
                      {r.item_type || "-"}
                    </TableCell>
                    <TableCell className="font-mono py-1 whitespace-nowrap">
                      {r.from_item || "-"}
                    </TableCell>
                    <TableCell className="font-mono py-1 whitespace-nowrap">
                      {r.to_item || "-"}
                    </TableCell>
                    <TableCell className="py-1">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {drCode}
                      </span>
                      {r.account1_name && (
                        <span className="ml-1.5 text-muted-foreground">{r.account1_name}</span>
                      )}
                    </TableCell>
                    <TableCell className="py-1">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {crCode}
                      </span>
                      {r.account2_name && (
                        <span className="ml-1.5 text-muted-foreground">{r.account2_name}</span>
                      )}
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
