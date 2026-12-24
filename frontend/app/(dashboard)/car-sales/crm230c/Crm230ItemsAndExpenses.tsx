"use client"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency } from "@/lib/utils"
import { CarOrderDetail } from "./types"

interface Crm230ItemsAndExpensesProps {
  accessories: CarOrderDetail["accessories"]
  expenses: CarOrderDetail["bikexp_items"]
}

export function Crm230ItemsAndExpenses({
  accessories,
  expenses,
}: Crm230ItemsAndExpensesProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      {/* Table 1: สินค้า/ของแถม (SCRDA01) */}
      <div className="flex-1 min-h-[120px] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs">
        <div className="shrink-0 px-3 py-1 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
          <span>รายการสินค้า / ของแถม</span>
          <span className="font-mono text-[11px] font-semibold text-slate-500">
            {accessories.length} รายการ
          </span>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1 px-2 w-10 text-center">ลำดับ</TableHead>
                <TableHead className="py-1 px-2 w-10 text-center">ข้อ</TableHead>
                <TableHead className="py-1 px-2">สินค้า / ของแถม</TableHead>
                <TableHead className="py-1 px-2 text-right w-20">จำนวน #1</TableHead>
                <TableHead className="py-1 px-2 text-right w-20">จำนวน #2</TableHead>
                <TableHead className="py-1 px-2 text-right w-28">ราคาขาย #1</TableHead>
                <TableHead className="py-1 px-2 text-right w-24">ราคาขาย #2</TableHead>
                <TableHead className="py-1 px-2 text-right w-28">จำนวนเงิน</TableHead>
                <TableHead className="py-1 px-2 text-center w-12">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accessories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-4 text-slate-400">
                    ไม่มีรายการสินค้า / ของแถม
                  </TableCell>
                </TableRow>
              ) : (
                accessories.map((a, idx) => (
                  <TableRow key={`${a.seq_no}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <TableCell className="py-1 px-2 text-center font-mono text-slate-500">
                      {String(idx + 1).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center font-mono text-slate-500">
                      {String(a.seq_no).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="py-1 px-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {a.item_code}
                      </span>
                      {a.item_name && a.item_name !== a.item_code && (
                        <span className="ml-2 text-slate-500">{a.item_name}</span>
                      )}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-right font-mono">
                      {a.qty1 > 0 ? a.qty1 : ""}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-right font-mono">
                      {a.qty2 > 0 ? a.qty2 : ""}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-right font-mono">
                      {a.unit_price1 > 0 ? formatCurrency(a.unit_price1) : ""}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-right font-mono">
                      {a.unit_price2 > 0 ? formatCurrency(a.unit_price2) : ""}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-right font-mono font-semibold">
                      {formatCurrency(a.total_amount)}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center font-mono font-semibold">
                      {a.status}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Table 2: ค่าใช้จ่าย (IDFSFL) */}
      <div className="flex-1 min-h-[100px] max-h-[42%] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs">
        <div className="shrink-0 px-3 py-1 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
          <span>รายการค่าใช้จ่าย</span>
          <span className="font-mono text-[11px] font-semibold text-slate-500">
            {expenses.length} รายการ
          </span>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 z-10">
              <TableRow>
                <TableHead className="py-1 px-2 w-10 text-center">ลำดับ</TableHead>
                <TableHead className="py-1 px-2 w-20">ประเภท</TableHead>
                <TableHead className="py-1 px-2">ค่าใช้จ่าย</TableHead>
                <TableHead className="py-1 px-2 text-right w-32">จำนวนเงิน</TableHead>
                <TableHead className="py-1 px-2 text-center w-24">ผู้จ่าย</TableHead>
                <TableHead className="py-1 px-2 text-center w-24">ผู้เก็บ</TableHead>
                <TableHead className="py-1 px-2 text-center w-16">คชจ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-4 text-slate-400">
                    ไม่มีรายการค่าใช้จ่าย
                  </TableCell>
                </TableRow>
              ) : (
                expenses.map((e, idx) => (
                  <TableRow key={`${e.seq_no}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <TableCell className="py-1 px-2 text-center font-mono text-slate-500">
                      {String(idx + 1).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="py-1 px-2 font-mono">{e.code}</TableCell>
                    <TableCell className="py-1 px-2">{e.name}</TableCell>
                    <TableCell className="py-1 px-2 text-right font-mono font-semibold">
                      {formatCurrency(e.amount)}
                    </TableCell>
                    <TableCell className="py-1 px-2 text-center">{e.payer_name || "-"}</TableCell>
                    <TableCell className="py-1 px-2 text-center">{e.receiver_name || "-"}</TableCell>
                    <TableCell className="py-1 px-2 text-center font-mono">{e.dc_flag || ""}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
