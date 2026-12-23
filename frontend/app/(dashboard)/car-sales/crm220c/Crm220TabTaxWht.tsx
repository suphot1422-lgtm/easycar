"use client"

import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { formatCurrency } from "@/lib/utils"
import { SalesTaxState, WhtState } from "./types"

interface Crm220TabTaxWhtProps {
  salesTax: SalesTaxState
  onChangeSalesTax: (next: SalesTaxState) => void
  wht: WhtState
  onChangeWht: (next: WhtState) => void
  headerAmount: number
  isReadOnly: boolean
}

export function Crm220TabTaxWht({
  salesTax,
  onChangeSalesTax,
  wht,
  onChangeWht,
  headerAmount,
  isReadOnly,
}: Crm220TabTaxWhtProps) {
  const updateSalesTax = (patch: Partial<SalesTaxState>) => {
    const merged = { ...salesTax, ...patch }
    const base = Number(merged.tax_base_amount) || 0
    const rate = merged.vat_flag === "Y" ? Number(merged.vat_rate) || 0 : 0
    const vat = Math.round(((base * rate) / 100) * 100) / 100
    const total = Math.round((base + vat) * 100) / 100
    onChangeSalesTax({ ...merged, vat_amount: vat, total_amount: total })
  }

  const updateWht = (patch: Partial<WhtState>) => {
    const merged = { ...wht, ...patch }
    const base = Number(merged.wht_base_amount) || 0
    const rate = Number(merged.wht_rate) || 0
    const amt = Math.round(((base * rate) / 100) * 100) / 100
    onChangeWht({ ...merged, wht_amount: amt })
  }

  const afterWhtAmount = Math.max(0, (headerAmount || 0) - (wht.enabled ? wht.wht_amount || 0 : 0))

  return (
    <div className="p-3 space-y-3 text-xs">
      {/* 1. ใบกำกับภาษีขาย / ภาษีมูลค่าเพิ่ม */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            ข้อมูลใบกำกับภาษีขาย (ภาษีมูลค่าเพิ่ม)
          </span>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-blue-700 dark:text-blue-400">
            <input
              type="checkbox"
              disabled={isReadOnly}
              checked={salesTax.enabled}
              onChange={(e) => {
                const on = e.target.checked
                updateSalesTax({
                  enabled: on,
                  tax_base_amount: on && salesTax.tax_base_amount === 0 ? Math.round((headerAmount / 1.07) * 100) / 100 : salesTax.tax_base_amount,
                })
              }}
              className="rounded border-slate-300"
            />
            ออกใบกำกับภาษีขาย
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2">
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
              เลขที่ใบกำกับภาษี
            </label>
            <Input
              disabled={isReadOnly || !salesTax.enabled}
              value={salesTax.tax_invoice_no}
              onChange={(e) => onChangeSalesTax({ ...salesTax, tax_invoice_no: e.target.value })}
              placeholder="เว้นว่างเพื่อรันตามใบรับเงิน"
              className="h-7 flex-1 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
              วันที่ใบกำกับ
            </label>
            <div className="flex-1">
              <AS400DatePicker
                value={salesTax.tax_date}
                onChange={(v) => onChangeSalesTax({ ...salesTax, tax_date: v })}
                disabled={isReadOnly || !salesTax.enabled}
                className="h-7 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
              การคิดภาษี
            </label>
            <select
              disabled={isReadOnly || !salesTax.enabled}
              value={salesTax.vat_flag}
              onChange={(e) => updateSalesTax({ vat_flag: e.target.value as "Y" | "N" })}
              className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs disabled:opacity-60"
            >
              <option value="Y">คิดภาษีมูลค่าเพิ่ม 7%</option>
              <option value="N">ยกเว้น / 0%</option>
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
              มูลค่าก่อนภาษี
            </label>
            <AS400AmountInput
              value={salesTax.tax_base_amount}
              disabled={isReadOnly || !salesTax.enabled}
              onChange={(v) => updateSalesTax({ tax_base_amount: v })}
              className="h-7 flex-1 text-xs text-right font-mono px-2 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
              ภาษีมูลค่าเพิ่ม
            </label>
            <Input
              readOnly
              value={formatCurrency(salesTax.vat_amount)}
              className="h-7 flex-1 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap w-24">
              รวมภาษีแล้ว
            </label>
            <Input
              readOnly
              value={formatCurrency(salesTax.total_amount)}
              className="h-7 flex-1 text-xs text-right font-mono font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700"
            />
          </div>
          <div className="md:col-span-12 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
              รายละเอียดในใบกำกับ
            </label>
            <Input
              disabled={isReadOnly || !salesTax.enabled}
              value={salesTax.description}
              onChange={(e) => onChangeSalesTax({ ...salesTax, description: e.target.value })}
              maxLength={40}
              placeholder="ระบุรายละเอียดภาษีขาย..."
              className="h-7 flex-1 text-xs"
            />
          </div>
        </div>
      </div>

      {/* 2. ภาษีหัก ณ ที่จ่าย (ภ.ง.ด.) */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            ข้อมูลภาษีหัก ณ ที่จ่าย
          </span>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-blue-700 dark:text-blue-400">
            <input
              type="checkbox"
              disabled={isReadOnly}
              checked={wht.enabled}
              onChange={(e) => {
                const on = e.target.checked
                updateWht({
                  enabled: on,
                  wht_base_amount: on && wht.wht_base_amount === 0 ? headerAmount : wht.wht_base_amount,
                })
              }}
              className="rounded border-slate-300"
            />
            มีรายการภาษีหัก ณ ที่จ่าย
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2">
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
              เลขที่หนังสือรับรอง
            </label>
            <Input
              disabled={isReadOnly || !wht.enabled}
              value={wht.wht_doc_no}
              onChange={(e) => onChangeWht({ ...wht, wht_doc_no: e.target.value })}
              placeholder="เว้นว่างเพื่อรันอัตโนมัติ"
              className="h-7 flex-1 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
              วันที่หักภาษี
            </label>
            <div className="flex-1">
              <AS400DatePicker
                value={wht.wht_date}
                onChange={(v) => onChangeWht({ ...wht, wht_date: v })}
                disabled={isReadOnly || !wht.enabled}
                className="h-7 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
              อัตราหัก (%)
            </label>
            <Input
              type="number"
              step="0.5"
              disabled={isReadOnly || !wht.enabled}
              value={wht.wht_rate || ""}
              onChange={(e) => updateWht({ wht_rate: Number(e.target.value) || 0 })}
              className="h-7 flex-1 text-xs text-right font-mono"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
              ฐานเงินได้ก่อนหัก
            </label>
            <AS400AmountInput
              value={wht.wht_base_amount}
              disabled={isReadOnly || !wht.enabled}
              onChange={(v) => updateWht({ wht_base_amount: v })}
              className="h-7 flex-1 text-xs text-right font-mono px-2 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap w-24">
              ยอดหัก ณ ที่จ่าย
            </label>
            <Input
              readOnly
              value={formatCurrency(wht.enabled ? wht.wht_amount : 0)}
              className="h-7 flex-1 text-xs text-right font-mono font-bold bg-rose-50 dark:bg-rose-950/30 text-rose-700"
            />
          </div>
          <div className="md:col-span-4 flex items-center gap-2">
            <label className="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap w-24">
              ยอดรับสุทธิหลังหัก
            </label>
            <Input
              readOnly
              value={formatCurrency(afterWhtAmount)}
              className="h-7 flex-1 text-xs text-right font-mono font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
