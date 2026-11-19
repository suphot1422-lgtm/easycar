"use client"

import React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import {
  Arq110AgingData,
  Arq110FixInfoData,
  Arq110SummaryData,
  Arq110Tab,
  fmtInt,
  fmtMoney,
  HEADER_LOCKED_CLS,
} from "./types"

interface DetailProps {
  activeTab: "F5" | "F8" | "F9"
  fixInfo: Arq110FixInfoData | null
  summary: Arq110SummaryData | null
  aging: Arq110AgingData | null
  onNavigateFix: (direction: "prev" | "next") => void
  onNavigateSummary: (direction: "prev" | "next") => void
  onDrillCustomer: (code: string, name: string, target: Arq110Tab) => void
}

function ReadOnlyField({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">{label}</label>
      <input
        type="text"
        value={value || "-"}
        readOnly
        disabled
        className={`h-7 w-full rounded border px-2 text-xs ${mono ? "font-mono" : ""} ${HEADER_LOCKED_CLS}`}
      />
    </div>
  )
}

function MoneyRow({
  label,
  value,
  highlight = false,
  danger = false,
}: {
  label: string
  value: number
  highlight?: boolean
  danger?: boolean
}) {
  return (
    <div
      className={`flex items-center justify-between py-1.5 px-2.5 rounded text-xs ${
        highlight
          ? "bg-blue-50/80 dark:bg-blue-950/40 font-bold border border-blue-200 dark:border-blue-800"
          : "border-b border-slate-100 dark:border-slate-800"
      }`}
    >
      <span className="text-slate-700 dark:text-slate-300">{label}</span>
      <span
        className={`font-mono ${
          danger && value !== 0
            ? "text-red-700 dark:text-red-400 font-bold"
            : highlight
            ? "text-blue-800 dark:text-blue-200 font-bold"
            : "text-slate-900 dark:text-slate-100 font-semibold"
        }`}
      >
        {fmtMoney(value)}
      </span>
    </div>
  )
}

