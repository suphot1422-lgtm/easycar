"use client"

import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, cn } from "@/lib/utils"
import { OrderDetail } from "./types"

interface Crm290DetailTabsProps {
  detail: OrderDetail
  activeTab: "general" | "pricing" | "accessories" | "deposits"
  onTabChange: (tab: "general" | "pricing" | "accessories" | "deposits") => void
}

export function Crm290DetailTabs({ detail, activeTab, onTabChange }: Crm290DetailTabsProps) {
  const tabs: Array<{ id: "general" | "pricing" | "accessories" | "deposits"; label: string }> = [
    { id: "general", label: "1. ข้อมูลทั่วไป & รถยนต์" },
    { id: "pricing", label: "2. ราคาขาย & สินเชื่อ" },
    { id: "accessories", label: `3. ของแถม/อุปกรณ์ (${detail.accessories.length})` },
    { id: "deposits", label: `4. มัดจำ & ค่าใช้จ่าย (${detail.deposits.length + detail.expenses.length})` },
  ]

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-colors",
              activeTab === t.id
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "general" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded p-3 space-y-1.5">
            <div className="font-bold text-slate-700 dark:text-slate-200 border-b pb-1">ข้อมูลลูกค้า & พนักงานขาย</div>
            <div><span className="text-slate-500">รหัสลูกค้า:</span> <span className="font-mono font-semibold">{detail.customer_code}</span></div>
            <div><span className="text-slate-500">ชื่อลูกค้า:</span> <span className="font-semibold">{detail.customer_name}</span></div>
            <div><span className="text-slate-500">ที่อยู่:</span> {detail.customer_address1} {detail.customer_address2}</div>
            <div><span className="text-slate-500">โทรศัพท์:</span> {detail.customer_phone || "-"}</div>
            <div><span className="text-slate-500">พนักงานขาย:</span> {detail.salesman_code} — {detail.salesman_name || "-"}</div>
            <div><span className="text-slate-500">กำหนดส่งมอบ:</span> <span className="font-mono">{detail.delivery_date_formatted || "-"}</span></div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded p-3 space-y-1.5">
            <div className="font-bold text-slate-700 dark:text-slate-200 border-b pb-1">ข้อมูลรถยนต์ & คลัง</div>
            <div><span className="text-slate-500">รุ่นรถยนต์:</span> <span className="font-semibold">{detail.model_code} — {detail.model_name}</span></div>
            <div><span className="text-slate-500">สี:</span> {detail.color_code} {detail.color_name ? `— ${detail.color_name}` : ""}</div>
            <div><span className="text-slate-500">เลขคัสซี:</span> <span className="font-mono font-bold">{detail.chassis_no || "-"}</span></div>
            <div><span className="text-slate-500">เลขเครื่อง:</span> <span className="font-mono">{detail.engine_no || "-"}</span></div>
            <div><span className="text-slate-500">คลังสินค้า:</span> {detail.warehouse} {detail.warehouse_name ? `— ${detail.warehouse_name}` : ""}</div>
            <div><span className="text-slate-500">หมายเหตุ:</span> {[detail.note1, detail.note2, detail.note3].filter(Boolean).join(" / ") || "-"}</div>
          </div>
        </div>
      )}

      {activeTab === "pricing" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded p-3 space-y-1.5">
            <div className="font-bold text-slate-700 dark:text-slate-200 border-b pb-1">โครงสร้างราคา</div>
            <div className="flex justify-between"><span className="text-slate-500">ราคาขายตั้ง:</span> <span className="font-mono">{formatCurrency(detail.unit_price)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">ราคามาตรฐานขั้นต่ำ:</span> <span className="font-mono">{formatCurrency(detail.min_unit_price)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">ส่วนลด ({detail.discount_pct}%):</span> <span className="font-mono text-rose-600">-{formatCurrency(detail.discount_amount)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">ภาษีมูลค่าเพิ่ม:</span> <span className="font-mono">{formatCurrency(detail.tax_amount)}</span></div>
            <div className="flex justify-between border-t pt-1 font-bold text-sm">
              <span>ราคาขายสุทธิ:</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">{formatCurrency(detail.net_amount)}</span>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded p-3 space-y-1.5">
            <div className="font-bold text-slate-700 dark:text-slate-200 border-b pb-1">เงื่อนไขการชำระ / สินเชื่อ</div>
            <div className="flex justify-between"><span className="text-slate-500">ประเภทการขาย:</span> <span className="font-semibold">{detail.sale_type === "S" ? "เงินสด" : "จัดไฟแนนซ์"}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">บริษัทไฟแนนซ์:</span> <span>{detail.finance_code} {detail.finance_name ? `— ${detail.finance_name}` : ""}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">เงินดาวน์:</span> <span className="font-mono font-semibold">{formatCurrency(detail.down_payment)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">ยอดจัดไฟแนนซ์:</span> <span className="font-mono">{formatCurrency(detail.net_amount - detail.down_payment)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">ผ่อนชำระ:</span> <span className="font-mono">{detail.terms_months} งวด · ดอกเบี้ย {detail.interest_rate}% · งวดละ {formatCurrency(detail.monthly_payment)}</span></div>
            <div className="flex justify-between border-t pt-1">
              <span className="text-slate-500">ค่าคอมมิชชั่น / ค่าคอม-นำพา:</span>
              <span className="font-mono">{formatCurrency(detail.commission1 || 0)} / {formatCurrency(detail.commission2 || 0)}</span>
            </div>
          </div>
        </div>
      )}

      {activeTab === "accessories" && (
        <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800">
              <TableRow>
                <TableHead className="w-12 text-center">#</TableHead>
                <TableHead>รหัสอุปกรณ์</TableHead>
                <TableHead>รายการ</TableHead>
                <TableHead className="text-right">จำนวน</TableHead>
                <TableHead className="text-right">ราคา/หน่วย</TableHead>
                <TableHead className="text-right">รวมเงิน</TableHead>
                <TableHead className="text-center">ประเภท</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.accessories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-slate-400">ไม่มีรายการของแถม / อุปกรณ์ตกแต่ง</TableCell>
                </TableRow>
              ) : (
                detail.accessories.map((acc) => (
                  <TableRow key={acc.seq_no}>
                    <TableCell className="text-center font-mono">{acc.seq_no}</TableCell>
                    <TableCell className="font-mono">{acc.item_code}</TableCell>
                    <TableCell>{acc.item_name}</TableCell>
                    <TableCell className="text-right font-mono">{acc.quantity}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(acc.unit_price)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">{formatCurrency(acc.total_amount)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={acc.is_free ? "text-emerald-700 border-emerald-300" : "text-blue-700 border-blue-300"}>
                        {acc.is_free ? "ของแถม" : "คิดเงิน"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {activeTab === "deposits" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-bold border-b">รายการเงินมัดจำ / รับล่วงหน้า</div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>เลขที่เอกสาร</TableHead>
                  <TableHead>วันที่</TableHead>
                  <TableHead className="text-right">ยอดมัดจำ</TableHead>
                  <TableHead className="text-right">คงเหลือ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.deposits.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-4 text-slate-400">ไม่พบรายการมัดจำ</TableCell></TableRow>
                ) : (
                  detail.deposits.map((d, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono">{d.deposit_doc_no}</TableCell>
                      <TableCell className="font-mono">{d.deposit_date_formatted || "-"}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(d.deposit_amount)}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(d.balance_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-bold border-b">ค่าใช้จ่ายประกอบการขาย</div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>รหัส</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead className="text-right">จำนวนเงิน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.expenses.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-4 text-slate-400">ไม่มีรายการค่าใช้จ่าย</TableCell></TableRow>
                ) : (
                  detail.expenses.map((ex, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono">{ex.code}</TableCell>
                      <TableCell>{ex.name}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(ex.amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
