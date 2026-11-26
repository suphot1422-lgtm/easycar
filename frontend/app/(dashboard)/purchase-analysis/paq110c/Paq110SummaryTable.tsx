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

interface Paq110SummaryTableProps {
  activeTab: "F8" | "F9"
  items: any[]
  summaryMeta: Record<string, any>
  onDrillDownMonth: (monthNo: string, targetTab: "F10" | "F11") => void
}

const fmtQty = (v: any) => Number(v || 0).toLocaleString()

export function Paq110SummaryTable({
  activeTab,
  items,
  summaryMeta,
  onDrillDownMonth,
}: Paq110SummaryTableProps) {
  const targetRankTab = activeTab === "F8" ? "F10" : "F11"
  const cellCls = "px-1 py-1 text-[10px] xl:text-[11px] leading-tight tabular-nums whitespace-nowrap text-right"
  const headCls = "h-auto px-1 py-0.5 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"

  const getYearGroupClasses = (isCurrent: boolean) => ({
    recvBg: isCurrent ? "bg-blue-50/70 dark:bg-blue-950/30" : "bg-amber-50/50 dark:bg-amber-950/20",
    retBg: isCurrent
      ? "bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300"
      : "bg-orange-50/70 dark:bg-orange-950/30 text-rose-800 dark:text-rose-300",
    netBg: isCurrent
      ? "bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-bold"
      : "bg-slate-200/70 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold",
    firstBorder: isCurrent
      ? "border-l-2 border-slate-300 dark:border-slate-600"
      : "border-l-2 border-slate-400 dark:border-slate-500",
  })

  const renderRow2GroupHeaders = (isCurrent: boolean) => {
    const { recvBg, retBg, netBg, firstBorder } = getYearGroupClasses(isCurrent)
    return (
      <>
        <TableHead colSpan={3} className={cn(headCls, recvBg, firstBorder)}>
          รับสินค้า
        </TableHead>
        <TableHead colSpan={3} className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>
          คืนสินค้า
        </TableHead>
        <TableHead rowSpan={3} className={cn(headCls, netBg, "align-middle border-l border-slate-300 dark:border-slate-600")}>
          สุทธิ
        </TableHead>
      </>
    )
  }

  const renderRow3MetricHeaders = (isCurrent: boolean) => {
    const { recvBg, retBg, firstBorder } = getYearGroupClasses(isCurrent)
    return (
      <>
        <TableHead colSpan={2} className={cn(headCls, recvBg, firstBorder)}>
          ปริมาณ
        </TableHead>
        <TableHead rowSpan={2} className={cn(headCls, recvBg, "align-middle border-l border-slate-200 dark:border-slate-700")}>
          มูลค่า
        </TableHead>
        <TableHead colSpan={2} className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>
          ปริมาณ
        </TableHead>
        <TableHead rowSpan={2} className={cn(headCls, retBg, "align-middle border-l border-slate-200 dark:border-slate-700")}>
          มูลค่า
        </TableHead>
      </>
    )
  }

  const renderRow4UnitHeaders = (isCurrent: boolean) => {
    const { recvBg, retBg, firstBorder } = getYearGroupClasses(isCurrent)
    return (
      <>
        <TableHead className={cn(headCls, recvBg, firstBorder)}>#1</TableHead>
        <TableHead className={cn(headCls, recvBg, "border-l border-slate-200 dark:border-slate-700")}>#2</TableHead>
        <TableHead className={cn(headCls, retBg, "border-l border-slate-300 dark:border-slate-600")}>#1</TableHead>
        <TableHead className={cn(headCls, retBg, "border-l border-slate-200 dark:border-slate-700")}>#2</TableHead>
      </>
    )
  }

  return (
    <Table containerClassName="overflow-hidden" className="w-full table-fixed">
      <colgroup>
        <col className="w-[3%]" />
        <col className="w-[7%]" />
        <col className="w-[4.5%]" />
        <col className="w-[4%]" />
        <col className="w-[9.5%]" />
        <col className="w-[4.5%]" />
        <col className="w-[4%]" />
        <col className="w-[9%]" />
        <col className="w-[9.5%]" />
        <col className="w-[4.5%]" />
        <col className="w-[4%]" />
        <col className="w-[9.5%]" />
        <col className="w-[4.5%]" />
        <col className="w-[4%]" />
        <col className="w-[9%]" />
        <col className="w-[9.5%]" />
      </colgroup>
      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
        <TableRow className="text-slate-700 dark:text-slate-200 font-bold bg-slate-200/70 dark:bg-slate-800 border-b border-slate-300/80 dark:border-slate-700">
          <TableHead rowSpan={4} className={cn(headCls, "align-middle bg-slate-200/70 dark:bg-slate-800")}>
            งวด
          </TableHead>
          <TableHead rowSpan={4} className={cn(headCls, "text-left align-middle bg-slate-200/70 dark:bg-slate-800 border-l border-slate-300 dark:border-slate-700")}>
            เดือน
          </TableHead>
          <TableHead colSpan={7} className={cn(headCls, "bg-blue-100/80 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 border-l-2 border-slate-300 dark:border-slate-600")}>
            ปีปัจจุบัน {summaryMeta.current_year || "2026"}
          </TableHead>
          <TableHead colSpan={7} className={cn(headCls, "bg-amber-100/70 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-l-2 border-slate-400 dark:border-slate-500")}>
            ปีก่อนหน้า {summaryMeta.last_year || "2025"}
          </TableHead>
        </TableRow>
        <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
          {renderRow2GroupHeaders(true)}
          {renderRow2GroupHeaders(false)}
        </TableRow>
        <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
          {renderRow3MetricHeaders(true)}
          {renderRow3MetricHeaders(false)}
        </TableRow>
        <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
          {renderRow4UnitHeaders(true)}
          {renderRow4UnitHeaders(false)}
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
        {items.map((mRow, idx) => {
          const hasValue =
            (mRow.cur_recv_cost || 0) !== 0 ||
            (mRow.cur_ret_cost || 0) !== 0 ||
            (mRow.cur_net_cost || 0) !== 0 ||
            (mRow.last_recv_cost || 0) !== 0 ||
            (mRow.last_ret_cost || 0) !== 0 ||
            (mRow.last_net_cost || 0) !== 0
          const targetDesc =
            activeTab === "F8"
              ? `คลิกเพื่อดูการจัดอันดับเจ้าหนี้งวดเดือน ${mRow.month_name} (F10)`
              : `คลิกเพื่อดูการจัดอันดับสินค้างวดเดือน ${mRow.month_name} (F11)`
          return (
            <TableRow
              key={mRow.month_no || idx}
              onClick={() => onDrillDownMonth(mRow.month_no, targetRankTab)}
              className={cn(
                "h-7 divide-x divide-slate-200 dark:divide-slate-700 font-mono transition-colors cursor-pointer hover:bg-blue-50/80 dark:hover:bg-slate-800/80",
                hasValue ? "bg-rose-50/50 dark:bg-rose-950/20 font-semibold" : "bg-white dark:bg-slate-900 text-slate-500"
              )}
              title={targetDesc}
            >
              <TableCell className="px-1 py-1 text-center text-[10px] xl:text-[11px]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDrillDownMonth(mRow.month_no, targetRankTab)
                  }}
                  className="font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 underline cursor-pointer"
                  title={targetDesc}
                >
                  {String(mRow.month_no).padStart(2, "0")}
                </button>
              </TableCell>
              <TableCell className="px-1 py-1 font-sans text-[10px] xl:text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                {mRow.month_name}
              </TableCell>
              <TableCell className={cn(cellCls, "text-blue-700 dark:text-blue-400 border-l-2 border-slate-300 dark:border-slate-600")}>{fmtQty(mRow.cur_recv_qty1)}</TableCell>
              <TableCell className={cellCls}>{fmtQty(mRow.cur_recv_qty2)}</TableCell>
              <TableCell className={cellCls}>{formatCurrency(mRow.cur_recv_cost || 0)}</TableCell>
              <TableCell className={cn(cellCls, "border-l border-slate-300 dark:border-slate-600", (mRow.cur_ret_qty1 || 0) !== 0 && "text-rose-600 font-semibold")}>{fmtQty(mRow.cur_ret_qty1)}</TableCell>
              <TableCell className={cn(cellCls, (mRow.cur_ret_qty2 || 0) !== 0 && "text-rose-600 font-semibold")}>{fmtQty(mRow.cur_ret_qty2)}</TableCell>
              <TableCell className={cn(cellCls, (mRow.cur_ret_cost || 0) !== 0 && "text-rose-600 font-semibold")}>{formatCurrency(mRow.cur_ret_cost || 0)}</TableCell>
              <TableCell className={cn(cellCls, "font-bold", (mRow.cur_net_cost || 0) < 0 ? "text-rose-700" : "text-emerald-700 dark:text-emerald-400")}>{formatCurrency(mRow.cur_net_cost || 0)}</TableCell>
              <TableCell className={cn(cellCls, "border-l-2 border-slate-400 dark:border-slate-500")}>{fmtQty(mRow.last_recv_qty1)}</TableCell>
              <TableCell className={cellCls}>{fmtQty(mRow.last_recv_qty2)}</TableCell>
              <TableCell className={cellCls}>{formatCurrency(mRow.last_recv_cost || 0)}</TableCell>
              <TableCell className={cn(cellCls, "border-l border-slate-300 dark:border-slate-600", (mRow.last_ret_qty1 || 0) !== 0 && "text-rose-600 font-semibold")}>{fmtQty(mRow.last_ret_qty1)}</TableCell>
              <TableCell className={cn(cellCls, (mRow.last_ret_qty2 || 0) !== 0 && "text-rose-600 font-semibold")}>{fmtQty(mRow.last_ret_qty2)}</TableCell>
              <TableCell className={cn(cellCls, (mRow.last_ret_cost || 0) !== 0 && "text-rose-600 font-semibold")}>{formatCurrency(mRow.last_ret_cost || 0)}</TableCell>
              <TableCell className={cn(cellCls, "font-bold text-slate-900 dark:text-slate-100")}>{formatCurrency(mRow.last_net_cost || 0)}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
      <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 font-mono font-bold shadow-md">
        <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
          <TableCell colSpan={2} className="px-1 py-1 text-[10px] xl:text-[11px] text-right pr-2 font-sans text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800">
            รวม
          </TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-400 border-l-2 border-slate-300 dark:border-slate-600")}>{fmtQty(summaryMeta.tot_cur_recv_qty1)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800")}>{fmtQty(summaryMeta.tot_cur_recv_qty2)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800")}>{formatCurrency(summaryMeta.tot_cur_recv_cost || 0)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-rose-600 border-l border-slate-300 dark:border-slate-600")}>{fmtQty(summaryMeta.tot_cur_ret_qty1)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-rose-600")}>{fmtQty(summaryMeta.tot_cur_ret_qty2)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-rose-600")}>{formatCurrency(summaryMeta.tot_cur_ret_cost || 0)}</TableCell>
          <TableCell className={cn(cellCls, "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400")}>{formatCurrency(summaryMeta.tot_cur_net_cost || 0)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 border-l-2 border-slate-400 dark:border-slate-500")}>{fmtQty(summaryMeta.tot_last_recv_qty1)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800")}>{fmtQty(summaryMeta.tot_last_recv_qty2)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800")}>{formatCurrency(summaryMeta.tot_last_recv_cost || 0)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-rose-600 border-l border-slate-300 dark:border-slate-600")}>{fmtQty(summaryMeta.tot_last_ret_qty1)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-rose-600")}>{fmtQty(summaryMeta.tot_last_ret_qty2)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-100 dark:bg-slate-800 text-rose-600")}>{formatCurrency(summaryMeta.tot_last_ret_cost || 0)}</TableCell>
          <TableCell className={cn(cellCls, "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100")}>{formatCurrency(summaryMeta.tot_last_net_cost || 0)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  )
}
