"use client"

import React from "react"
import { Table, TableBody, TableCell, TableFooter, TableRow } from "@/components/ui/table"
import { formatCurrency, cn } from "@/lib/utils"
import { Saq110SalesDetailColGroup, Saq110SalesDetailHeader } from "./Saq110SalesDetailHeader"

interface SalesDetailTableProps {
  activeTab?: "F3" | "F4"
  items: any[]
  pagedItems: any[]
  summaryMeta: Record<string, any>
  page: number
  pageSize: number
  highlightedRowKey?: string | null
  onOpenDetail: (row: any) => void
  onDrillCustomer: (code: string, name?: string, target?: "F5" | "F7", rowKey?: string) => void
  onDrillSerial: (serial: string, target?: "F4" | "F8", rowKey?: string) => void
  onDrillProduct?: (code: string, name?: string) => void
}

function renderSalesDocTypeBadge(docCode: string, label?: string) {
  const code = (docCode || "").trim()
  let badgeClass = "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
  let text = label || "ขายทั่วไป"
  if (code === "112") {
    text = "ขายทั่วไป"
    badgeClass = "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400"
  } else if (code === "115") {
    text = "ขายรถยนต์"
    badgeClass = "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400"
  } else if (code === "131") {
    text = "เพิ่มหนี้"
    badgeClass = "bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-950/40 dark:text-indigo-400"
  } else if (["151", "152", "153", "154", "902"].includes(code)) {
    text = code === "902" ? "ปรับปรุงลดหนี้" : "ลดหนี้/รับคืน"
    badgeClass = "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400"
  } else if (code === "171") {
    text = "รายได้อื่น"
    badgeClass = "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-400"
  }
  return (
    <span className={cn("font-semibold px-1.5 py-0.5 rounded text-[10px] border whitespace-nowrap", badgeClass)}>
      {text}
    </span>
  )
}

