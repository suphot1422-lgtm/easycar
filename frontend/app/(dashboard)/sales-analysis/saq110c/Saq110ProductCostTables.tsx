"use client"

import React from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, cn } from "@/lib/utils"

interface ProductCostTableProps {
  activeTab: "F11" | "F13"
  items: any[]
  pagedItems: any[]
  summaryMeta: Record<string, any>
  highlightedRowKey?: string | null
  page?: number
  pageSize?: number
  onDrillMonth: (monthNo: string, targetTab: "F5" | "F6") => void
  onDrillProduct: (code: string, name?: string, rowKey?: string) => void
  onDrillSerial?: (serial: string, target: "F4" | "F8", rowKey?: string) => void
}

const fmtQty = (v: any) => Number(v || 0).toLocaleString()

export function Saq110ProductCostTables({
  activeTab,
  items,
  pagedItems,
  summaryMeta,
  highlightedRowKey,
  page = 1,
  pageSize = 10,
  onDrillMonth,
  onDrillProduct,
  onDrillSerial,
}: ProductCostTableProps) {
  const headCls =
    "h-auto px-2 py-1 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"
  const cellCls = "px-2 py-1 text-[11px] leading-tight tabular-nums whitespace-nowrap text-right font-mono"

  if (activeTab === "F11") {
    return (
      <Table containerClassName="overflow-auto" className="w-full">
        <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
          <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-300/80">
            <TableHead rowSpan={2} className={cn(headCls, "w-14 align-middle")}>งวด</TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-left w-36 align-middle border-l border-slate-300")}>เดือน</TableHead>
            <TableHead colSpan={3} className={cn(headCls, "bg-blue-50/80 dark:bg-blue-950/30 border-l-2 border-slate-300")}>ยอดขาย</TableHead>
            <TableHead colSpan={3} className={cn(headCls, "bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l-2 border-slate-300")}>รับคืนสินค้า</TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-right align-middle bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-bold border-l-2 border-slate-300")}>ยอดขายสุทธิ</TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-right w-24 align-middle border-l border-slate-300")}>% รับคืน</TableHead>
          </TableRow>
          <TableRow className="border-b border-slate-300/80">
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l-2 border-slate-300")}>ปริมาณ #1</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l border-slate-200")}>ปริมาณ #2</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l border-slate-200")}>มูลค่า</TableHead>
            <TableHead className={cn(headCls, "text-right bg-rose-50/70 border-l-2 border-slate-300 text-rose-800")}>ปริมาณ #1</TableHead>
            <TableHead className={cn(headCls, "text-right bg-rose-50/70 border-l border-slate-200 text-rose-800")}>ปริมาณ #2</TableHead>
            <TableHead className={cn(headCls, "text-right bg-rose-50/70 border-l border-slate-200 text-rose-800")}>มูลค่า</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
          {items.map((mRow, idx) => {
            const hasVal = (mRow.sales_amount || 0) !== 0 || (mRow.ret_amount || 0) !== 0
            const isHighlighted = highlightedRowKey === `M:${String(mRow.month_no).padStart(2, "0")}`
            return (
              <TableRow
                key={mRow.month_no || idx}
                onClick={() => onDrillMonth(mRow.month_no, "F6")}
                className={cn(
                  "h-7 divide-x divide-slate-200 dark:divide-slate-700 cursor-pointer hover:bg-blue-50/80 dark:hover:bg-slate-800/80 transition-colors",
                  isHighlighted
                    ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                    : hasVal
                      ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-semibold"
                      : "bg-white dark:bg-slate-900 text-slate-500"
                )}
                title={`คลิกเพื่อดูสรุปยอดขายตามสินค้าเดือน ${mRow.month_name} (F6)`}
              >
                <TableCell className="px-2 py-1 text-center text-[11px] font-mono">
                  <span className="font-bold text-blue-600 dark:text-blue-400 underline">{mRow.month_no}</span>
                </TableCell>
                <TableCell className="px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {mRow.month_name}
                </TableCell>
                <TableCell className={cn(cellCls, "text-blue-700 dark:text-blue-400 border-l-2 border-slate-300")}>{fmtQty(mRow.sales_qty1)}</TableCell>
                <TableCell className={cellCls}>{fmtQty(mRow.sales_qty2)}</TableCell>
                <TableCell className={cn(cellCls, "font-semibold text-blue-700 dark:text-blue-400")}>{formatCurrency(mRow.sales_amount || 0)}</TableCell>
                <TableCell className={cn(cellCls, "border-l-2 border-slate-300", (mRow.ret_qty1 || 0) !== 0 && "text-rose-600")}>{fmtQty(mRow.ret_qty1)}</TableCell>
                <TableCell className={cn(cellCls, (mRow.ret_qty2 || 0) !== 0 && "text-rose-600")}>{fmtQty(mRow.ret_qty2)}</TableCell>
                <TableCell className={cn(cellCls, (mRow.ret_amount || 0) !== 0 && "text-rose-600")}>{formatCurrency(mRow.ret_amount || 0)}</TableCell>
                <TableCell className={cn(cellCls, "font-bold text-emerald-700 dark:text-emerald-400 border-l-2 border-slate-300")}>{formatCurrency(mRow.net_sales || 0)}</TableCell>
                <TableCell className={cellCls}>{Number(mRow.ret_pct || 0).toFixed(2)}%</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
          <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
            <TableCell colSpan={2} className="px-2 py-1.5 text-right text-[11px]">รวมทั้งสิ้น</TableCell>
            <TableCell className={cn(cellCls, "border-l-2 border-slate-300")}>{fmtQty(summaryMeta.tot_sales_qty1)}</TableCell>
            <TableCell className={cellCls}>{fmtQty(summaryMeta.tot_sales_qty2)}</TableCell>
            <TableCell className={cn(cellCls, "text-blue-700 dark:text-blue-400")}>{formatCurrency(summaryMeta.tot_sales_amount || 0)}</TableCell>
            <TableCell className={cn(cellCls, "border-l-2 border-slate-300 text-rose-600")}>{fmtQty(summaryMeta.tot_ret_qty1)}</TableCell>
            <TableCell className={cn(cellCls, "text-rose-600")}>{fmtQty(summaryMeta.tot_ret_qty2)}</TableCell>
            <TableCell className={cn(cellCls, "text-rose-600")}>{formatCurrency(summaryMeta.tot_ret_amount || 0)}</TableCell>
            <TableCell className={cn(cellCls, "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-l-2 border-slate-300")}>{formatCurrency(summaryMeta.tot_net_sales || 0)}</TableCell>
            <TableCell className={cellCls}>{Number(summaryMeta.tot_ret_pct || 0).toFixed(2)}%</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    )
  }

  return (
    <Table containerClassName="overflow-auto" className="w-full">
      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
        <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 divide-x divide-slate-200 dark:divide-slate-700">
          <TableHead className={cn(headCls, "w-12")}>#</TableHead>
          <TableHead className={cn(headCls, "w-44")}>เลขคัสซี / ตัวถัง</TableHead>
          <TableHead className={cn(headCls, "w-20")}>งวดเดือน</TableHead>
          <TableHead className={cn(headCls, "w-28")}>รหัสสินค้า</TableHead>
          <TableHead className={cn(headCls, "min-w-[180px]")}>ชื่อสินค้า</TableHead>
          <TableHead className={cn(headCls, "w-16")}>หมวด</TableHead>
          <TableHead className={cn(headCls, "w-20")}>สี</TableHead>
          <TableHead className={cn(headCls, "w-28")}>หมายเลขเครื่อง</TableHead>
          <TableHead className={cn(headCls, "w-20")}>จำนวน #1</TableHead>
          <TableHead className={cn(headCls, "w-20")}>จำนวน #2</TableHead>
          <TableHead className={cn(headCls, "w-36")}>มูลค่าสุทธิ (บาท)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
        {pagedItems.length === 0 ? (
          <TableRow>
            <TableCell colSpan={11} className="text-center py-8 text-xs text-slate-400">
              ไม่พบข้อมูลต้นทุนสินค้าในงวดที่เลือก
            </TableCell>
          </TableRow>
        ) : (
          pagedItems.map((row, idx) => {
            const globalIdx = (page - 1) * pageSize + idx + 1
            const q1 = Number(row.qty1 || 0)
            const q2 = Number(row.qty2 || 0)
            const rowF13Key = `F13:${String(row.frame_no || "").trim().toUpperCase()}|${String(row.item_code || "").trim().toUpperCase()}|${row.month_year || ""}`
            const serKey = `S:${String(row.frame_no || "").trim().toUpperCase()}`
            const prdKey = `P:${String(row.item_code || "").trim().toUpperCase()}`
            const isHighlighted =
              highlightedRowKey !== null &&
              highlightedRowKey !== undefined &&
              (highlightedRowKey === rowF13Key || highlightedRowKey === serKey || highlightedRowKey === prdKey)
            return (
              <TableRow
                key={`${row.frame_no}-${row.month_year}-${row.item_code}-${idx}`}
                className={cn(
                  "h-7 divide-x divide-slate-200 dark:divide-slate-700 hover:bg-blue-50/70 dark:hover:bg-slate-800/70 text-[11px]",
                  isHighlighted && "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                )}
              >
                <TableCell className="px-2 py-1 text-center text-slate-500 font-mono">{globalIdx}</TableCell>
                <TableCell className="px-2 py-1 font-mono font-semibold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                  {row.frame_no && row.frame_no !== "-" ? (
                    <button
                      type="button"
                      onClick={() => onDrillSerial?.(row.frame_no, "F8", rowF13Key)}
                      className="underline hover:text-indigo-900 cursor-pointer"
                    >
                      {row.frame_no}
                    </button>
                  ) : (
                    "-"
                  )}
                </TableCell>
                <TableCell className="px-2 py-1 text-center font-mono text-slate-600 dark:text-slate-300">
                  {row.month_year || "-"}
                </TableCell>
                <TableCell className="px-2 py-1 font-mono font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => row.item_code && onDrillProduct(row.item_code, row.item_name, rowF13Key)}
                    className="underline hover:text-blue-900 cursor-pointer"
                  >
                    {row.item_code || "-"}
                  </button>
                </TableCell>
                <TableCell className="px-2 py-1 truncate max-w-[220px]" title={row.item_name}>
                  {row.item_name || "-"}
                </TableCell>
                <TableCell className="px-2 py-1 text-center text-slate-600">{row.item_class || "-"}</TableCell>
                <TableCell className="px-2 py-1 text-center text-slate-600">
                  {row.color_name && row.color_name !== "-" ? row.color_name : row.color_code || "-"}
                </TableCell>
                <TableCell className="px-2 py-1 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {row.engine_no || "-"}
                </TableCell>
                <TableCell className={cn(cellCls, "font-semibold")}>{q1 !== 0 ? q1.toLocaleString() : ""}</TableCell>
                <TableCell className={cellCls}>{q2 !== 0 ? q2.toLocaleString() : ""}</TableCell>
                <TableCell className={cn(cellCls, "font-bold text-rose-700 dark:text-rose-400")}>
                  {formatCurrency(row.cost_amount || 0)}
                </TableCell>
              </TableRow>
            )
          })
        )}
      </TableBody>
      {items.length > 0 && (
        <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
          <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
            <TableCell colSpan={8} className="px-2 py-1.5 text-right text-[11px]">
              รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)
            </TableCell>
            <TableCell className={cn(cellCls, "text-blue-700 dark:text-blue-400")}>
              {fmtQty(summaryMeta.total_qty1 ?? summaryMeta.tot_qty1)}
            </TableCell>
            <TableCell className={cellCls}>
              {Number(summaryMeta.total_qty2 ?? summaryMeta.tot_qty2 ?? 0) !== 0
                ? fmtQty(summaryMeta.total_qty2 ?? summaryMeta.tot_qty2)
                : ""}
            </TableCell>
            <TableCell className={cn(cellCls, "text-rose-700 dark:text-rose-400")}>
              {formatCurrency(summaryMeta.total_cost_amount ?? summaryMeta.tot_cost_amount ?? 0)}
            </TableCell>
          </TableRow>
        </TableFooter>
      )}
    </Table>
  )
}
