"use client"

import React from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"
import { Arp110SourceItem, Arp110SummaryItem } from "./types"

interface Arp110TablesProps {
  activeTab: "SOURCE" | "SUMMARY"
  loading: boolean
  sourceItems: Arp110SourceItem[]
  summaryItems: Arp110SummaryItem[]
  page: number
  pageSize: number
}

export function Arp110Tables({
  activeTab,
  loading,
  sourceItems,
  summaryItems,
  page,
  pageSize,
}: Arp110TablesProps) {
  const start = (page - 1) * pageSize
  const pagedSource = sourceItems.slice(start, start + pageSize)
  const pagedSummary = summaryItems.slice(start, start + pageSize)

  if (activeTab === "SOURCE") {
    return (
      <div className="w-full overflow-x-auto">
        <Table className="text-xs">
          <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10">
            <TableRow className="h-8">
              <TableHead className="w-10 text-center font-semibold">ลำดับ</TableHead>
              <TableHead className="w-24 text-center font-semibold">สถานะโอน</TableHead>
              <TableHead className="w-28 text-center font-semibold">ประเภท</TableHead>
              <TableHead className="w-24 text-center font-semibold">เลขที่เอกสาร</TableHead>
              <TableHead className="w-20 text-center font-semibold">วันที่</TableHead>
              <TableHead className="min-w-[180px] font-semibold">รหัสลูกค้า / ชื่อลูกค้า</TableHead>
              <TableHead className="min-w-[170px] font-semibold">รหัสสินค้า / ชื่อสินค้า</TableHead>
              <TableHead className="w-32 font-semibold">คัสซี / เลขตัวถัง</TableHead>
              <TableHead className="w-16 text-center font-semibold">คลัง</TableHead>
              <TableHead className="w-16 text-right font-semibold">จำนวน</TableHead>
              <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย</TableHead>
              <TableHead className="w-28 text-right font-semibold">จำนวนเงิน (บาท)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={12} className="text-center py-10 text-muted-foreground">
                  กำลังโหลดรายการขายประจำเดือน...
                </TableCell>
              </TableRow>
            ) : pagedSource.length === 0 ? (
              <TableRow>
                <TableCell colSpan={12} className="text-center py-10 text-muted-foreground">
                  ไม่มีรายการขายสินค้าที่รอประมวลผล
                </TableCell>
              </TableRow>
            ) : (
              pagedSource.map((it, idx) => (
                <TableRow key={`${it.doc_type}-${it.doc_no}-${it.seq_no}-${idx}`} className="h-8">
                  <TableCell className="text-center font-mono text-muted-foreground">
                    {start + idx + 1}
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-semibold border",
                        it.is_posted
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-300"
                      )}
                    >
                      {it.is_posted ? "โอนแล้ว" : "รอประมวลผล"}
                    </span>
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap">
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        it.is_return ? "text-rose-700 dark:text-rose-400" : "text-slate-700 dark:text-slate-300"
                      )}
                    >
                      {it.doc_type_label}
                    </span>
                  </TableCell>
                  <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                    {it.doc_no}
                  </TableCell>
                  <TableCell className="text-center font-mono">{it.doc_date_formatted}</TableCell>
                  <TableCell>
                    <span className="font-mono font-semibold text-slate-600 dark:text-slate-400 mr-1.5">
                      {it.customer_code}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{it.customer_name}</span>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono font-semibold text-red-700 dark:text-red-400 mr-1.5">
                      {it.product_code}
                    </span>
                    <span>{it.product_name}</span>
                  </TableCell>
                  <TableCell className="font-mono text-[11px]">{it.chassis_no || "-"}</TableCell>
                  <TableCell className="text-center font-mono">{it.warehouse || "-"}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">
                    {it.qty1.toLocaleString()}
                    {it.qty2 > 0 ? ` / ${it.qty2.toLocaleString()}` : ""}
                  </TableCell>
                  <TableCell className="text-right font-mono">{formatCurrency(it.unit_price)}</TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-mono font-bold",
                      it.is_return ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"
                    )}
                  >
                    {formatCurrency(it.total_amount)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    )
  }

  return (
    <div className="w-full overflow-x-auto">
      <Table className="text-xs">
        <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10">
          <TableRow className="h-8">
            <TableHead className="w-10 text-center font-semibold">ลำดับ</TableHead>
            <TableHead className="min-w-[200px] font-semibold">รหัสลูกค้า / ชื่อลูกค้า</TableHead>
            <TableHead className="min-w-[180px] font-semibold">รหัสสินค้า / ชื่อสินค้า</TableHead>
            <TableHead className="w-32 font-semibold">คัสซี / เลขตัวถัง</TableHead>
            <TableHead className="w-20 text-right font-semibold">จำนวนขาย</TableHead>
            <TableHead className="w-28 text-right font-semibold">ยอดขาย (บาท)</TableHead>
            <TableHead className="w-20 text-right font-semibold">จำนวนรับคืน</TableHead>
            <TableHead className="w-28 text-right font-semibold">ยอดรับคืน (บาท)</TableHead>
            <TableHead className="w-28 text-right font-semibold">ยอดขายสุทธิ (บาท)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                กำลังโหลดสรุปวิเคราะห์ขายประจำเดือน...
              </TableCell>
            </TableRow>
          ) : pagedSummary.length === 0 ? (
            <TableRow>
              <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                ยังไม่มีข้อมูลในแฟ้มวิเคราะห์ขายสำหรับเดือนที่เลือก กรุณากดปุ่ม &ldquo;ประมวลผล (F10)&rdquo;
              </TableCell>
            </TableRow>
          ) : (
            pagedSummary.map((it, idx) => (
              <TableRow key={`${it.customer_code}-${it.product_code}-${it.chassis_no}-${idx}`} className="h-8">
                <TableCell className="text-center font-mono text-muted-foreground">
                  {start + idx + 1}
                </TableCell>
                <TableCell>
                  <span className="font-mono font-semibold text-slate-600 dark:text-slate-400 mr-1.5">
                    {it.customer_code}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{it.customer_name}</span>
                </TableCell>
                <TableCell>
                  <span className="font-mono font-semibold text-red-700 dark:text-red-400 mr-1.5">
                    {it.product_code}
                  </span>
                  <span>{it.product_name}</span>
                </TableCell>
                <TableCell className="font-mono text-[11px]">{it.chassis_no || "-"}</TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {it.sales_qty1.toLocaleString()}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(it.sales_amount)}
                </TableCell>
                <TableCell className="text-right font-mono text-rose-700 dark:text-rose-400">
                  {it.return_qty1.toLocaleString()}
                </TableCell>
                <TableCell className="text-right font-mono text-rose-700 dark:text-rose-400">
                  {formatCurrency(it.return_amount)}
                </TableCell>
                <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400">
                  {formatCurrency(it.net_amount)}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}