export function Arq110DetailViews({
  activeTab,
  fixInfo,
  summary,
  aging,
  onNavigateFix,
  onNavigateSummary,
  onDrillCustomer,
}: DetailProps) {
  // ── F5: ข้อมูลหลักลูกหนี้ ──
  if (activeTab === "F5") {
    const c = fixInfo?.customer
    if (!c) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
          ไม่พบข้อมูลหลักลูกหนี้ตามรหัสที่ระบุ
        </div>
      )
    }
    const statusLabel = c.status === "I" ? "ยกเลิก" : "ปกติ"
    return (
      <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              1. ข้อมูลหลักและที่อยู่ลูกหนี้
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
              {c.customer_code_fmt}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                c.status === "I" ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {statusLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDrillCustomer(c.customer_code, c.customer_name, "F6")}
              className="h-7 px-2.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-semibold"
            >
              ดูหนี้คงค้าง
            </button>
            <button
              type="button"
              onClick={() => onDrillCustomer(c.customer_code, c.customer_name, "F8")}
              className="h-7 px-2.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold"
            >
              ดูสรุปยอดบัญชี
            </button>
            <button
              type="button"
              disabled={!fixInfo?.has_prev}
              onClick={() => onNavigateFix("prev")}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              ก่อนหน้า
            </button>
            <button
              type="button"
              disabled={!fixInfo?.has_next}
              onClick={() => onNavigateFix("next")}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1"
            >
              ถัดไป
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-3"><ReadOnlyField label="รหัสลูกหนี้" value={c.customer_code_fmt} mono /></div>
          <div className="col-span-5"><ReadOnlyField label="ชื่อลูกหนี้ (ภาษาไทย)" value={c.customer_name} /></div>
          <div className="col-span-4"><ReadOnlyField label="ชื่อลูกหนี้ (ภาษาอังกฤษ)" value={c.eng_name} /></div>

          <div className="col-span-6"><ReadOnlyField label="ที่อยู่บรรทัดที่ 1" value={c.address1} /></div>
          <div className="col-span-6"><ReadOnlyField label="ที่อยู่บรรทัดที่ 2" value={c.address2} /></div>

          <div className="col-span-3">
            <ReadOnlyField label="ภาค" value={c.region_code ? `${c.region_code}${c.region_name ? ` — ${c.region_name}` : ""}` : "-"} />
          </div>
          <div className="col-span-3">
            <ReadOnlyField label="เขตการขาย" value={c.area_code ? `${c.area_code}${c.area_name ? ` — ${c.area_name}` : ""}` : "-"} />
          </div>
          <div className="col-span-3">
            <ReadOnlyField label="เขตย่อย / ตำบล" value={c.sub_area_code ? `${c.sub_area_code}${c.sub_area_name ? ` — ${c.sub_area_name}` : ""}` : "-"} />
          </div>
          <div className="col-span-3">
            <ReadOnlyField label="อำเภอ / จังหวัด" value={c.amphur_code ? `${c.amphur_code}${c.amphur_name ? ` — ${c.amphur_name}` : ""}` : "-"} />
          </div>

          <div className="col-span-3">
            <ReadOnlyField label="ประเภทลูกหนี้" value={c.customer_type ? `${c.customer_type}${c.customer_type_name ? ` — ${c.customer_type_name}` : ""}` : "-"} />
          </div>
          <div className="col-span-3">
            <ReadOnlyField label="ผู้ดูแล / ตัวแทน" value={c.detailer_code ? `${c.detailer_code}${c.detailer_name ? ` — ${c.detailer_name}` : ""}` : "-"} />
          </div>
          <div className="col-span-3"><ReadOnlyField label="ผู้ติดต่อ / โทรศัพท์" value={c.contact_person} /></div>
          <div className="col-span-3"><ReadOnlyField label="วันที่เริ่มติดต่อ" value={c.start_date} mono /></div>

          <div className="col-span-4"><ReadOnlyField label="เลขประจำตัวผู้เสียภาษี" value={c.tax_id} mono /></div>
          <div className="col-span-4"><ReadOnlyField label="รหัสสาขาผู้เสียภาษี" value={c.branch_code_tax} mono /></div>
          <div className="col-span-4"><ReadOnlyField label="สถานะบัญชีลูกหนี้" value={statusLabel} /></div>
        </div>
      </div>
    )
  }

  // ── F8: สรุปยอดบัญชีลูกหนี้ ──
  if (activeTab === "F8") {
    if (!summary) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
          ไม่พบข้อมูลสรุปยอดบัญชีลูกหนี้
        </div>
      )
    }
    return (
      <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              สรุปยอดบัญชีลูกหนี้
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
              {summary.customer_code_fmt} — {summary.customer_name}
            </span>
            <span className="text-[11px] text-slate-500">
              ({fmtInt(summary.position)} / {fmtInt(summary.total_customers)})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDrillCustomer(summary.customer_code, summary.customer_name, "F6")}
              className="h-7 px-2.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-semibold"
            >
              ดูหนี้คงค้าง
            </button>
            <button
              type="button"
              onClick={() => onDrillCustomer(summary.customer_code, summary.customer_name, "F9")}
              className="h-7 px-2.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold"
            >
              วิเคราะห์อายุหนี้
            </button>
            <button
              type="button"
              disabled={!summary.has_prev}
              onClick={() => onNavigateSummary("prev")}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              ก่อนหน้า
            </button>
            <button
              type="button"
              disabled={!summary.has_next}
              onClick={() => onNavigateSummary("next")}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1"
            >
              ถัดไป
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-3"><ReadOnlyField label="รหัสบัญชีคุม" value={summary.account_code} mono /></div>
          <div className="col-span-3"><ReadOnlyField label="ระยะเวลาเครดิต (วัน)" value={fmtInt(summary.credit_term)} mono /></div>
          <div className="col-span-3"><ReadOnlyField label="วงเงินเครดิต (บาท)" value={fmtMoney(summary.credit_limit)} mono /></div>
          <div className="col-span-3">
            <ReadOnlyField
              label="เอกสารค้างชำระปัจจุบัน"
              value={`${fmtInt(summary.live_open_docs)} ใบ (${fmtMoney(summary.live_invoice_balance + summary.live_cheque_balance)} บาท)`}
              mono
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
              ความเคลื่อนไหวประจำเดือน
            </div>
            <MoneyRow label="ยอดยกมาต้นงวด" value={summary.balance_forward} />
            <MoneyRow label="ยอดขายเชื่อประจำเดือน" value={summary.mtd_sales_invoice} />
            <MoneyRow label="ยอดรับชำระประจำเดือน" value={summary.mtd_receipt} />
            <MoneyRow label="ยอดขายสดประจำเดือน" value={summary.mtd_cash_sales} />
            <MoneyRow label="ใบเพิ่มหนี้ประจำเดือน" value={summary.mtd_debit_note} />
            <MoneyRow label="ใบลดหนี้ประจำเดือน" value={summary.mtd_credit_note} />
            <MoneyRow label="รายการปรับปรุงประจำเดือน" value={summary.mtd_adjustment} />
            <MoneyRow label="ยอดคงเหลือสุทธิตามงวด" value={summary.ending_balance} highlight />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
              สถานะเช็คและยอดค้างจริงปัจจุบัน
            </div>
            <MoneyRow label="ยอดเช็คล่วงหน้า" value={summary.post_date_cheque_bal} />
            <MoneyRow label="ยอดเช็ครอเรียกเก็บ" value={summary.unclear_cheque_bal} />
            <MoneyRow label="ยอดเช็คคืน" value={summary.cheque_return_bal} danger />
            <MoneyRow label="ส่วนลดประจำเดือน" value={summary.mtd_discount} />
            <MoneyRow label="ดอกเบี้ยประจำเดือน" value={summary.mtd_interest} />
            <MoneyRow label="ยอดใบกำกับค้างชำระ (ปัจจุบัน)" value={summary.live_invoice_balance} />
            <MoneyRow label="ยอดเช็คคงค้าง (ปัจจุบัน)" value={summary.live_cheque_balance} highlight />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
              ยอดล่วงหน้าและยอดสะสมรายปี
            </div>
            <MoneyRow label="ใบเพิ่มหนี้ล่วงหน้า" value={summary.advance_debit_note} />
            <MoneyRow label="ใบลดหนี้ล่วงหน้า" value={summary.advance_credit_note} />
            <MoneyRow label="ยอดเงินรับล่วงหน้า" value={summary.advance_payment_bal} />
            <MoneyRow label="ยอดขายสะสมประจำปี" value={summary.ytd_sales_order} highlight />
            <MoneyRow label="ยอดรับชำระสะสมประจำปี" value={summary.ytd_receipt} highlight />
          </div>
        </div>
      </div>
    )
  }

  // ── F9: วิเคราะห์อายุหนี้และเช็ค ──
  if (!aging) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
        ไม่พบข้อมูลวิเคราะห์อายุหนี้
      </div>
    )
  }

  const renderAgingCard = (title: string, side: Arq110AgingData["sales_invoice"]) => (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{title}</span>
        <span className="text-[11px] text-slate-600 dark:text-slate-300">
          จำนวน <b>{fmtInt(side.doc_count)}</b> เอกสาร · ยอดรวม <b className="font-mono">{fmtMoney(side.total)}</b> บาท
        </span>
      </div>
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700">
            <th className="px-3 py-1.5 text-left font-bold text-slate-700 dark:text-slate-200">ช่วงอายุหนี้</th>
            <th className="px-3 py-1.5 text-right font-bold text-emerald-700 dark:text-emerald-400">ยังไม่ถึงกำหนด</th>
            <th className="px-3 py-1.5 text-right font-bold text-red-700 dark:text-red-400">เกินกำหนดชำระ</th>
          </tr>
        </thead>
        <tbody>
          {aging.buckets.map((label, idx) => (
            <tr key={label} className="border-b border-slate-100 dark:border-slate-800">
              <td className="px-3 py-1.5 font-medium text-slate-800 dark:text-slate-200">{label}</td>
              <td className="px-3 py-1.5 text-right font-mono text-slate-900 dark:text-slate-100">
                {fmtMoney(side.not_yet_due[idx])}
              </td>
              <td
                className={`px-3 py-1.5 text-right font-mono ${
                  side.over_due[idx] !== 0
                    ? "text-red-700 dark:text-red-400 font-bold"
                    : "text-slate-400"
                }`}
              >
                {fmtMoney(side.over_due[idx])}
              </td>
            </tr>
          ))}
          <tr className="bg-slate-50 dark:bg-slate-800/70 font-bold">
            <td className="px-3 py-2 text-slate-900 dark:text-white">รวมยอด</td>
            <td className="px-3 py-2 text-right font-mono text-emerald-700 dark:text-emerald-300">
              {fmtMoney(side.not_yet_due_total)}
            </td>
            <td
              className={`px-3 py-2 text-right font-mono ${
                side.over_due_total !== 0 ? "text-red-700 dark:text-red-400" : "text-slate-600"
              }`}
            >
              {fmtMoney(side.over_due_total)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )

  return (
    <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3">
      <div className="grid grid-cols-12 gap-2.5">
        <div className="col-span-6">
          <ReadOnlyField
            label="ลูกหนี้ที่วิเคราะห์"
            value={aging.customer_code ? `${aging.customer_code_fmt} — ${aging.customer_name}` : aging.customer_name}
          />
        </div>
        <div className="col-span-3"><ReadOnlyField label="วันที่ตั้งต้นคำนวณอายุหนี้" value={aging.as_of_date} mono /></div>
        <div className="col-span-3"><ReadOnlyField label="ระยะเวลางวดละ (วัน)" value={`${aging.period_days} วัน`} mono /></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {renderAgingCard("ตารางที่ 1 : วิเคราะห์อายุหนี้ — ใบกำกับภาษี / เอกสารตั้งหนี้", aging.sales_invoice)}
        {renderAgingCard("ตารางที่ 2 : วิเคราะห์อายุหนี้ — เช็ครับ", aging.cheque)}
      </div>

      <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between flex-wrap gap-3 text-xs">
        <span className="font-bold">สรุปยอดรวมอายุหนี้ทั้งสิ้น</span>
        <div className="flex items-center gap-5 font-mono">
          <span>
            ยังไม่ถึงกำหนด: <b className="text-emerald-300">{fmtMoney(aging.grand_not_yet_due)}</b>
          </span>
          <span>
            เกินกำหนดชำระ: <b className="text-rose-300">{fmtMoney(aging.grand_over_due)}</b>
          </span>
          <span>
            รวมสุทธิ: <b className="text-amber-300 text-sm">{fmtMoney(aging.grand_total)} บาท</b>
          </span>
        </div>
      </div>
    </div>
  )
}
