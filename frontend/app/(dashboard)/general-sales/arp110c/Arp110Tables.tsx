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
import { Arp110SourceItem } from "./types"

interface Arp110TablesProps {
  activeTab: "SOURCE" | "SUMMARY"
  loading: boolean
  items: Arp110SourceItem[]
  selectedKeys: Set<string>
  onToggleKey: (key: string) => void
  onToggleAll: () => void
  page: number
  pageSize: number
}

export function Arp110Tables({
  activeTab,
  loading,
  items,
  selectedKeys,
  onToggleKey,
  onToggleAll,
  page,
  pageSize,
}: Arp110TablesProps) {
  const start = (page - 1) * pageSize
  const pagedItems = items.slice(start, start + pageSize)
  const allSelected = items.length > 0 && items.every((it) => selectedKeys.has(it.row_key))

  return (
    <div className="w-full overflow-x-auto">
      <Table className="text-xs">
        <TableHeader className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10">
          <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
            <TableHead className="w-9 text-center px-2">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={items.length === 0}
                onChange={onToggleAll}
                className="rounded border-slate-300 cursor-pointer accent-blue-600"
                title="เลือกทั้งหมด"
              />
            </TableHead>
            <TableHead className="w-28 text-center font-semibold px-1.5">ประเภท</TableHead>
            <TableHead className="w-24 text-center font-semibold px-1.5">เลขที่เอกสาร</TableHead>
            <TableHead className="w-14 text-center font-semibold px-1">ลำดับ</TableHead>
            <TableHead className="w-24 text-center font-semibold px-1.5">วันที่</TableHead>
            <TableHead className="min-w-[190px] font-semibold px-2">ลูกค้า</TableHead>
            <TableHead className="min-w-[190px] font-semibold px-2">สินค้า / เลขตัวถัง</TableHead>
            <TableHead className="w-16 text-right font-semibold px-1.5">จำนวน</TableHead>
            <TableHead className="w-28 text-right font-semibold px-2">ยอดเงินรวม</TableHead>
            <TableHead className="w-24 text-center font-semibold px-2">สถานะ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">
                กำลังโหลดข้อมูล...
              </TableCell>
            </TableRow>
          ) : pagedItems.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">
                {activeTab === "SOURCE"
                  ? "ไม่มีรายการขายสินค้าที่รอประมวลผล"
                  : "ยังไม่มีข้อมูลในแฟ้มข้อมูลวิเคราะห์ขาย (ประวัติที่โอนแล้ว) สำหรับเดือนที่เลือก"}
              </TableCell>
            </TableRow>
          ) : (
            pagedItems.map((it, idx) => {
              const checked = selectedKeys.has(it.row_key)
              return (
                <TableRow
                  key={`${it.row_key}-${idx}`}
                  onClick={() => onToggleKey(it.row_key)}
                  className={cn(
                    "h-8 cursor-pointer transition-colors",
                    checked
                      ? "bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-50"
                      : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  )}
                >
                  <TableCell
                    className="text-center px-2 py-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleKey(it.row_key)}
                      className="rounded border-slate-300 cursor-pointer accent-blue-600"
                    />
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap px-1.5 py-1">
                    <span
                      className={cn(
                        "text-[11px] font-semibold",
                        it.is_return ? "text-rose-700 dark:text-rose-400" : "text-slate-700 dark:text-slate-300"
                      )}
                    >
                      {it.doc_type} · {it.doc_type_label}
                    </span>
                  </TableCell>
                  <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 px-1.5 py-1">
                    {it.doc_no}
                  </TableCell>
                  <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 px-1 py-1">
                    {it.seq_no}
                  </TableCell>
                  <TableCell className="text-center font-mono px-1.5 py-1">
                    {it.doc_date_formatted}
                  </TableCell>
                  <TableCell className="px-2 py-1">
                    <span className="font-mono font-semibold text-slate-600 dark:text-slate-400 mr-1.5">
                      {it.customer_code}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {it.customer_name}
                    </span>
                  </TableCell>
                  <TableCell className="px-2 py-1">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 mr-1">
                      {it.product_code}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      ({it.product_name})
                    </span>
                    {it.chassis_no && (
                      <span className="ml-1.5 font-mono text-[10px] text-blue-700 dark:text-blue-400">
                        {it.chassis_no}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold px-1.5 py-1">
                    {it.qty1.toLocaleString()}
                    {it.qty2 > 0 ? `/${it.qty2.toLocaleString()}` : ""}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-mono font-bold px-2 py-1",
                      it.is_return ? "text-rose-700 dark:text-rose-400" : "text-red-700 dark:text-red-400"
                    )}
                  >
                    ฿{formatCurrency(it.total_amount)}
                  </TableCell>
                  <TableCell className="text-center whitespace-nowrap px-2 py-1">
                    {it.is_posted ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200">
                        โอนแล้ว (P)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold border bg-amber-50 text-amber-800 border-amber-300">
                        รอประมวลผล
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
