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
import { Saq110SalesDetailTable } from "./Saq110SalesDetailTable"

interface DetailTableProps {
  activeTab: "F3" | "F4" | "F5" | "F14" | "F6"
  items: any[]
  pagedItems: any[]
  summaryMeta: Record<string, any>
  page?: number
  pageSize?: number
  highlightedRowKey?: string | null
  onOpenDetail: (row: any) => void
  onDrillCustomer: (code: string, name?: string, target?: "F5" | "F7", rowKey?: string) => void
  onDrillSerial: (serial: string, target?: "F4" | "F8", rowKey?: string) => void
  onDrillProduct?: (code: string, name?: string, customerCode?: string, customerName?: string, rowKey?: string) => void
}

const fmtQty = (v: any) => Number(v || 0).toLocaleString()

export function Saq110DetailTables({
  activeTab,
  items,
  pagedItems,
  summaryMeta,
  page = 1,
  pageSize = 10,
  highlightedRowKey,
  onOpenDetail,
  onDrillCustomer,
  onDrillSerial,
  onDrillProduct,
}: DetailTableProps) {
  const groupMetaByIdx = React.useMemo(() => {
    if (activeTab !== "F5" && activeTab !== "F14" && activeTab !== "F6") return null
    const getKey = (r: any) =>
      activeTab === "F5"
        ? String(r.customer_code || "").trim().toUpperCase()
        : activeTab === "F14"
          ? String(r.product_code || "").trim().toUpperCase()
          : String(r.serial_no || "").trim().toUpperCase()
    let groupIdx = 0
    const groupNet: Record<number, number> = {}
    const temp = items.map((r, i) => {
      const k = getKey(r)
      const prevK = i > 0 ? getKey(items[i - 1]) : null
      const nextK = i < items.length - 1 ? getKey(items[i + 1]) : null
      const isFirstOfGroup = i === 0 || k !== prevK
      const isLastOfGroup = i === items.length - 1 || k !== nextK
      if (i > 0 && isFirstOfGroup) groupIdx += 1
      groupNet[groupIdx] = (groupNet[groupIdx] || 0) + Number(r.net_amount || 0)
      return { groupIdx, isFirstOfGroup, isLastOfGroup }
    })
    return temp.map((t) => ({
      ...t,
      groupNet: Number((groupNet[t.groupIdx] || 0).toFixed(2)),
    }))
  }, [activeTab, items])

  if (activeTab === "F3" || activeTab === "F4") {
    return (
      <Saq110SalesDetailTable
        activeTab={activeTab}
        items={items}
        pagedItems={pagedItems}
        summaryMeta={summaryMeta}
        page={page}
        pageSize={pageSize}
        highlightedRowKey={highlightedRowKey}
        onOpenDetail={onOpenDetail}
        onDrillCustomer={onDrillCustomer}
        onDrillSerial={onDrillSerial}
        onDrillProduct={onDrillProduct}
      />
    )
  }

  // ── F5 (SERSFL), F14 (By Product), & F6 (SE1SFL): Multi-level 3-Row Grouped Header ──
  const isF5 = activeTab === "F5"
  const isF14 = activeTab === "F14"
  const headCls = "h-auto px-1.5 py-0.5 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"
  const numCls = "px-1.5 py-1 text-[11px] font-mono tabular-nums text-right whitespace-nowrap"

  return (
    <Table containerClassName="overflow-auto" className="w-full">
      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 shadow-sm">
        <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-300/80">
          {isF14 && (
            <TableHead rowSpan={3} className={cn(headCls, "w-10 align-middle")}>
              #
            </TableHead>
          )}
          {isF5 ? (
            <TableHead rowSpan={3} className={cn(headCls, "text-left align-middle")}>
              ลูกค้า
            </TableHead>
          ) : isF14 ? null : (
            <TableHead rowSpan={3} className={cn(headCls, "text-left align-middle")}>
              เลขที่งาน / คัสซี
            </TableHead>
          )}
          <TableHead rowSpan={3} className={cn(headCls, "text-left align-middle border-l border-slate-300")}>
            รหัสสินค้า
          </TableHead>
          <TableHead rowSpan={3} className={cn(headCls, "text-left align-middle border-l border-slate-300")}>
            {isF14 ? "รายละเอียดสินค้า" : "ชื่อสินค้า"}
          </TableHead>
          {isF14 && (
            <TableHead rowSpan={3} className={cn(headCls, "text-left align-middle border-l border-slate-300")}>
              ลูกหนี้การค้า
            </TableHead>
          )}
          <TableHead colSpan={3} className={cn(headCls, "bg-blue-50/80 dark:bg-blue-950/30 border-l-2 border-slate-300")}>
            ยอดขาย
          </TableHead>
          <TableHead colSpan={3} className={cn(headCls, "bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l-2 border-slate-300")}>
            รับคืนสินค้า
          </TableHead>
          <TableHead rowSpan={3} className={cn(headCls, "text-right align-middle bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 border-l-2 border-slate-300")}>
            ยอดสุทธิ
          </TableHead>
          <TableHead rowSpan={3} className={cn(headCls, "text-right align-middle border-l border-slate-300")}>
            % รับคืน
          </TableHead>
        </TableRow>
        <TableRow className="border-b border-slate-300/80">
          <TableHead colSpan={2} className={cn(headCls, "bg-blue-50/70 border-l-2 border-slate-300")}>
            ปริมาณ
          </TableHead>
          <TableHead rowSpan={2} className={cn(headCls, "align-middle bg-blue-50/70 border-l border-slate-200")}>
            มูลค่า
          </TableHead>
          <TableHead colSpan={2} className={cn(headCls, "bg-rose-50/70 text-rose-800 border-l-2 border-slate-300")}>
            ปริมาณ
          </TableHead>
          <TableHead rowSpan={2} className={cn(headCls, "align-middle bg-rose-50/70 text-rose-800 border-l border-slate-200")}>
            มูลค่า
          </TableHead>
        </TableRow>
        <TableRow className="border-b border-slate-300/80">
          <TableHead className={cn(headCls, "bg-blue-50/70 border-l-2 border-slate-300")}>#1</TableHead>
          <TableHead className={cn(headCls, "bg-blue-50/70 border-l border-slate-200")}>#2</TableHead>
          <TableHead className={cn(headCls, "bg-rose-50/70 text-rose-800 border-l-2 border-slate-300")}>#1</TableHead>
          <TableHead className={cn(headCls, "bg-rose-50/70 text-rose-800 border-l border-slate-200")}>#2</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y divide-slate-200 dark:divide-slate-700">
        {pagedItems.length === 0 ? (
          <TableRow>
            <TableCell colSpan={isF14 ? 12 : 11} className="text-center py-8 text-xs text-slate-400">
              ไม่พบข้อมูลยอดขายรายเดือนตามเงื่อนไขที่เลือก
            </TableCell>
          </TableRow>
        ) : (
          pagedItems.map((row, idx) => {
            const globalOffset = (page - 1) * pageSize + idx
            const globalIdx = globalOffset + 1
            const gMeta = groupMetaByIdx ? groupMetaByIdx[globalOffset] : null
            const isFirstInGroup = gMeta ? gMeta.isFirstOfGroup : true
            const isLastInGroup = gMeta ? gMeta.isLastOfGroup : true
            const showGroupHeader = gMeta ? (gMeta.isFirstOfGroup || idx === 0) : true
            const isOddGroup = gMeta ? gMeta.groupIdx % 2 === 1 : false
            const displayNetAmt = gMeta ? gMeta.groupNet : Number(row.net_amount || 0)
            const serKey = `S:${String(row.serial_no || "").trim().toUpperCase()}`
            const custKey = `C:${String(row.customer_code || "").trim().toUpperCase()}`
            const prodKey = `P:${String(row.product_code || "").trim().toUpperCase()}`
            const rowPairKey = `CP:${String(row.customer_code || "").trim().toUpperCase()}|${String(row.product_code || "").trim().toUpperCase()}`
            const isHighlighted =
              highlightedRowKey !== null &&
              highlightedRowKey !== undefined &&
              (highlightedRowKey === rowPairKey || highlightedRowKey === serKey || highlightedRowKey === custKey || highlightedRowKey === prodKey)
            return (
              <TableRow
                key={`${row.customer_code}-${row.serial_no}-${row.product_code}-${idx}`}
                onClick={() => {
                  if (isF5 || isF14) {
                    if (onDrillProduct && row.product_code) {
                      onDrillProduct(row.product_code, row.product_name, row.customer_code, row.customer_name, rowPairKey)
                    }
                  } else if (row.serial_no && row.serial_no !== "-") {
                    onDrillSerial(row.serial_no, "F4", serKey)
                  }
                }}
                className={cn(
                  "h-7 divide-x divide-slate-200 dark:divide-slate-700 hover:bg-blue-50/70 dark:hover:bg-slate-800/70 cursor-pointer text-[11px]",
                  isHighlighted
                    ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80 font-semibold"
                    : gMeta
                      ? isOddGroup
                        ? "bg-rose-50/70 dark:bg-rose-950/30"
                        : "bg-white dark:bg-slate-900"
                      : "",
                  gMeta && isFirstInGroup && idx > 0 && "border-t-2 border-slate-300 dark:border-slate-600"
                )}
              >
                {isF14 && (
                  <TableCell className="px-1.5 py-1 text-center text-slate-500 font-sans text-[11px]">
                    {globalIdx}
                  </TableCell>
                )}
                {isF5 ? (
                  <TableCell className="px-2 py-1 truncate max-w-[180px]" title={showGroupHeader ? `${row.customer_code} ${row.customer_name}` : ""}>
                    {showGroupHeader ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (row.customer_code) onDrillCustomer(row.customer_code, row.customer_name, "F7", custKey)
                        }}
                        className="text-left hover:text-emerald-700 hover:underline cursor-pointer truncate max-w-full"
                      >
                        <span className="font-mono font-semibold text-slate-600 mr-1">{row.customer_code}</span>
                        <span>{row.customer_name}</span>
                      </button>
                    ) : (
                      ""
                    )}
                  </TableCell>
                ) : isF14 ? null : (
                  <TableCell className="px-2 py-1 font-mono font-semibold text-indigo-700 whitespace-nowrap">
                    {showGroupHeader ? row.serial_no : ""}
                  </TableCell>
                )}
                <TableCell className="px-2 py-1 font-mono font-semibold text-blue-700 whitespace-nowrap">
                  {isF14 && !showGroupHeader ? "" : row.product_code}
                </TableCell>
                <TableCell className="px-2 py-1 truncate max-w-[180px]" title={isF14 && !showGroupHeader ? "" : row.product_name}>
                  {isF14 && !showGroupHeader ? "" : row.product_name}
                </TableCell>
                {isF14 && (
                  <TableCell className="px-2 py-1 truncate max-w-[200px]" title={`${row.customer_code} ${row.customer_name}`}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (row.customer_code) onDrillCustomer(row.customer_code, row.customer_name, "F7", custKey)
                      }}
                      className="text-left hover:text-emerald-700 hover:underline cursor-pointer truncate max-w-full"
                    >
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-1.5">{row.customer_code}</span>
                      <span className="text-slate-700 dark:text-slate-300">{row.customer_name}</span>
                    </button>
                  </TableCell>
                )}
                <TableCell className={cn(numCls, "border-l-2 border-slate-300 text-blue-700")}>{fmtQty(row.sales_qty1)}</TableCell>
                <TableCell className={numCls}>{fmtQty(row.sales_qty2)}</TableCell>
                <TableCell className={cn(numCls, "font-semibold")}>{formatCurrency(row.sales_amount || 0)}</TableCell>
                <TableCell className={cn(numCls, "border-l-2 border-slate-300", (row.ret_qty1 || 0) !== 0 && "text-rose-600")}>
                  {fmtQty(row.ret_qty1)}
                </TableCell>
                <TableCell className={cn(numCls, (row.ret_qty2 || 0) !== 0 && "text-rose-600")}>{fmtQty(row.ret_qty2)}</TableCell>
                <TableCell className={cn(numCls, (row.ret_amount || 0) !== 0 && "text-rose-600")}>{formatCurrency(row.ret_amount || 0)}</TableCell>
                <TableCell className={cn(
                  numCls,
                  "border-l-2 border-slate-300 font-bold",
                  isLastInGroup
                    ? displayNetAmt < 0
                      ? "text-rose-700"
                      : "text-emerald-700"
                    : ""
                )}>
                  {isLastInGroup ? formatCurrency(displayNetAmt) : ""}
                </TableCell>
                <TableCell className={numCls}>{Number(row.ret_pct || 0).toFixed(2)}%</TableCell>
              </TableRow>
            )
          })
        )}
      </TableBody>
      <TableFooter className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 font-bold">
        <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
          <TableCell colSpan={isF14 ? 4 : 3} className="px-2 py-1.5 text-right text-[11px]">
            {isF14 ? "รวมสินค้า:" : "รวมทั้งสิ้น"}
          </TableCell>
          <TableCell className={cn(numCls, "border-l-2 border-slate-300 text-blue-700")}>{fmtQty(summaryMeta.tot_sales_qty1)}</TableCell>
          <TableCell className={numCls}>{fmtQty(summaryMeta.tot_sales_qty2)}</TableCell>
          <TableCell className={numCls}>{formatCurrency(summaryMeta.tot_sales_amount || 0)}</TableCell>
          <TableCell className={cn(numCls, "border-l-2 border-slate-300 text-rose-600")}>{fmtQty(summaryMeta.tot_ret_qty1)}</TableCell>
          <TableCell className={cn(numCls, "text-rose-600")}>{fmtQty(summaryMeta.tot_ret_qty2)}</TableCell>
          <TableCell className={cn(numCls, "text-rose-600")}>{formatCurrency(summaryMeta.tot_ret_amount || 0)}</TableCell>
          <TableCell className={cn(numCls, "border-l-2 border-slate-300 bg-emerald-50 text-emerald-700")}>
            {formatCurrency(summaryMeta.tot_net_amount || 0)}
          </TableCell>
          <TableCell className={numCls}>{Number(summaryMeta.tot_ret_pct || 0).toFixed(2)}%</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  )
}