export function Saq110SalesDetailTable({
  activeTab = "F3",
  items,
  pagedItems,
  summaryMeta,
  page,
  pageSize,
  highlightedRowKey,
  onOpenDetail,
  onDrillCustomer,
  onDrillSerial,
  onDrillProduct,
}: SalesDetailTableProps) {
  return (
    <Table containerClassName="overflow-auto" className="w-full table-fixed">
      <Saq110SalesDetailColGroup activeTab={activeTab} />
      <Saq110SalesDetailHeader activeTab={activeTab} />
      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
        {pagedItems.length === 0 ? (
          <TableRow>
            <TableCell colSpan={15} className="h-32 text-center text-xs text-slate-400">
              ไม่พบข้อมูลรายการขายตามเงื่อนไขที่กำหนด
            </TableCell>
          </TableRow>
        ) : (
          pagedItems.map((it, idx) => {
            const globalIdx = (page - 1) * pageSize + idx + 1
            const isFirstInGroup = Boolean(it.is_first_of_group)
            const isLastInGroup = Boolean(it.is_last_of_group)
            const isFirstOfCustomer = idx === 0 || (it.customer_code || "") !== (pagedItems[idx - 1]?.customer_code || "")
            const showGroupHeaderText = activeTab === "F4" ? (isFirstInGroup || idx === 0) : isFirstOfCustomer
            const isOddGroup = (it.group_index || 0) % 2 === 1
            const groupBgClass = isOddGroup ? "bg-rose-50/70 dark:bg-rose-950/30" : "bg-white dark:bg-slate-900"
            const isRet = Boolean(it.is_return ?? ["151", "152", "153", "154", "902"].includes(String(it.doc_code || "").trim()))
            const saleQ1 = Number(it.sales_qty1 ?? (!isRet ? Math.abs(Number(it.qty1 || 0)) : 0))
            const saleQ2 = Number(it.sales_qty2 ?? (!isRet ? Math.abs(Number(it.qty2 || 0)) : 0))
            const saleAmt = Number(it.sales_amt ?? (!isRet ? Math.abs(Number(it.sales_amount || 0)) : 0))
            const retQ1 = Number(it.ret_qty1 ?? (isRet ? Math.abs(Number(it.qty1 || 0)) : 0))
            const retQ2 = Number(it.ret_qty2 ?? (isRet ? Math.abs(Number(it.qty2 || 0)) : 0))
            const retAmt = Number(it.ret_amt ?? (isRet ? Math.abs(Number(it.sales_amount || 0)) : 0))
            const groupNetAmt = Number(it.group_net_amount ?? it.net_amount ?? it.sales_amount ?? 0)

            const serKey = `S:${String(it.serial_no || "").trim().toUpperCase()}`
            const custKey = `C:${String(it.customer_code || "").trim().toUpperCase()}`
            const isHighlighted =
              highlightedRowKey !== null &&
              highlightedRowKey !== undefined &&
              (highlightedRowKey === serKey || highlightedRowKey === custKey)

            return (
              <TableRow
                key={`${it.doc_code}-${it.doc_no}-${it.product_code}-${idx}`}
                onClick={() => onOpenDetail(it)}
                title="คลิกเพื่อดูรายละเอียดเอกสารการขาย"
                className={cn(
                  "h-8 divide-x divide-slate-200 dark:divide-slate-800 font-mono transition-colors hover:bg-blue-50/70 dark:hover:bg-slate-800/70 cursor-pointer select-none",
                  isHighlighted
                    ? "!bg-amber-100 dark:!bg-amber-900/40 ring-2 ring-inset ring-amber-400/80"
                    : groupBgClass,
                  isFirstInGroup && idx > 0 && "border-t-2 border-slate-300 dark:border-slate-600"
                )}
              >
                <TableCell className="px-1 text-center text-slate-500 font-sans text-[11px]">
                  {globalIdx}
                </TableCell>
                {activeTab === "F4" ? (
                  <>
                    <TableCell
                      className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-mono text-[10.5px] truncate"
                      title={it.serial_no || "-"}
                    >
                      {showGroupHeaderText && it.serial_no && it.serial_no !== "-" ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDrillSerial(it.serial_no, "F8", serKey)
                          }}
                          className="text-indigo-700 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                          title="คลิกดูกำไร/ขาดทุนตามเลขงาน/คัสซีนี้ (F8)"
                        >
                          {it.serial_no}
                        </button>
                      ) : showGroupHeaderText ? (
                        "-"
                      ) : (
                        ""
                      )}
                    </TableCell>
                    <TableCell className="px-1 text-center font-bold text-slate-900 dark:text-slate-100 text-[11px]">
                      {it.sale_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="px-1 text-center font-sans">
                      {renderSalesDocTypeBadge(it.doc_code, it.doc_type_label)}
                    </TableCell>
                    <TableCell className="px-1 text-center font-bold text-blue-700 dark:text-blue-400 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenDetail(it)
                        }}
                        className="underline hover:text-blue-900 dark:hover:text-blue-300 cursor-pointer"
                        title="คลิกเพื่อดูรายละเอียดเอกสาร"
                      >
                        {it.doc_no_formatted || String(it.doc_no || "").padStart(6, "0")}
                      </button>
                    </TableCell>
                    <TableCell className="px-1 text-center font-bold font-mono text-[11px] truncate">
                      {it.customer_code ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDrillCustomer(it.customer_code, it.customer_name, "F5", custKey)
                          }}
                          className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          title={`ลูกหนี้: ${it.customer_code} — ${it.customer_name || ""} (คลิกดูยอดขายตามลูกค้า F5)`}
                        >
                          {it.customer_code}
                        </button>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell
                      className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-sans text-[11px] truncate"
                      title={`${it.product_code} — ${it.product_name || ""}`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onDrillProduct) onDrillProduct(it.product_code, it.product_name)
                        }}
                        className="hover:underline text-left cursor-pointer truncate max-w-full block"
                        title={`รหัสสินค้า: ${it.product_code} — ${it.product_name || ""}`}
                      >
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100 mr-0.5">
                          {it.product_code}
                        </span>
                        {it.product_name && it.product_name !== it.product_code ? (
                          <span className="text-slate-600 dark:text-slate-300">— {it.product_name}</span>
                        ) : (
                          ""
                        )}
                      </button>
                    </TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="px-1 text-center font-bold font-mono text-[11px] truncate">
                      {showGroupHeaderText && it.customer_code ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDrillCustomer(it.customer_code, it.customer_name, "F5", custKey)
                          }}
                          className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          title={`ลูกหนี้: ${it.customer_code} — ${it.customer_name || ""} (คลิกดูยอดขายตามลูกค้า F5)`}
                        >
                          {it.customer_code}
                        </button>
                      ) : showGroupHeaderText ? (
                        "-"
                      ) : (
                        ""
                      )}
                    </TableCell>
                    <TableCell
                      className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-sans text-[11px] truncate"
                      title={`${it.product_code} — ${it.product_name || ""}`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onDrillProduct) onDrillProduct(it.product_code, it.product_name)
                        }}
                        className="hover:underline text-left cursor-pointer truncate max-w-full block"
                        title={`รหัสสินค้า: ${it.product_code} — ${it.product_name || ""}`}
                      >
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100 mr-0.5">
                          {it.product_code}
                        </span>
                        {it.product_name && it.product_name !== it.product_code ? (
                          <span className="text-slate-600 dark:text-slate-300">— {it.product_name}</span>
                        ) : (
                          ""
                        )}
                      </button>
                    </TableCell>
                    <TableCell className="px-1 text-center font-medium text-slate-800 dark:text-slate-200 text-[11px]">
                      {it.sale_date_formatted || "-"}
                    </TableCell>
                    <TableCell className="px-1 text-center font-sans">
                      {renderSalesDocTypeBadge(it.doc_code, it.doc_type_label)}
                    </TableCell>
                    <TableCell className="px-1 text-center font-bold text-blue-700 dark:text-blue-400 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenDetail(it)
                        }}
                        className="underline hover:text-blue-900 dark:hover:text-blue-300 cursor-pointer"
                        title="คลิกเพื่อดูรายละเอียดเอกสาร"
                      >
                        {it.doc_no_formatted || String(it.doc_no || "").padStart(6, "0")}
                      </button>
                    </TableCell>
                    <TableCell
                      className="px-1.5 text-slate-800 dark:text-slate-200 font-medium font-mono text-[10.5px] truncate"
                      title={it.serial_no || "-"}
                    >
                      {it.serial_no && it.serial_no !== "-" ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDrillSerial(it.serial_no, "F4", serKey)
                          }}
                          className="text-indigo-700 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                          title="คลิกดูประวัติขายตามเลขงาน/คัสซีนี้ (F4)"
                        >
                          {it.serial_no}
                        </button>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                  </>
                )}
                <TableCell className="px-1 text-center text-slate-600 text-[11px]">
                  {it.color_code || "-"}
                </TableCell>
                <TableCell className="px-1 text-right font-bold text-slate-800 dark:text-slate-100 text-[11px]">
                  {saleQ1 ? saleQ1.toLocaleString() : ""}
                </TableCell>
                <TableCell className="px-1 text-right text-slate-600 dark:text-slate-300 text-[11px]">
                  {saleQ2 ? saleQ2.toLocaleString() : ""}
                </TableCell>
                <TableCell className="px-1 text-right font-bold text-slate-900 dark:text-slate-50 text-[11px]">
                  {saleAmt ? formatCurrency(saleAmt) : ""}
                </TableCell>
                <TableCell className="px-1 text-right font-bold text-rose-600 dark:text-rose-400 text-[11px]">
                  {retQ1 ? retQ1.toLocaleString() : ""}
                </TableCell>
                <TableCell className="px-1 text-right text-rose-600 dark:text-rose-400 text-[11px]">
                  {retQ2 ? retQ2.toLocaleString() : ""}
                </TableCell>
                <TableCell className="px-1 text-right font-bold text-rose-600 dark:text-rose-400 text-[11px]">
                  {retAmt ? formatCurrency(retAmt) : ""}
                </TableCell>
                <TableCell
                  className={cn(
                    "px-1 text-right font-bold text-[11px]",
                    isLastInGroup
                      ? groupNetAmt < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-800 dark:text-emerald-300"
                      : ""
                  )}
                >
                  {isLastInGroup ? formatCurrency(groupNetAmt) : ""}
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
              colSpan={8}
              className="sticky bottom-0 z-20 px-2 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right font-sans text-slate-700 dark:text-slate-300"
            >
              รวม (Total):
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-blue-700 dark:text-blue-400">
              {Number(summaryMeta.total_sales_qty1 ?? summaryMeta.total_qty1 ?? 0).toLocaleString()}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-600 dark:text-slate-300">
              {Number(summaryMeta.total_sales_qty2 ?? 0) > 0
                ? Number(summaryMeta.total_sales_qty2).toLocaleString()
                : ""}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-slate-900 dark:text-slate-100">
              {formatCurrency(summaryMeta.total_sales_amount ?? summaryMeta.total_sales ?? 0)}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 dark:text-rose-400">
              {Number(summaryMeta.total_ret_qty1 || 0) > 0
                ? Number(summaryMeta.total_ret_qty1).toLocaleString()
                : ""}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 dark:text-rose-400">
              {Number(summaryMeta.total_ret_qty2 || 0) > 0
                ? Number(summaryMeta.total_ret_qty2).toLocaleString()
                : ""}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-slate-100 dark:bg-slate-800 border-t-2 border-slate-300 dark:border-slate-700 text-right text-rose-600 dark:text-rose-400">
              {formatCurrency(summaryMeta.total_ret_amount || 0)}
            </TableCell>
            <TableCell className="sticky bottom-0 z-20 px-1 bg-emerald-50/90 dark:bg-emerald-950/70 border-t-2 border-slate-300 dark:border-slate-700 text-right text-emerald-800 dark:text-emerald-300">
              {formatCurrency(summaryMeta.total_net_amount ?? summaryMeta.total_sales ?? 0)}
            </TableCell>
          </TableRow>
        </TableFooter>
      )}
    </Table>
  )
}
