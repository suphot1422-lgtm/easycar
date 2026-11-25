"use client"

import React from "react"
import { ChevronLeft, ChevronRight, FileText, User } from "lucide-react"
import {
  Arq110ChequeRow,
  Arq110CoOutstandingRow,
  Arq110CoStatementRow,
  Arq110CustomerRow,
  Arq110OutstandingRow,
  Arq110StatementRow,
  Arq110Tab,
  fmtInt,
  fmtMoney,
  PAGE_SIZE,
  ROW_LOCKED_CLS,
} from "./types"

export interface Arq110TableProps {
  activeTab: Arq110Tab
  page: number
  onPageChange: (p: number) => void
  customers: Arq110CustomerRow[]
  coOutstanding: Arq110CoOutstandingRow[]
  coStatement: Arq110CoStatementRow[]
  outstanding: Arq110OutstandingRow[]
  statement: Arq110StatementRow[]
  cheques: Arq110ChequeRow[]
  summaryMeta: Record<string, number>
  onDrillCustomer: (code: string, name: string, target: Arq110Tab) => void
  onDrillOrder: (orderNo: string, customerCode: string, customerName: string, frameNo?: string) => void
  onDrillDocument: (docNo: string, docCode: string, customerCode: string, customerName: string) => void
}

function StatusBadge({ status, label }: { status: string; label?: string }) {
  const isCancelled = status === "I"
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
        isCancelled
          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
      }`}
    >
      {label || (isCancelled ? "ยกเลิก" : "ปกติ")}
    </span>
  )
}

function PaginationBar({
  total,
  page,
  onPageChange,
  leftSummary,
}: {
  total: number
  page: number
  onPageChange: (p: number) => void
  leftSummary: React.ReactNode
}) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  return (
    <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 shrink-0">
      <div className="flex items-center gap-3 flex-wrap">{leftSummary}</div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[11px] font-medium">
          หน้า {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="h-6 w-6 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center disabled:opacity-40 hover:bg-slate-100"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="h-6 w-6 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center disabled:opacity-40 hover:bg-slate-100"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

const thCls =
  "px-2.5 py-2 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 whitespace-nowrap"
const tdCls = "px-2.5 py-1.5 text-xs border-b border-slate-100 dark:border-slate-800 whitespace-nowrap"

export function Arq110Tables(props: Arq110TableProps) {
  const {
    activeTab,
    page,
    onPageChange,
    customers,
    coOutstanding,
    coStatement,
    outstanding,
    statement,
    cheques,
    summaryMeta,
    onDrillCustomer,
    onDrillOrder,
    onDrillDocument,
  } = props

  const slice = <T,>(arr: T[]) => {
    const start = (page - 1) * PAGE_SIZE
    return arr.slice(start, start + PAGE_SIZE)
  }

  // ── F1: รายชื่อลูกหนี้ ──
  if (activeTab === "F1") {
    const rows = slice(customers)
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${thCls} w-10 text-center`}>#</th>
                <th className={`${thCls} w-16 text-center`}>สถานะ</th>
                <th className={thCls}>รหัสลูกหนี้</th>
                <th className={thCls}>ชื่อลูกหนี้</th>
                <th className={thCls}>ประเภท</th>
                <th className={thCls}>ผู้ดูแล / ติดต่อ</th>
                <th className={`${thCls} text-right`}>เอกสาร</th>
                <th className={`${thCls} text-right`}>ยอดค้างชำระ</th>
                <th className={`${thCls} text-center`}>เรียกดูข้อมูล</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-xs text-slate-400">
                    ไม่พบรายชื่อลูกหนี้ตามเงื่อนไขที่ระบุ
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const locked = r.status === "I"
                  const txt = locked ? ROW_LOCKED_CLS : "text-slate-900 dark:text-slate-100"
                  return (
                    <tr
                      key={r.customer_code}
                      onDoubleClick={() => onDrillCustomer(r.customer_code, r.customer_name, "F6")}
                      className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                    >
                      <td className={`${tdCls} text-center text-slate-500`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className={`${tdCls} text-center`}><StatusBadge status={r.status} /></td>
                      <td className={`${tdCls} font-mono font-semibold text-blue-700 dark:text-blue-400`}>
                        {r.customer_code_fmt}
                      </td>
                      <td className={`${tdCls} ${txt} max-w-[260px] truncate`} title={r.customer_name}>
                        {r.customer_name}
                      </td>
                      <td className={`${tdCls} text-slate-600 dark:text-slate-300`}>{r.customer_type_name}</td>
                      <td className={`${tdCls} text-slate-600 dark:text-slate-300 max-w-[160px] truncate`}>
                        {r.contact_person || r.detailer_name || "-"}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>{fmtInt(r.doc_count)}</td>
                      <td className={`${tdCls} text-right font-mono font-semibold ${r.open_balance > 0 ? "text-slate-900 dark:text-slate-100" : "text-slate-400"}`}>
                        {fmtMoney(r.open_balance)}
                      </td>
                      <td className={`${tdCls} text-center`}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onDrillCustomer(r.customer_code, r.customer_name, "F6")
                            }}
                            className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-semibold"
                          >
                            หนี้คงค้าง
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onDrillCustomer(r.customer_code, r.customer_name, "F5")
                            }}
                            className="px-2 py-0.5 rounded bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold inline-flex items-center gap-0.5"
                          >
                            <User className="w-2.5 h-2.5" />
                            ข้อมูลหลัก
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onDrillCustomer(r.customer_code, r.customer_name, "F8")
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-semibold"
                          >
                            สรุปยอด
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          total={customers.length}
          page={page}
          onPageChange={onPageChange}
          leftSummary={
            <>
              <span>ทั้งหมด <b>{fmtInt(customers.length)}</b> รายชื่อ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
              <span>ยอดค้างชำระรวม <b className="text-slate-900 dark:text-white font-mono">{fmtMoney(summaryMeta.total_open_balance)}</b> บาท</span>
              <span className="text-slate-400">ดับเบิลคลิกแถวเพื่อเปิดหนี้คงค้างรายเอกสาร</span>
            </>
          }
        />
      </div>
    )
  }

  // ── F2: ใบสั่งขายค้างส่ง ──
  if (activeTab === "F2") {
    const rows = slice(coOutstanding)
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${thCls} w-10 text-center`}>#</th>
                <th className={`${thCls} w-16 text-center`}>สถานะ</th>
                <th className={thCls}>เลขที่ใบสั่งขาย</th>
                <th className={thCls}>วันที่</th>
                <th className={thCls}>ลูกหนี้</th>
                <th className={`${thCls} w-12 text-center`}>แผนก</th>
                <th className={thCls}>เลขตัวถัง / แบบรถ</th>
                <th className={thCls}>สินค้า</th>
                <th className={`${thCls} text-right`}>สั่งซื้อ (#1/#2)</th>
                <th className={`${thCls} text-right`}>ค้างส่ง (#1/#2)</th>
                <th className={`${thCls} text-right`}>มูลค่า</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-xs text-slate-400">
                    ไม่พบรายการใบสั่งขายตามเงื่อนไขที่ระบุ (กดปุ่ม &ldquo;ทุกช่วงวันที่&rdquo; หากต้องการดูข้อมูลย้อนหลัง)
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const txt = r.is_locked ? ROW_LOCKED_CLS : "text-slate-900 dark:text-slate-100"
                  const deptDisplay = r.department_code
                    ? r.department_name
                      ? `${r.department_code} - ${r.department_name}`
                      : r.department_code
                    : "-"
                  const prodDisplay =
                    r.product_code && r.product_name && r.product_code !== r.product_name
                      ? `${r.product_code} - ${r.product_name}`
                      : r.product_name || r.product_code || "-"
                  return (
                    <tr
                      key={`${r.year}-${r.order_no}-${r.seq}`}
                      onDoubleClick={() => onDrillOrder(r.order_no, r.customer_code, r.customer_name, r.frame_no)}
                      className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                    >
                      <td className={`${tdCls} text-center text-slate-500`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className={`${tdCls} text-center`}><StatusBadge status={r.status} /></td>
                      <td className={`${tdCls} font-mono ${r.is_locked ? ROW_LOCKED_CLS : "font-semibold text-blue-700"}`}>
                        {r.order_no}
                      </td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.order_date}</td>
                      <td className={`${tdCls} ${txt} max-w-[200px] truncate`} title={`${r.customer_code_fmt} ${r.customer_name}`}>
                        <span className="font-mono text-slate-500 mr-1">{r.customer_code_fmt}</span>
                        {r.customer_name}
                      </td>
                      <td className={`${tdCls} font-mono text-center ${txt}`} title={deptDisplay}>
                        {r.department_code || "-"}
                      </td>
                      <td
                        className={`${tdCls} font-mono ${txt} max-w-[180px] truncate`}
                        title={r.frame_no ? `${r.frame_no}${r.style_desc ? ` (${r.style_desc})` : ""}` : "-"}
                      >
                        {r.frame_no ? `${r.frame_no}${r.style_desc ? ` (${r.style_desc})` : ""}` : "-"}
                      </td>
                      <td className={`${tdCls} ${txt} max-w-[200px] truncate`} title={prodDisplay}>
                        {prodDisplay}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>
                        {fmtInt(r.qty_1)} / {fmtInt(r.qty_2)}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${r.bal_1 > 0 || r.bal_2 > 0 ? "font-bold text-amber-700" : txt}`}>
                        {fmtInt(r.bal_1)} / {fmtInt(r.bal_2)}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>{fmtMoney(r.amount)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          total={coOutstanding.length}
          page={page}
          onPageChange={onPageChange}
          leftSummary={
            <>
              <span>ทั้งหมด <b>{fmtInt(coOutstanding.length)}</b> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
              <span>ค้างส่งรวม <b className="font-mono">{fmtInt(summaryMeta.total_bal_1)} / {fmtInt(summaryMeta.total_bal_2)}</b></span>
              <span>มูลค่ารวม <b className="font-mono">{fmtMoney(summaryMeta.total_amount)}</b> บาท</span>
              <span className="text-slate-400">ดับเบิลคลิกแถวเพื่อดูความเคลื่อนไหวใบสั่งขาย</span>
            </>
          }
        />
      </div>
    )
  }

  // ── F3 / F4: ความเคลื่อนไหวใบสั่งขาย & ตามเลขตัวถัง/แบบรถ ──
  if (activeTab === "F3" || activeTab === "F4") {
    const rows = slice(coStatement)
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${thCls} w-10 text-center`}>#</th>
                <th className={`${thCls} w-16 text-center`}>สถานะ</th>
                <th className={thCls}>ประเภท</th>
                <th className={thCls}>เลขที่เอกสาร</th>
                <th className={thCls}>วันที่</th>
                <th className={thCls}>ลูกหนี้</th>
                <th className={`${thCls} w-12 text-center`}>แผนก</th>
                <th className={thCls}>เลขตัวถัง / แบบรถ</th>
                <th className={thCls}>สินค้า</th>
                <th className={`${thCls} text-right`}>จำนวน (#1/#2)</th>
                <th className={`${thCls} text-right`}>คงเหลือ (#1/#2)</th>
                <th className={`${thCls} text-right`}>มูลค่า</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-xs text-slate-400">
                    {activeTab === "F4"
                      ? "ไม่พบรายการใบสั่งขายที่ผูกเลขตัวถัง/แบบรถตามเงื่อนไขที่ระบุ"
                      : "ไม่พบความเคลื่อนไหวใบสั่งขายตามเงื่อนไขที่ระบุ"}
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const isDeliv = r.row_type === "DELIVERY"
                  const txt = r.is_locked ? ROW_LOCKED_CLS : "text-slate-900 dark:text-slate-100"
                  const deptDisplay = r.department_code
                    ? r.department_name
                      ? `${r.department_code} - ${r.department_name}`
                      : r.department_code
                    : "-"
                  const prodDisplay =
                    r.product_code && r.product_name && r.product_code !== r.product_name
                      ? `${r.product_code} - ${r.product_name}`
                      : r.product_name || r.product_code || "-"
                  return (
                    <tr
                      key={`${r.row_type}-${r.order_no}-${r.doc_no}-${i}`}
                      className={`${isDeliv ? "bg-rose-50/30 dark:bg-rose-950/15" : "hover:bg-blue-50/50"} transition-colors`}
                    >
                      <td className={`${tdCls} text-center text-slate-500`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className={`${tdCls} text-center`}>
                        <StatusBadge status={r.status} label={isDeliv ? "ส่งแล้ว" : r.status === "I" ? "ยกเลิก" : "ปกติ"} />
                      </td>
                      <td className={`${tdCls} ${txt}`}>
                        {isDeliv ? `↳ ${r.doc_code_label}` : r.doc_code_label}
                      </td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.doc_no}</td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.doc_date}</td>
                      <td className={`${tdCls} ${txt} max-w-[160px] truncate`} title={`${r.customer_code_fmt} ${r.customer_name}`}>
                        <span className="font-mono text-slate-500 mr-1">{r.customer_code_fmt}</span>
                        {r.customer_name}
                      </td>
                      <td className={`${tdCls} font-mono text-center ${txt}`} title={deptDisplay}>
                        {r.department_code || "-"}
                      </td>
                      <td className={`${tdCls} font-mono ${txt} max-w-[165px] truncate`} title={r.frame_no ? `${r.frame_no}${r.style_desc ? ` (${r.style_desc})` : ""}` : "-"}>
                        {r.frame_no ? `${r.frame_no}${r.style_desc ? ` (${r.style_desc})` : ""}` : "-"}
                      </td>
                      <td className={`${tdCls} ${txt} max-w-[165px] truncate`} title={prodDisplay}>
                        {prodDisplay}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>
                        {fmtInt(r.qty_1)} / {fmtInt(r.qty_2)}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>
                        {fmtInt(r.bal_1)} / {fmtInt(r.bal_2)}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>
                        {fmtMoney(r.amount)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          total={coStatement.length}
          page={page}
          onPageChange={onPageChange}
          leftSummary={
            <>
              <span>ทั้งหมด <b>{fmtInt(coStatement.length)}</b> แถว (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
              <span>สั่งซื้อรวม <b className="font-mono">{fmtInt(summaryMeta.total_order_qty ?? summaryMeta.total_order_1)}</b></span>
              <span>ส่งมอบแล้ว <b className="font-mono">{fmtInt(summaryMeta.total_shipped_qty ?? summaryMeta.total_ship_1)}</b></span>
              <span>คงเหลือ <b className="font-mono">{fmtInt(summaryMeta.total_balance_qty ?? summaryMeta.total_balance_1)}</b></span>
              <span>มูลค่ารวม <b className="font-mono">{fmtMoney(summaryMeta.total_amount)}</b> บาท</span>
            </>
          }
        />
      </div>
    )
  }

  // ── F6: หนี้คงค้างรายเอกสาร ──
  if (activeTab === "F6") {
    const rows = slice(outstanding)
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${thCls} w-10 text-center`}>#</th>
                <th className={`${thCls} w-16 text-center`}>สถานะ</th>
                <th className={thCls}>บัญชี</th>
                <th className={thCls}>เอกสาร</th>
                <th className={thCls}>เลขที่เอกสาร</th>
                <th className={thCls}>วันที่เอกสาร</th>
                <th className={thCls}>ครบกำหนด</th>
                <th className={thCls}>ธนาคาร / เช็ค</th>
                <th className={thCls}>ลูกหนี้</th>
                <th className={`${thCls} text-right`}>มูลค่าเอกสาร</th>
                <th className={`${thCls} text-right`}>ยอดคงเหลือ</th>
                <th className={`${thCls} text-center`}>สเตทเมนท์</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-xs text-slate-400">
                    ไม่พบรายการหนี้คงค้างตามเงื่อนไขที่ระบุ (กดปุ่ม &ldquo;ทุกช่วงวันที่&rdquo; หากต้องการดูข้อมูลทุกงวด)
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const txt = r.is_locked ? ROW_LOCKED_CLS : "text-slate-900 dark:text-slate-100"
                  return (
                    <tr
                      key={`${r.year}-${r.doc_code}-${r.doc_no}-${r.seq}-${i}`}
                      onDoubleClick={() => onDrillDocument(r.doc_no, r.doc_code, r.customer_code, r.customer_name)}
                      className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                    >
                      <td className={`${tdCls} text-center text-slate-500`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className={`${tdCls} text-center`}><StatusBadge status={r.status} /></td>
                      <td className={`${tdCls} font-mono text-slate-600`}>{r.acct_type}</td>
                      <td className={`${tdCls} ${txt}`} title={r.doc_code_name}>
                        {r.doc_code_abb || r.doc_code}
                      </td>
                      <td className={`${tdCls} font-mono ${r.is_locked ? ROW_LOCKED_CLS : "font-semibold text-blue-700"}`}>
                        {r.doc_no}
                      </td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.doc_date}</td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.due_date || "-"}</td>
                      <td className={`${tdCls} font-mono text-slate-600`}>
                        {r.cheque_no ? `${r.bank_code ? `${r.bank_code}-` : ""}${r.cheque_no}` : "-"}
                      </td>
                      <td className={`${tdCls} ${txt} max-w-[200px] truncate`} title={`${r.customer_code_fmt} ${r.customer_name}`}>
                        <span className="font-mono text-slate-500 mr-1">{r.customer_code_fmt}</span>
                        {r.customer_name}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>{fmtMoney(r.doc_amount)}</td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>{fmtMoney(r.balance_amount)}</td>
                      <td className={`${tdCls} text-center`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDrillDocument(r.doc_no, r.doc_code, r.customer_code, r.customer_name)
                          }}
                          className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[10px] font-semibold inline-flex items-center gap-0.5"
                        >
                          <FileText className="w-2.5 h-2.5" />
                          ตัดชำระ
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          total={outstanding.length}
          page={page}
          onPageChange={onPageChange}
          leftSummary={
            <>
              <span>ทั้งหมด <b>{fmtInt(outstanding.length)}</b> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
              <span>มูลค่าเอกสารรวม <b className="font-mono">{fmtMoney(summaryMeta.total_amount)}</b> บาท</span>
              <span>ยอดค้างชำระรวม <b className="font-mono text-slate-900 dark:text-white">{fmtMoney(summaryMeta.total_balance)}</b> บาท</span>
              <span className="text-slate-400">ดับเบิลคลิกแถวเพื่อดูประวัติการตัดชำระ</span>
            </>
          }
        />
      </div>
    )
  }

  // ── F7: สเตทเมนท์ลูกหนี้และการตัดชำระ ──
  if (activeTab === "F7") {
    const rows = slice(statement)
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={`${thCls} w-10 text-center`}>#</th>
                <th className={thCls}>บัญชี</th>
                <th className={thCls}>ประเภท</th>
                <th className={thCls}>เลขที่เอกสาร</th>
                <th className={thCls}>วันที่</th>
                <th className={thCls}>ธนาคาร / เลขที่เช็ค</th>
                <th className={thCls}>ครบกำหนด</th>
                <th className={thCls}>ลูกหนี้</th>
                <th className={`${thCls} text-right`}>จำนวนเงิน</th>
                <th className={`${thCls} text-right`}>ยอดคงเหลือ</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-xs text-slate-400">
                    ไม่พบความเคลื่อนไหวสเตทเมนท์ลูกหนี้ตามเงื่อนไขที่ระบุ
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const isSettle = r.row_type === "SETTLEMENT"
                  const txt = r.is_locked ? ROW_LOCKED_CLS : "text-slate-900 dark:text-slate-100"
                  return (
                    <tr
                      key={`${r.row_type}-${r.doc_code}-${r.doc_no}-${i}`}
                      className={`${isSettle ? "bg-rose-50/30 dark:bg-rose-950/15" : "hover:bg-blue-50/50"} transition-colors`}
                    >
                      <td className={`${tdCls} text-center text-slate-500`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className={`${tdCls} font-mono text-slate-600`}>{r.acct_type || "-"}</td>
                      <td className={`${tdCls} ${txt}`}>
                        {isSettle ? `↳ ${r.doc_code_abb || r.doc_code}` : r.doc_code_abb || r.doc_code}
                      </td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.doc_no}</td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.doc_date}</td>
                      <td className={`${tdCls} font-mono text-slate-600`}>
                        {r.cheque_no ? `${r.bank_code ? `${r.bank_code}-` : ""}${r.cheque_no}` : "-"}
                      </td>
                      <td className={`${tdCls} font-mono ${txt}`}>{r.due_date || "-"}</td>
                      <td className={`${tdCls} ${txt} max-w-[190px] truncate`}>
                        <span className="font-mono text-slate-500 mr-1">{r.customer_code_fmt}</span>
                        {r.customer_name}
                      </td>
                      <td className={`${tdCls} text-right font-mono ${txt}`}>{fmtMoney(r.amount)}</td>
                      <td className={`${tdCls} text-right font-mono font-semibold ${txt}`}>
                        {r.balance_amount !== null ? fmtMoney(r.balance_amount) : ""}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          total={statement.length}
          page={page}
          onPageChange={onPageChange}
          leftSummary={
            <>
              <span>ทั้งหมด <b>{fmtInt(statement.length)}</b> แถว (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
              <span>ตั้งหนี้รวม <b className="font-mono">{fmtMoney(summaryMeta.total_debit)}</b></span>
              <span>ตัดชำระรวม <b className="font-mono">{fmtMoney(summaryMeta.total_credit)}</b></span>
              <span>คงเหลือสุทธิ <b className="font-mono">{fmtMoney(summaryMeta.ending_balance)}</b> บาท</span>
            </>
          }
        />
      </div>
    )
  }

  // ── F11: เช็ครับตามวันครบกำหนด ──
  const rows = slice(cheques)
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={`${thCls} w-10 text-center`}>#</th>
              <th className={thCls}>ครบกำหนดเช็ค</th>
              <th className={thCls}>ธนาคาร</th>
              <th className={thCls}>เลขที่เช็ค</th>
              <th className={thCls}>เอกสารอ้างอิง</th>
              <th className={thCls}>วันที่เอกสาร</th>
              <th className={thCls}>บัญชี</th>
              <th className={thCls}>ลูกหนี้</th>
              <th className={`${thCls} text-right`}>จำนวนเงิน</th>
              <th className={`${thCls} text-right`}>ยอดคงเหลือ</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-xs text-slate-400">
                  ไม่พบรายการเช็ครับตามเงื่อนไขที่ระบุ (กดปุ่ม &ldquo;ทุกช่วงวันที่&rdquo; เพื่อดูเช็คทุกงวด)
                </td>
              </tr>
            ) : (
              rows.map((r, i) => {
                const txt = r.is_locked ? ROW_LOCKED_CLS : "text-slate-900 dark:text-slate-100"
                return (
                  <tr
                    key={`${r.cheque_no}-${r.doc_no}-${i}`}
                    onDoubleClick={() => onDrillCustomer(r.customer_code, r.customer_name, "F6")}
                    className="hover:bg-blue-50/60 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                  >
                    <td className={`${tdCls} text-center text-slate-500`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className={`${tdCls} font-mono font-semibold ${txt}`}>{r.cheque_due_date || "-"}</td>
                    <td className={`${tdCls} ${txt}`}>
                      {r.bank_code ? `${r.bank_code}${r.bank_name ? ` — ${r.bank_name}` : ""}` : "-"}
                    </td>
                    <td className={`${tdCls} font-mono ${txt}`}>{r.cheque_no || "-"}</td>
                    <td className={`${tdCls} font-mono ${txt}`}>
                      {r.doc_code_abb || r.doc_code} {r.doc_no}
                    </td>
                    <td className={`${tdCls} font-mono ${txt}`}>{r.doc_date}</td>
                    <td className={`${tdCls} font-mono text-slate-600`}>{r.acct_type}</td>
                    <td className={`${tdCls} ${txt} max-w-[200px] truncate`}>
                      <span className="font-mono text-slate-500 mr-1">{r.customer_code_fmt}</span>
                      {r.customer_name}
                    </td>
                    <td className={`${tdCls} text-right font-mono ${txt}`}>{fmtMoney(r.amount)}</td>
                    <td className={`${tdCls} text-right font-mono font-semibold ${txt}`}>{fmtMoney(r.balance_amount)}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      <PaginationBar
        total={cheques.length}
        page={page}
        onPageChange={onPageChange}
        leftSummary={
          <>
            <span>ทั้งหมด <b>{fmtInt(cheques.length)}</b> ฉบับ (แสดงหน้าละ {PAGE_SIZE} แถว)</span>
            <span>มูลค่าเช็ครวม <b className="font-mono">{fmtMoney(summaryMeta.total_amount)}</b> บาท</span>
            <span>ยอดคงเหลือรวม <b className="font-mono">{fmtMoney(summaryMeta.total_balance)}</b> บาท</span>
          </>
        }
      />
    </div>
  )
}
