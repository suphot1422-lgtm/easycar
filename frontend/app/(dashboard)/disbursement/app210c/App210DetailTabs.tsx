"use client"

import React from "react"
import { Edit3, Layers, Plus, Search, ShoppingCart, Sparkles, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"
import {
  App210ChangeFormState,
  App210FormState,
  App210GlLine,
  App210Lookups,
  App210SettledInvoice,
  ERR_INPUT_CLS,
  LOCKED_INPUT_CLS,
  formatMoney,
  thaiBahtText,
} from "./types"

export type App210TabType = "invoices" | "gl" | "change"

interface DetailTabsProps {
  activeTab: App210TabType
  onTabChange: (tab: App210TabType) => void
  form: App210FormState
  lookups: App210Lookups
  invoices: App210SettledInvoice[]
  glEntries: App210GlLine[]
  changeForm: App210ChangeFormState
  errorField: string
  onUpdateGlLine: (idx: number, patch: Partial<App210GlLine>) => void
  onAddGlLine: () => void
  onRemoveGlLine: (idx: number) => void
  onAutoGenerateGl: () => void
  onOpenAccountLookup: (idx: number) => void
  onChangeFormUpdate: (patch: Partial<App210ChangeFormState>) => void
  onOpenChangeBankLookup: () => void
}

export function App210DetailTabs({
  activeTab,
  onTabChange,
  form,
  lookups,
  invoices,
  glEntries,
  changeForm,
  errorField,
  onUpdateGlLine,
  onAddGlLine,
  onRemoveGlLine,
  onAutoGenerateGl,
  onOpenAccountLookup,
  onChangeFormUpdate,
  onOpenChangeBankLookup,
}: DetailTabsProps) {
  const isCleared = form.clear_status === "Y"
  const totalInv = invoices.reduce((s, r) => s + Number(r.amount || 0), 0)
  const totalDr = glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
  const totalCr = glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)
  const isBalanced = Math.abs(totalDr - totalCr) <= 0.01 && totalDr > 0

  return (
    <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
      {/* แถบเลือกแท็บ */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3 pt-1.5 gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onTabChange("invoices")}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer",
              activeTab === "invoices"
                ? "border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900"
            )}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>2. รายการใบกำกับภาษีที่ชำระด้วยเช็คนี้</span>
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-mono">
              {invoices.length}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("gl")}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer",
              activeTab === "gl"
                ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900"
            )}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>3. การลงบัญชีแยกประเภท</span>
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-mono">
              {glEntries.length}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("change")}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer",
              activeTab === "change"
                ? "border-amber-600 text-amber-700 dark:text-amber-400 bg-white dark:bg-slate-900 rounded-t"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900"
            )}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>4. แก้ไขข้อมูลเช็ค</span>
          </button>
        </div>

        <div className="flex items-center gap-2 pb-1.5">
          {activeTab === "gl" && !isCleared && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onAutoGenerateGl}
                className="h-6 px-2.5 text-[11px] gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
              >
                <Sparkles className="w-3 h-3" /> ดึงคู่บัญชีอัตโนมัติ
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onAddGlLine}
                className="h-6 px-2.5 text-[11px] gap-1"
              >
                <Plus className="w-3 h-3" /> เพิ่มบรรทัดบัญชี
              </Button>
            </>
          )}
          <div className="px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold text-blue-800 dark:text-blue-300">
            ยอดเงินเช็คสุทธิ: <span className="font-mono font-bold">{formatMoney(form.amount)}</span> บาท
          </div>
        </div>
      </div>

      {/* แท็บที่ 1: รายการใบกำกับภาษี */}
      {activeTab === "invoices" && (
        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-center px-3 py-2 font-semibold w-14">ลำดับ</th>
                  <th className="text-center px-3 py-2 font-semibold w-24">ประเภทเอกสาร</th>
                  <th className="text-left px-3 py-2 font-semibold w-44">เลขที่ใบกำกับ / เอกสารอ้างอิง</th>
                  <th className="text-center px-3 py-2 font-semibold w-28">วันที่เอกสาร</th>
                  <th className="text-center px-3 py-2 font-semibold w-20">แผนก</th>
                  <th className="text-left px-3 py-2 font-semibold">คำอธิบายรายการ</th>
                  <th className="text-right px-3 py-2 font-semibold w-36">จำนวนเงินชำระ (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-500">
                      กรุณาเลือกเช็คเพื่อดูรายการใบกำกับภาษีที่ชำระ
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv, idx) => (
                    <tr key={`${inv.seq_no}-${inv.invoice_no}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2 text-center font-mono">{inv.doc_code}</td>
                      <td className="px-3 py-2 font-mono font-bold text-blue-700 dark:text-blue-400">{inv.invoice_no}</td>
                      <td className="px-3 py-2 text-center font-mono">{inv.invoice_date || "-"}</td>
                      <td className="px-3 py-2 text-center font-mono">{inv.department || "00"}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{inv.narrative}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{formatMoney(inv.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 font-medium">
              ตัวอักษร: <strong className="text-slate-900 dark:text-slate-100">({thaiBahtText(form.amount || totalInv)})</strong>
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              รวมยอดชำระตามเช็ค: <span className="font-mono text-blue-700 dark:text-blue-400 text-sm ml-1">{formatMoney(totalInv || form.amount)}</span> บาท
            </span>
          </div>
        </div>
      )}


      {/* แท็บที่ 2: การลงบัญชีแยกประเภท */}
      {activeTab === "gl" && (
        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-center px-2.5 py-2 font-semibold w-12">ลำดับ</th>
                  <th className="text-center px-2.5 py-2 font-semibold w-24">หน่วยงานย่อย</th>
                  <th className="text-left px-2.5 py-2 font-semibold w-44">รหัสบัญชีแยกประเภท</th>
                  <th className="text-left px-2.5 py-2 font-semibold">ชื่อบัญชีแยกประเภท</th>
                  <th className="text-left px-2.5 py-2 font-semibold w-28">เลขที่เช็ค</th>
                  <th className="text-left px-2.5 py-2 font-semibold">คำอธิบายรายการ</th>
                  <th className="text-right px-2.5 py-2 font-semibold w-32">เดบิต</th>
                  <th className="text-right px-2.5 py-2 font-semibold w-32">เครดิต</th>
                  {!isCleared && <th className="text-center px-2 py-2 font-semibold w-12">ลบ</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {glEntries.length === 0 ? (
                  <tr>
                    <td colSpan={isCleared ? 8 : 9} className="text-center py-8 text-slate-500">
                      ยังไม่มีรายการลงบัญชี กรุณาเลือกเช็คหรือกดดึงคู่บัญชีอัตโนมัติ
                    </td>
                  </tr>
                ) : (
                  glEntries.map((gl, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-2.5 py-1.5 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-2.5 py-1.5">
                        <Input
                          value={gl.prefix_code}
                          disabled={isCleared}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => onUpdateGlLine(idx, { prefix_code: e.target.value })}
                          className={cn("h-7 text-xs font-mono text-center", isCleared && LOCKED_INPUT_CLS)}
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-1">
                          <Input
                            value={gl.account_code}
                            disabled={isCleared}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const code = e.target.value
                              const found = lookups.accounts.find((a) => a.code === code.trim())
                              onUpdateGlLine(idx, {
                                account_code: code,
                                ...(found ? { account_name: found.name } : {}),
                              })
                            }}
                            className={cn("h-7 text-xs font-mono font-bold flex-1", isCleared && LOCKED_INPUT_CLS)}
                          />
                          {!isCleared && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onOpenAccountLookup(idx)}
                              className="h-7 px-1.5 text-[11px] shrink-0"
                            >
                              <Search className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <Input value={gl.account_name} disabled className={cn("h-7 text-xs", LOCKED_INPUT_CLS)} />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <Input
                          value={gl.cheque_no}
                          disabled={isCleared}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => onUpdateGlLine(idx, { cheque_no: e.target.value })}
                          className={cn("h-7 text-xs font-mono", isCleared && LOCKED_INPUT_CLS)}
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <Input
                          value={gl.narrative}
                          disabled={isCleared}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => onUpdateGlLine(idx, { narrative: e.target.value })}
                          className={cn("h-7 text-xs", isCleared && LOCKED_INPUT_CLS)}
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <Input
                          type="number"
                          step="0.01"
                          value={gl.debit_amount}
                          disabled={isCleared}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value) || 0
                            onUpdateGlLine(idx, { debit_amount: v, ...(v > 0 ? { credit_amount: 0 } : {}) })
                          }}
                          className={cn("h-7 text-xs font-mono text-right font-bold", isCleared && LOCKED_INPUT_CLS)}
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <Input
                          type="number"
                          step="0.01"
                          value={gl.credit_amount}
                          disabled={isCleared}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value) || 0
                            onUpdateGlLine(idx, { credit_amount: v, ...(v > 0 ? { debit_amount: 0 } : {}) })
                          }}
                          className={cn("h-7 text-xs font-mono text-right font-bold", isCleared && LOCKED_INPUT_CLS)}
                        />
                      </td>
                      {!isCleared && (
                        <td className="px-2 py-1.5 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onRemoveGlLine(idx)}
                            className="h-7 w-7 p-0 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <Badge
              variant="outline"
              className={
                isBalanced
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 font-semibold"
                  : "bg-rose-50 text-rose-700 border-rose-300 font-semibold"
              }
            >
              {isBalanced
                ? "ยอดบัญชีเดบิตและเครดิตสมดุลกันแล้ว"
                : `ยอดไม่สมดุล (ผลต่าง ${formatMoney(Math.abs(totalDr - totalCr))} บาท)`}
            </Badge>
            <div className="flex items-center gap-6">
              <span>
                รวมเดบิต: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatMoney(totalDr)}</strong> บาท
              </span>
              <span>
                รวมเครดิต: <strong className="font-mono text-blue-700 dark:text-blue-400">{formatMoney(totalCr)}</strong> บาท
              </span>
            </div>
          </div>
        </div>
      )}


      {/* แท็บที่ 3: แก้ไขข้อมูลเช็ค (สำหรับเช็คที่ยังไม่ขึ้นเงิน) */}
      {activeTab === "change" && (
        <div className="p-4">
          {isCleared ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-300 font-semibold">
              เช็คฉบับนี้ถูกบันทึกขึ้นเงินแล้ว ไม่สามารถแก้ไขข้อมูลเลขที่เช็คหรือธนาคารได้
            </div>
          ) : !form.cheque_no ? (
            <div className="text-center py-8 text-xs text-slate-500">
              กรุณาค้นหาและเลือกเช็คที่ต้องการแก้ไขข้อมูลก่อน
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* ข้อมูลเช็คเดิม */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                  ข้อมูลเช็คเดิมในระบบ
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 mb-1 block">เลขที่เช็คเดิม</label>
                    <Input value={form.cheque_no} disabled className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)} />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 mb-1 block">วันที่เช็คเดิม</label>
                    <Input value={form.cheque_date} disabled className={cn("h-7 text-xs font-mono", LOCKED_INPUT_CLS)} />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 mb-1 block">ชนิดนำฝากเดิม</label>
                    <Input
                      value={form.payin_type === "U" ? "ข้ามเขต" : "ในเขต"}
                      disabled
                      className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 mb-1 block">ธนาคารเดิม</label>
                    <Input
                      value={form.bank_code ? `${form.bank_code} — ${form.bank_name}` : ""}
                      disabled
                      className={cn("h-7 text-xs", LOCKED_INPUT_CLS)}
                    />
                  </div>
                </div>
              </div>

              {/* ข้อมูลเช็คใหม่ */}
              <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/20 dark:bg-amber-950/10 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-amber-800 dark:text-amber-300 border-b border-amber-200/70 dark:border-amber-800/60 pb-1.5">
                  ข้อมูลเช็คใหม่ที่ต้องการแก้ไข
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1 block">
                      สถานะเช็ค <span className="text-rose-600 font-bold">*</span>
                    </label>
                    <select
                      value={changeForm.cheque_status}
                      onChange={(e) => onChangeFormUpdate({ cheque_status: e.target.value })}
                      className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
                    >
                      <option value="E">แลกเปลี่ยนเช็ค</option>
                      <option value="O">เช็คในมือ</option>
                      <option value="P">นำเข้าบัญชี</option>
                      <option value="H">ระงับเช็ค</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1 block">
                      วันที่เช็คใหม่ <span className="text-rose-600 font-bold">*</span>
                    </label>
                    <div className={cn("rounded-md", errorField === "new_cheque_date" && ERR_INPUT_CLS)}>
                      <AS400DatePicker
                        value={changeForm.new_cheque_date}
                        onChange={(v) => onChangeFormUpdate({ new_cheque_date: v })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1 block">
                      ชนิดการนำฝากใหม่ <span className="text-rose-600 font-bold">*</span>
                    </label>
                    <select
                      value={changeForm.new_payin_type}
                      onChange={(e) => onChangeFormUpdate({ new_payin_type: e.target.value })}
                      className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium"
                    >
                      <option value="L">ในเขต</option>
                      <option value="U">ข้ามเขต</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1 block">
                      เลขที่เช็คใหม่ <span className="text-rose-600 font-bold">*</span>
                    </label>
                    <Input
                      value={changeForm.new_cheque_no}
                      maxLength={8}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => onChangeFormUpdate({ new_cheque_no: e.target.value })}
                      className={cn(
                        "h-7 text-xs font-mono font-bold",
                        errorField === "new_cheque_no" && ERR_INPUT_CLS
                      )}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1 block">
                      ธนาคารใหม่ <span className="text-rose-600 font-bold">*</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <select
                        value={changeForm.new_bank_code}
                        onChange={(e) => onChangeFormUpdate({ new_bank_code: e.target.value })}
                        className={cn(
                          "h-7 flex-1 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium",
                          errorField === "new_bank_code" && ERR_INPUT_CLS
                        )}
                      >
                        <option value="">-- เลือกธนาคาร --</option>
                        {lookups.banks.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOpenChangeBankLookup}
                        className="h-7 px-2 text-[11px] shrink-0"
                      >
                        <Search className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
