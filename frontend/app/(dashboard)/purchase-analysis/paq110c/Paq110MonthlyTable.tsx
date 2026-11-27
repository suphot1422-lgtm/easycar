"use client"

import React from "react"
import { RefreshCw } from "lucide-react"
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

interface Paq110MonthlyTableProps {
  activeTab: "F5" | "F6" | "F7"
  loading: boolean
  items: any[]
  paginatedItems: any[]
  summaryMeta: Record<string, any>
  page: number
  effectivePageSize: number
  highlightedRowKey: string | null
  criteriaFrame: string
  onDrillDownProduct: (
    itemCode: string,
    itemName?: string,
    _unused?: any,
    vendorCode?: string,
    vendorName?: string,
    frameNo?: string
  ) => void
  onDrillDownChassis: (frameNo: string, targetTab: "F4") => void
}

const fmtQty = (v: any) => {
  const n = Number(v || 0)
  return n !== 0 ? n.toLocaleString() : "0"
}

export function Paq110MonthlyTable({
  activeTab,
  loading,
  items,
  paginatedItems,
  summaryMeta,
  page,
  effectivePageSize,
  highlightedRowKey,
  criteriaFrame,
  onDrillDownProduct,
  onDrillDownChassis,
}: Paq110MonthlyTableProps) {
  const headCls =
    "h-auto px-1.5 py-0.5 text-[10px] xl:text-[11px] leading-tight text-center font-semibold whitespace-nowrap"
  const numCls = "px-1.5 py-1 text-[11px] font-mono tabular-nums text-right whitespace-nowrap"

  const groupMetaByIdx = React.useMemo(() => {
    const isGrouped = activeTab === "F5" || activeTab === "F6" || activeTab === "F7"
    if (!isGrouped) return null
    const getKey = (r: any) =>
      activeTab === "F5"
        ? String(r.vendor_code || "").trim().toUpperCase()
        : activeTab === "F6"
          ? String(r.item_code || "").trim().toUpperCase()
          : String(r.frame_no || "").trim().toUpperCase()
    let groupIdx = 0
    const groupNet: Record<number, number> = {}
    const temp = items.map((r, i) => {
      const k = getKey(r)
      const prevK = i > 0 ? getKey(items[i - 1]) : null
      const nextK = i < items.length - 1 ? getKey(items[i + 1]) : null
      const isFirstOfGroup = i === 0 || k !== prevK
      const isLastOfGroup = i === items.length - 1 || k !== nextK
      if (i > 0 && isFirstOfGroup) groupIdx += 1
      groupNet[groupIdx] = (groupNet[groupIdx] || 0) + Number(r.net_cost || 0)
      return { groupIdx, isFirstOfGroup, isLastOfGroup }
    })
    return temp.map((t) => ({
      ...t,
      groupNet: Number((groupNet[t.groupIdx] || 0).toFixed(2)),
    }))
  }, [activeTab, items])

  return (
    <Table containerClassName="overflow-visible">
      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-sm">
        <TableRow className="bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-300/80 dark:border-slate-700">
          <TableHead rowSpan={3} className={cn(headCls, "w-10 align-middle")}>#</TableHead>
          {activeTab === "F5" && (
            <TableHead rowSpan={3} className={cn(headCls, "align-middle border-l border-slate-300 dark:border-slate-700 w-48")}>
              เจ้าหนี้การค้า
            </TableHead>
          )}
          {activeTab === "F7" && (
            <TableHead rowSpan={3} className={cn(headCls, "align-middle border-l border-slate-300 dark:border-slate-700 w-44")}>
              เลขคัสซี / ตัวถัง
            </TableHead>
          )}
          <TableHead rowSpan={3} className={cn(headCls, "align-middle border-l border-slate-300 dark:border-slate-700 w-24")}>
            รหัสสินค้า
          </TableHead>
          <TableHead rowSpan={3} className={cn(headCls, "align-middle border-l border-slate-300 dark:border-slate-700 min-w-[180px]")}>
            รายละเอียดสินค้า
          </TableHead>
          {activeTab === "F6" && (
            <TableHead rowSpan={3} className={cn(headCls, "align-middle border-l border-slate-300 dark:border-slate-700 w-48")}>
              เจ้าหนี้การค้า
            </TableHead>
          )}
          <TableHead colSpan={3} className={cn(headCls, "bg-blue-50/80 dark:bg-blue-950/30 border-l-2 border-slate-300 dark:border-slate-600")}>
            รับสินค้า
          </TableHead>
          <TableHead colSpan={3} className={cn(headCls, "bg-rose-50/80 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l-2 border-slate-300 dark:border-slate-600")}>
            คืนสินค้า
          </TableHead>
          <TableHead rowSpan={3} className={cn(headCls, "align-middle bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border-l-2 border-slate-300 dark:border-slate-600 w-32")}>
            สุทธิ
          </TableHead>
        </TableRow>
        <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
          <TableHead colSpan={2} className={cn(headCls, "bg-blue-50/70 dark:bg-blue-950/30 border-l-2 border-slate-300 dark:border-slate-600")}>
            ปริมาณ
          </TableHead>
          <TableHead rowSpan={2} className={cn(headCls, "align-middle bg-blue-50/70 dark:bg-blue-950/30 border-l border-slate-200 dark:border-slate-700 w-28")}>
            มูลค่า
          </TableHead>
          <TableHead colSpan={2} className={cn(headCls, "bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l-2 border-slate-300 dark:border-slate-600")}>
            ปริมาณ
          </TableHead>
          <TableHead rowSpan={2} className={cn(headCls, "align-middle bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l border-slate-200 dark:border-slate-700 w-28")}>
            มูลค่า
          </TableHead>
        </TableRow>
        <TableRow className="border-b border-slate-300/80 dark:border-slate-700">
          <TableHead className={cn(headCls, "bg-blue-50/70 dark:bg-blue-950/30 border-l-2 border-slate-300 dark:border-slate-600 w-12")}>#1</TableHead>
          <TableHead className={cn(headCls, "bg-blue-50/70 dark:bg-blue-950/30 border-l border-slate-200 dark:border-slate-700 w-12")}>#2</TableHead>
          <TableHead className={cn(headCls, "bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l-2 border-slate-300 dark:border-slate-600 w-12")}>#1</TableHead>
          <TableHead className={cn(headCls, "bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 border-l border-slate-200 dark:border-slate-700 w-12")}>#2</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
        {loading ? (
          <TableRow>
            <TableCell colSpan={11} className="h-36 text-center text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
              กำลังคำนวณยอดรับสินค้า คืนสินค้า และยอดสุทธิ...
            </TableCell>
          </TableRow>
        ) : paginatedItems.length === 0 ? (
          <TableRow>
            <TableCell colSpan={11} className="h-32 text-center text-slate-400">
              ไม่พบรายการรับหรือคืนสินค้าในงวดเดือนที่เลือก
            </TableCell>
          </TableRow>
        ) : (
          paginatedItems.map((it, idx) => {
            const globalOffset = (page - 1) * effectivePageSize + idx
            const globalIdx = globalOffset + 1
            const gMeta = groupMetaByIdx ? groupMetaByIdx[globalOffset] : null
            const isFirstInGroup = gMeta ? gMeta.isFirstOfGroup : true
            const isLastInGroup = gMeta ? gMeta.isLastOfGroup : true
            const showGroupHeader = gMeta ? (gMeta.isFirstOfGroup || idx === 0) : true
            const isOddGroup = gMeta ? gMeta.groupIdx % 2 === 1 : idx % 2 === 1
            const displayNetCost = gMeta ? gMeta.groupNet : Number(it.net_cost || 0)
            const rowPKey = `P:${(it.vendor_code || "").trim().toUpperCase()}|${(it.item_code || "").trim().toUpperCase()}|${(it.frame_no || "").trim().toUpperCase()}`
            const rowFKey = `F:${(it.frame_no || "").trim().toUpperCase()}`
            const isHighlighted =
              highlightedRowKey !== null &&
              (highlightedRowKey === rowPKey || (it.frame_no && highlightedRowKey === rowFKey))
            return (
              <TableRow
                key={`${it.vendor_code || ""}-${it.frame_no || ""}-${it.item_code}-${idx}`}
                onDoubleClick={() => {
                  if (activeTab === "F7" && (it.frame_no || criteriaFrame)) {
                    onDrillDownChassis(it.frame_no || criteriaFrame, "F4")
                  } else if (it.item_code) {
                    onDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)
                  } else if (it.frame_no) {
                    onDrillDownChassis(it.frame_no, "F4")
                  }
                }}
                title={(activeTab === "F5" || activeTab === "F6") ? "ดับเบิลคลิกเพื่อดูรายละเอียดใบรับสินค้านี้ (F3)" : "ดับเบิลคลิกเพื่อดูรายละเอียดใบรับตามคัสซี/วันที่ (F4)"}
                className={cn(
                  "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors hover:bg-blue-50/70 dark:hover:bg-slate-800/70 cursor-pointer",
                  isHighlighted
                    ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80"
                    : isOddGroup
                      ? "bg-rose-50/70 dark:bg-rose-950/30"
                      : "bg-white dark:bg-slate-900",
                  gMeta && isFirstInGroup && idx > 0 && "border-t-2 border-slate-300 dark:border-slate-600"
                )}
              >
                <TableCell className="px-1.5 py-1 text-center text-slate-500 font-sans text-[11px]">{globalIdx}</TableCell>
                {activeTab === "F5" && (
                  <TableCell className="px-2 py-1 font-sans text-[11px] truncate max-w-[200px]" title={showGroupHeader ? `${it.vendor_code} ${it.vendor_name}` : ""}>
                    {showGroupHeader ? (
                      <>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-1.5">{it.vendor_code}</span>
                        <span className="text-slate-700 dark:text-slate-300">{it.vendor_name}</span>
                      </>
                    ) : (
                      ""
                    )}
                  </TableCell>
                )}
                {activeTab === "F7" && (
                  <TableCell className="px-2 py-1 font-bold text-indigo-700 text-[11px]">
                    {showGroupHeader ? (
                      <button
                        type="button"
                        onClick={() => onDrillDownChassis(it.frame_no, "F4")}
                        className="underline hover:text-indigo-900 cursor-pointer"
                      >
                        {it.frame_no}
                      </button>
                    ) : (
                      ""
                    )}
                  </TableCell>
                )}
                <TableCell className="px-2 py-1 font-bold text-blue-700 text-[11px]">
                  {activeTab === "F6" && !showGroupHeader ? (
                    ""
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)}
                      className="underline hover:text-blue-900 cursor-pointer"
                    >
                      {it.item_code}
                    </button>
                  )}
                </TableCell>
                <TableCell className="px-2 py-1 font-sans text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate max-w-[220px]">
                  {activeTab === "F6" && !showGroupHeader ? (
                    ""
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)}
                      className="hover:underline text-left cursor-pointer truncate max-w-full block"
                    >
                      {it.item_name}
                    </button>
                  )}
                </TableCell>
                {activeTab === "F6" && (
                  <TableCell className="px-2 py-1 font-sans text-[11px] truncate max-w-[200px]" title={`${it.vendor_code || ""} ${it.vendor_name || ""}`}>
                    <button
                      type="button"
                      onClick={() => onDrillDownProduct(it.item_code, it.item_name, undefined, it.vendor_code, it.vendor_name, it.frame_no)}
                      className="hover:underline text-left cursor-pointer truncate max-w-full block"
                      title={`คลิกดูรายละเอียดใบรับสินค้า ${it.item_code} จากเจ้าหนี้ ${it.vendor_code} (F3)`}
                    >
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-1.5">{it.vendor_code}</span>
                      <span className="text-slate-700 dark:text-slate-300">{it.vendor_name}</span>
                    </button>
                  </TableCell>
                )}
                <TableCell className={cn(numCls, "border-l-2 border-slate-300 dark:border-slate-600 font-bold text-blue-700 dark:text-blue-400")}>{fmtQty(it.rec_qty1)}</TableCell>
                <TableCell className={numCls}>{fmtQty(it.rec_qty2)}</TableCell>
                <TableCell className={cn(numCls, "font-semibold")}>{formatCurrency(it.rec_cost || 0)}</TableCell>
                <TableCell className={cn(numCls, "border-l-2 border-slate-300 dark:border-slate-600", (it.ret_qty1 || 0) !== 0 && "text-rose-600 font-semibold")}>{fmtQty(it.ret_qty1)}</TableCell>
                <TableCell className={cn(numCls, (it.ret_qty2 || 0) !== 0 && "text-rose-600 font-semibold")}>{fmtQty(it.ret_qty2)}</TableCell>
                <TableCell className={cn(numCls, (it.ret_cost || 0) !== 0 && "text-rose-600 font-semibold")}>{formatCurrency(it.ret_cost || 0)}</TableCell>
                <TableCell className={cn(
                  numCls,
                  "border-l-2 border-slate-300 dark:border-slate-600 font-bold",
                  isLastInGroup
                    ? displayNetCost < 0
                      ? "text-rose-700"
                      : "text-emerald-700 dark:text-emerald-400"
                    : ""
                )}>
                  {isLastInGroup ? formatCurrency(displayNetCost) : ""}
                </TableCell>
              </TableRow>
            )
          })
        )}
      </TableBody>
      {items.length > 0 && (
        <TableFooter className="sticky bottom-0 z-20 shadow-md">
          <TableRow className="divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[11px]">
            <TableCell
              colSpan={4}
              className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right pr-3 font-sans text-slate-700 dark:text-slate-300"
            >
              {activeTab === "F5" ? "รวมเจ้าหนี้:" : activeTab === "F6" ? "รวมสินค้า:" : "รวมคัสซี:"}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 border-l-2 text-right text-blue-700 dark:text-blue-400 px-1.5">
              {Number(summaryMeta.total_rec_qty1 || 0).toLocaleString()}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-600 px-1.5">
              {Number(summaryMeta.total_rec_qty2 || 0).toLocaleString()}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-900 dark:text-slate-100 px-1.5">
              {formatCurrency(summaryMeta.total_rec_cost || 0)}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 border-l-2 text-right text-rose-600 px-1.5">
              {Number(summaryMeta.total_ret_qty1 || 0).toLocaleString()}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 px-1.5">
              {Number(summaryMeta.total_ret_qty2 || 0).toLocaleString()}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 px-1.5">
              {formatCurrency(summaryMeta.total_ret_cost || 0)}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 bg-emerald-50 dark:bg-emerald-950/70 border-t-2 border-slate-300 dark:border-slate-700 border-l-2 text-right text-emerald-700 dark:text-emerald-400 px-1.5">
              {formatCurrency(summaryMeta.total_net_cost || 0)}
            </TableCell>
          </TableRow>
        </TableFooter>
      )}
    </Table>
  )
}
