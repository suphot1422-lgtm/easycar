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

interface SummaryTableProps {
  activeTab: "F7" | "F8" | "F9" | "F10"
  items: any[]
  pagedItems: any[]
  summaryMeta: Record<string, any>
  highlightedRowKey?: string | null
  onDrillMonth: (monthNo: string) => void
  onDrillCustomer: (code: string, name?: string) => void
  onDrillSerial: (serial: string, target: "F4" | "F8" | "F13", rowKey?: string) => void
}

const fmtQty = (v: any) => Number(v || 0).toLocaleString()

export function Saq110SummaryTables({
  activeTab,
  items,
  pagedItems,
  summaryMeta,
  highlightedRowKey,
  onDrillMonth,
  onDrillCustomer,
  onDrillSerial,
}: SummaryTableProps) {
  const headCls =
    "h-auto px-2 py-1 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"
  const cellCls = "px-2 py-1 text-[11px] leading-tight tabular-nums whitespace-nowrap text-right font-mono"

  if (activeTab === "F7") {
    return (
      <Table containerClassName="overflow-auto" className="w-full">
        <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
          <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 divide-x divide-slate-200 dark:divide-slate-700">
            <TableHead className={cn(headCls, "w-14")}>งวด</TableHead>
            <TableHead className={cn(headCls, "text-left w-36")}>เดือน</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/80 dark:bg-blue-950/30")}>ยอดขาย</TableHead>
            <TableHead className={cn(headCls, "text-right bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300")}>
              ยอดรับคืน
            </TableHead>
            <TableHead className={cn(headCls, "text-right bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-bold")}>
              ยอดขายสุทธิ
            </TableHead>
            <TableHead className={cn(headCls, "text-right w-24")}>% รับคืน</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
          {items.map((mRow, idx) => {
            const hasVal = (mRow.sales_amount || 0) !== 0 || (mRow.ret_amount || 0) !== 0
            const isHighlighted = highlightedRowKey === `M:${String(mRow.month_no).padStart(2, "0")}`
            return (
              <TableRow
                key={mRow.month_no || idx}
                onClick={() => onDrillMonth(mRow.month_no)}
                className={cn(
                  "h-7 divide-x divide-slate-200 dark:divide-slate-700 cursor-pointer hover:bg-blue-50/80 dark:hover:bg-slate-800/80 transition-colors",
                  isHighlighted
                    ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                    : hasVal
                      ? "bg-emerald-50/30 dark:bg-emerald-950/10 font-semibold"
                      : "bg-white dark:bg-slate-900 text-slate-500"
                )}
                title={`คลิกเพื่อเจาะดูรายละเอียดขายเดือน ${mRow.month_name} (F5)`}
              >
                <TableCell className="px-2 py-1 text-center text-[11px] font-mono">
                  <span className="font-bold text-blue-600 dark:text-blue-400 underline">{mRow.month_no}</span>
                </TableCell>
                <TableCell className="px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {mRow.month_name}
                </TableCell>
                <TableCell className={cn(cellCls, "text-blue-700 dark:text-blue-400")}>
                  {formatCurrency(mRow.sales_amount || 0)}
                </TableCell>
                <TableCell className={cn(cellCls, (mRow.ret_amount || 0) !== 0 && "text-rose-600")}>
                  {formatCurrency(mRow.ret_amount || 0)}
                </TableCell>
                <TableCell className={cn(cellCls, "font-bold text-emerald-700 dark:text-emerald-400")}>
                  {formatCurrency(mRow.net_sales || 0)}
                </TableCell>
                <TableCell className={cellCls}>{Number(mRow.ret_pct || 0).toFixed(2)}%</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
          <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
            <TableCell colSpan={2} className="px-2 py-1.5 text-right text-[11px]">
              รวมทั้งสิ้น
            </TableCell>
            <TableCell className={cn(cellCls, "text-blue-700 dark:text-blue-400")}>
              {formatCurrency(summaryMeta.tot_sales_amount || 0)}
            </TableCell>
            <TableCell className={cn(cellCls, "text-rose-600")}>
              {formatCurrency(summaryMeta.tot_ret_amount || 0)}
            </TableCell>
            <TableCell className={cn(cellCls, "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400")}>
              {formatCurrency(summaryMeta.tot_net_sales || 0)}
            </TableCell>
            <TableCell className={cellCls}>{Number(summaryMeta.tot_ret_pct || 0).toFixed(2)}%</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    )
  }

  if (activeTab === "F8") {
    return (
      <Table containerClassName="overflow-auto" className="w-full">
        <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
          <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-300/80">
            <TableHead rowSpan={2} className={cn(headCls, "text-left align-middle")}>
              เลขที่งาน / คัสซี
            </TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-left align-middle border-l border-slate-300")}>
              รหัสสินค้า
            </TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-left align-middle border-l border-slate-300")}>
              ชื่อสินค้า
            </TableHead>
            <TableHead colSpan={3} className={cn(headCls, "bg-blue-50/80 dark:bg-blue-950/30 border-l-2 border-slate-300")}>
              ยอดขายงวดปัจจุบัน
            </TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-right align-middle bg-amber-50/70 dark:bg-amber-950/30 border-l border-slate-300")}>
              ต้นทุนขาย
            </TableHead>
            <TableHead colSpan={2} className={cn(headCls, "bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border-l-2 border-slate-300")}>
              กำไร / ขาดทุน
            </TableHead>
          </TableRow>
          <TableRow className="border-b border-slate-300/80">
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l-2 border-slate-300")}>ปริมาณ #1</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l border-slate-200")}>ปริมาณ #2</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l border-slate-200")}>ยอดขาย</TableHead>
            <TableHead className={cn(headCls, "text-right bg-emerald-50/70 border-l-2 border-slate-300")}>มูลค่า</TableHead>
            <TableHead className={cn(headCls, "text-right bg-emerald-50/70 border-l border-slate-200")}>% กำไร</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
          {pagedItems.length === 0 ? (
            <TableRow>
              <TableCell colSpan={9} className="text-center py-8 text-xs text-slate-400">
                ไม่พบข้อมูลกำไร/ขาดทุนในงวดที่เลือก
              </TableCell>
            </TableRow>
          ) : (
            pagedItems.map((row, idx) => {
              const prl = Number(row.profit_loss || 0)
              const cleanSerial = String(row.serial_no || "").trim().toUpperCase()
              const hasSerial = Boolean(cleanSerial && cleanSerial !== "-")
              const rowF8Key = `F8:${cleanSerial}|${String(row.product_code || "").trim().toUpperCase()}`
              const isHighlighted = highlightedRowKey === rowF8Key || highlightedRowKey === `S:${cleanSerial}`
              return (
                <TableRow
                  key={`${row.serial_no}-${row.product_code}-${idx}`}
                  onClick={() => hasSerial && onDrillSerial(row.serial_no, "F13", rowF8Key)}
                  title={hasSerial ? `คลิกเพื่อดูต้นทุนสินค้าของเลขงาน ${row.serial_no} (F13)` : undefined}
                  className={cn(
                    "h-7 divide-x divide-slate-200 dark:divide-slate-700 text-[11px]",
                    hasSerial ? "hover:bg-blue-50/70 cursor-pointer" : "cursor-default",
                    isHighlighted && "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                  )}
                >
                  <TableCell className="px-2 py-1 font-mono font-semibold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                    {row.serial_no}
                  </TableCell>
                  <TableCell className="px-2 py-1 font-mono font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {row.product_code}
                  </TableCell>
                  <TableCell className="px-2 py-1 truncate max-w-[220px]" title={row.product_name}>
                    {row.product_name}
                  </TableCell>
                  <TableCell className={cellCls}>{fmtQty(row.qty1)}</TableCell>
                  <TableCell className={cellCls}>{fmtQty(row.qty2)}</TableCell>
                  <TableCell className={cn(cellCls, "font-semibold")}>{formatCurrency(row.sales_amount || 0)}</TableCell>
                  <TableCell className={cellCls}>{formatCurrency(row.cost_amount || 0)}</TableCell>
                  <TableCell className={cn(cellCls, "font-bold", prl < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-400")}>
                    {formatCurrency(prl)}
                  </TableCell>
                  <TableCell className={cn(cellCls, "font-semibold", prl < 0 ? "text-rose-600" : "text-emerald-700")}>
                    {Number(row.margin_pct || 0).toFixed(2)}%
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
        <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
          <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
            <TableCell colSpan={3} className="px-2 py-1.5 text-right text-[11px]">
              รวมทั้งสิ้น
            </TableCell>
            <TableCell className={cellCls}>{fmtQty(summaryMeta.tot_qty1)}</TableCell>
            <TableCell className={cellCls}>{fmtQty(summaryMeta.tot_qty2)}</TableCell>
            <TableCell className={cellCls}>{formatCurrency(summaryMeta.tot_sales_amount || 0)}</TableCell>
            <TableCell className={cellCls}>{formatCurrency(summaryMeta.tot_cost_amount || 0)}</TableCell>
            <TableCell className={cn(cellCls, (summaryMeta.tot_profit_loss || 0) < 0 ? "text-rose-600" : "text-emerald-700")}>
              {formatCurrency(summaryMeta.tot_profit_loss || 0)}
            </TableCell>
            <TableCell className={cellCls}>{Number(summaryMeta.tot_margin_pct || 0).toFixed(2)}%</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    )
  }

  if (activeTab === "F9") {
    return (
      <Table containerClassName="overflow-auto" className="w-full">
        <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
          <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-300/80">
            <TableHead rowSpan={2} className={cn(headCls, "text-left align-middle w-24")}>
              รหัสลูกค้า
            </TableHead>
            <TableHead rowSpan={2} className={cn(headCls, "text-left align-middle border-l border-slate-300")}>
              ชื่อลูกค้า
            </TableHead>
            <TableHead colSpan={3} className={cn(headCls, "bg-blue-100/80 dark:bg-blue-950/60 text-blue-900 border-l-2 border-slate-300")}>
              ปีปัจจุบัน {summaryMeta.current_year || ""}
            </TableHead>
            <TableHead colSpan={3} className={cn(headCls, "bg-amber-100/70 dark:bg-amber-950/60 text-amber-900 border-l-2 border-slate-400")}>
              ปีก่อนหน้า {summaryMeta.last_year || ""}
            </TableHead>
          </TableRow>
          <TableRow className="border-b border-slate-300/80">
            <TableHead className={cn(headCls, "w-16 bg-blue-50/70 border-l-2 border-slate-300")}>อันดับ</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l border-slate-200")}>ยอดเดือนนี้</TableHead>
            <TableHead className={cn(headCls, "text-right bg-blue-50/70 border-l border-slate-200")}>ยอดสะสม</TableHead>
            <TableHead className={cn(headCls, "w-16 bg-amber-50/50 border-l-2 border-slate-400")}>อันดับ</TableHead>
            <TableHead className={cn(headCls, "text-right bg-amber-50/50 border-l border-slate-200")}>ยอดเดือนนี้</TableHead>
            <TableHead className={cn(headCls, "text-right bg-amber-50/50 border-l border-slate-200")}>ยอดสะสม</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
          {pagedItems.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8 text-xs text-slate-400">
                ไม่พบข้อมูลจัดอันดับลูกค้าในงวดที่เลือก
              </TableCell>
            </TableRow>
          ) : (
            pagedItems.map((row, idx) => {
              const isHighlighted = highlightedRowKey === `C:${String(row.customer_code || "").trim().toUpperCase()}`
              return (
                <TableRow
                  key={`${row.customer_code}-${idx}`}
                  onClick={() => onDrillCustomer(row.customer_code, row.customer_name)}
                  className={cn(
                    "h-7 divide-x divide-slate-200 dark:divide-slate-700 hover:bg-blue-50/70 cursor-pointer text-[11px]",
                    isHighlighted && "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                  )}
                  title={`คลิกเพื่อดูสรุปยอดขาย 12 เดือนของ ${row.customer_name} (F7)`}
                >
                <TableCell className="px-2 py-1 font-mono font-bold text-blue-700 whitespace-nowrap">
                  {row.customer_code}
                </TableCell>
                <TableCell className="px-2 py-1 font-medium truncate max-w-[240px]" title={row.customer_name}>
                  {row.customer_name}
                </TableCell>
                <TableCell className="px-2 py-1 text-center font-mono font-bold text-blue-800 border-l-2 border-slate-300">
                  {row.cur_rank || "-"}
                </TableCell>
                <TableCell className={cn(cellCls, "font-semibold")}>{formatCurrency(row.cur_month_amt || 0)}</TableCell>
                <TableCell className={cn(cellCls, "font-bold text-emerald-700")}>{formatCurrency(row.cur_ytd_amt || 0)}</TableCell>
                <TableCell className="px-2 py-1 text-center font-mono text-slate-600 border-l-2 border-slate-400">
                  {row.last_rank || "-"}
                </TableCell>
                <TableCell className={cellCls}>{formatCurrency(row.last_month_amt || 0)}</TableCell>
                <TableCell className={cellCls}>{formatCurrency(row.last_ytd_amt || 0)}</TableCell>
              </TableRow>
              )
            })
          )}
        </TableBody>
        <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
          <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
            <TableCell colSpan={2} className="px-2 py-1.5 text-right text-[11px]">
              รวมทั้งสิ้น ({items.length.toLocaleString()} ราย)
            </TableCell>
            <TableCell className="border-l-2 border-slate-300" />
            <TableCell className={cellCls}>{formatCurrency(summaryMeta.tot_cur_month_amt || 0)}</TableCell>
            <TableCell className={cn(cellCls, "text-emerald-700")}>{formatCurrency(summaryMeta.tot_cur_ytd_amt || 0)}</TableCell>
            <TableCell className="border-l-2 border-slate-400" />
            <TableCell className={cellCls}>{formatCurrency(summaryMeta.tot_last_month_amt || 0)}</TableCell>
            <TableCell className={cellCls}>{formatCurrency(summaryMeta.tot_last_ytd_amt || 0)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    )
  }

  // ── F10: TRSSFL — จัดอันดับเลขที่งาน / รุ่น ──
  return (
    <Table containerClassName="overflow-auto" className="w-full">
      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
        <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 divide-x divide-slate-200 dark:divide-slate-700">
          <TableHead className={cn(headCls, "w-16")}>อันดับ</TableHead>
          <TableHead className={cn(headCls, "text-left w-48")}>เลขที่งาน / คัสซี</TableHead>
          <TableHead className={cn(headCls, "text-left")}>รายละเอียด / รุ่นสินค้า</TableHead>
          <TableHead className={cn(headCls, "text-right w-40 bg-blue-50/70")}>ยอดเดือนนี้</TableHead>
          <TableHead className={cn(headCls, "text-right w-40 bg-emerald-50/70 text-emerald-900")}>ยอดสะสม</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
        {pagedItems.length === 0 ? (
          <TableRow>
            <TableCell colSpan={5} className="text-center py-8 text-xs text-slate-400">
              ไม่พบข้อมูลจัดอันดับเลขที่งานในงวดที่เลือก
            </TableCell>
          </TableRow>
        ) : (
          pagedItems.map((row, idx) => {
            const isHighlighted = highlightedRowKey === `S:${String(row.serial_no || "").trim().toUpperCase()}`
            return (
              <TableRow
                key={`${row.serial_no}-${idx}`}
                onClick={() => onDrillSerial(row.serial_no, "F8")}
                className={cn(
                  "h-7 divide-x divide-slate-200 dark:divide-slate-700 hover:bg-blue-50/70 cursor-pointer text-[11px]",
                  isHighlighted && "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                )}
                title={`คลิกเพื่อเจาะดูกำไร/ขาดทุนของเลขงาน ${row.serial_no} (F8)`}
              >
              <TableCell className="px-2 py-1 text-center font-mono font-bold text-blue-700">{row.rank}</TableCell>
              <TableCell className="px-2 py-1 font-mono font-semibold text-indigo-700 whitespace-nowrap">
                {row.serial_no}
              </TableCell>
              <TableCell className="px-2 py-1 truncate max-w-[300px]" title={row.article_name}>
                {row.article_name}
              </TableCell>
              <TableCell className={cn(cellCls, "font-semibold")}>{formatCurrency(row.cur_month_amt || 0)}</TableCell>
              <TableCell className={cn(cellCls, "font-bold text-emerald-700")}>{formatCurrency(row.cur_ytd_amt || 0)}</TableCell>
            </TableRow>
            )
          })
        )}
      </TableBody>
      <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
        <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
          <TableCell colSpan={3} className="px-2 py-1.5 text-right text-[11px]">
            รวมทั้งสิ้น ({items.length.toLocaleString()} รายการ)
          </TableCell>
          <TableCell className={cellCls}>{formatCurrency(summaryMeta.tot_cur_month_amt || 0)}</TableCell>
          <TableCell className={cn(cellCls, "text-emerald-700")}>{formatCurrency(summaryMeta.tot_cur_ytd_amt || 0)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  )
}
