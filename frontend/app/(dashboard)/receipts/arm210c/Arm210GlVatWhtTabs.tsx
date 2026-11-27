"use client"

import React, { useState } from "react"
import { Layers, Plus, Receipt, RotateCcw, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"
import { Arm210GlLine, Arm210Lookups, Arm210VatRow, Arm210WhtRow } from "./types"

interface Arm210GlTabProps {
  glLines: Arm210GlLine[]
  isReadOnly: boolean
  isCancelled: boolean
  isGlCustomized: boolean
  errorField: string | null
  onUpdateGlField: (id: string, field: keyof Arm210GlLine, val: any) => void
  onAccountBlur: (id: string, accCode: string) => void
  onOpenAccountLookup: (lineId?: string) => void
  onDeleteGlLine: (id: string) => void
  onResetAutoGl: () => void
}

export function Arm210GlTab({
  glLines, isReadOnly, isCancelled, isGlCustomized, errorField,
  onUpdateGlField, onAccountBlur, onOpenAccountLookup, onDeleteGlLine, onResetAutoGl,
}: Arm210GlTabProps) {
  const [searchText, setSearchText] = useState("")
  const activeLines = glLines.filter((g) => (g.status || "A") === "A")
  const totDebit = activeLines.reduce((s, g) => s + (g.debit || 0), 0)
  const totCredit = activeLines.reduce((s, g) => s + (g.credit || 0), 0)
  const diff = Number((totDebit - totCredit).toFixed(2))
  const isBalanced = Math.abs(diff) < 0.01

  const displayed = glLines.filter((g) => {
    if (!searchText.trim()) return true
    const q = searchText.trim().toLowerCase()
    return (
      (g.account_code || "").toLowerCase().includes(q) ||
      (g.account_name || "").toLowerCase().includes(q) ||
      (g.description || "").toLowerCase().includes(q)
    )
  })

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="shrink-0 p-2 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isBalanced ? (
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 text-[11px] font-medium">
              ✓ ยอดเดบิตและเครดิตสมดุล
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 text-[11px] font-medium animate-pulse">
              ⚠ ยอดเดบิตและเครดิตไม่สมดุล (ผลต่าง: {formatCurrency(diff)} บาท)
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="ค้นหารหัสหรือชื่อบัญชี..."
            className="h-7 text-xs w-44 bg-white dark:bg-slate-900 border-slate-300"
          />
          {!isReadOnly && (
            <Button type="button" size="sm" onClick={() => onOpenAccountLookup()} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 gap-1 font-medium">
              <Plus className="w-3.5 h-3.5" /> เพิ่มรายการบัญชี
            </Button>
          )}
          {isGlCustomized && !isReadOnly && (
            <Button type="button" size="sm" variant="ghost" onClick={onResetAutoGl} className="text-xs h-7 px-2 text-slate-600 hover:bg-slate-100 gap-1">
              <RotateCcw className="w-3 h-3" /> คำนวณคู่บัญชีอัตโนมัติ
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700">
              <TableHead className="w-10 text-center px-1 py-1.5">#</TableHead>
              <TableHead className="w-24 text-center px-1.5 py-1.5">สาขา/แผนก</TableHead>
              <TableHead className="w-36 text-center px-1.5 py-1.5">รหัสบัญชี</TableHead>
              <TableHead className="min-w-[260px] text-left px-2 py-1.5">ชื่อบัญชี / คำอธิบาย</TableHead>
              <TableHead className="w-24 text-center px-1.5 py-1.5">เลขที่เช็ค</TableHead>
              <TableHead className="w-28 text-right px-2 py-1.5 font-bold">เดบิต (บาท)</TableHead>
              <TableHead className="w-28 text-right px-2 py-1.5 font-bold">เครดิต (บาท)</TableHead>
              <TableHead className="w-32 text-center px-1.5 py-1.5">เชื่อมโยงภาษี</TableHead>
              <TableHead className="w-20 text-center px-1 py-1.5">สถานะ</TableHead>
              {!isReadOnly && <TableHead className="w-10 text-center px-1 py-1.5">ลบ</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
            {displayed.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isReadOnly ? 9 : 10} className="text-center py-10 text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Layers className="w-6 h-6 text-slate-300" />
                    <span>ยังไม่มีรายการลงบัญชีแยกประเภท</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              displayed.map((g, idx) => (
                <TableRow key={g.id} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                  <TableCell className="text-center font-mono py-1 px-1 text-slate-500 text-[11px]">{idx + 1}</TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <Input
                      disabled={isReadOnly}
                      value={g.prefix_code || ""}
                      maxLength={6}
                      onChange={(e) => onUpdateGlField(g.id, "prefix_code", e.target.value)}
                      className="h-7 text-xs font-mono font-semibold text-center px-1 bg-white dark:bg-slate-800"
                    />
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <div className="relative flex items-center">
                      <Input
                        disabled={isReadOnly}
                        value={g.account_code || ""}
                        maxLength={7}
                        onChange={(e) => onUpdateGlField(g.id, "account_code", e.target.value)}
                        onBlur={(e) => onAccountBlur(g.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "F2" || e.key === "F4") {
                            e.preventDefault()
                            onOpenAccountLookup(g.id)
                          }
                        }}
                        className={cn(
                          "h-7 text-xs font-mono font-bold text-center pr-6 bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400",
                          errorField === `gl_acc_${g.id}` && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"
                        )}
                      />
                      {!isReadOnly && (
                        <button type="button" onClick={() => onOpenAccountLookup(g.id)} className="absolute right-1 text-blue-600 hover:text-blue-800 p-0.5">
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="py-1 px-1.5">
                    <div className="space-y-0.5">
                      <div
                        className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate"
                        title={g.account_name || ""}
                      >
                        {g.account_name || <span className="text-slate-400 font-normal">ไม่พบชื่อบัญชี</span>}
                      </div>
                      <Input
                        disabled={isReadOnly}
                        value={g.description || ""}
                        maxLength={60}
                        placeholder="คำอธิบายรายการ..."
                        onChange={(e) => onUpdateGlField(g.id, "description", e.target.value)}
                        className="h-6 text-[11px] text-slate-600 dark:text-slate-300 px-1.5 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <Input
                      disabled={isReadOnly}
                      value={g.cheque_no || ""}
                      maxLength={12}
                      onChange={(e) => onUpdateGlField(g.id, "cheque_no", e.target.value)}
                      className="h-7 text-xs font-mono text-center px-1 bg-white dark:bg-slate-800"
                    />
                  </TableCell>
                  <TableCell className="text-right px-1 py-1">
                    <Input
                      type="text"
                      disabled={isReadOnly}
                      value={g.debit_str !== undefined ? g.debit_str : (g.debit > 0 ? formatCurrency(g.debit) : "")}
                      onChange={(e) => {
                        const raw = e.target.value
                        const num = parseFloat(raw.replace(/,/g, "")) || 0
                        onUpdateGlField(g.id, "debit", num)
                        onUpdateGlField(g.id, "debit_str", raw)
                      }}
                      onFocus={(e) => {
                        e.target.select()
                        if (g.debit_str === undefined) onUpdateGlField(g.id, "debit_str", g.debit > 0 ? g.debit.toFixed(2) : "")
                      }}
                      onBlur={() => onUpdateGlField(g.id, "debit_str", undefined)}
                      className="h-7 text-xs text-right font-mono font-bold px-2 bg-white dark:bg-slate-800"
                    />
                  </TableCell>
                  <TableCell className="text-right px-1 py-1">
                    <Input
                      type="text"
                      disabled={isReadOnly}
                      value={g.credit_str !== undefined ? g.credit_str : (g.credit > 0 ? formatCurrency(g.credit) : "")}
                      onChange={(e) => {
                        const raw = e.target.value
                        const num = parseFloat(raw.replace(/,/g, "")) || 0
                        onUpdateGlField(g.id, "credit", num)
                        onUpdateGlField(g.id, "credit_str", raw)
                      }}
                      onFocus={(e) => {
                        e.target.select()
                        if (g.credit_str === undefined) onUpdateGlField(g.id, "credit_str", g.credit > 0 ? g.credit.toFixed(2) : "")
                      }}
                      onBlur={() => onUpdateGlField(g.id, "credit_str", undefined)}
                      className="h-7 text-xs text-right font-mono font-bold px-2 bg-white dark:bg-slate-800"
                    />
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <select
                      disabled={isReadOnly}
                      value={g.link_code || "N"}
                      onChange={(e) => onUpdateGlField(g.id, "link_code", e.target.value)}
                      className="h-7 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 w-full"
                    >
                      <option value="N">ไม่เชื่อมโยง</option>
                      <option value="2">ภาษีขาย</option>
                      <option value="1">ภาษีซื้อ</option>
                      <option value="5">หัก ณ ที่จ่าย</option>
                      <option value="6">ถูกหัก ณ ที่จ่าย</option>
                    </select>
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <select
                      disabled={isReadOnly}
                      value={isCancelled ? "I" : (g.status || "A")}
                      onChange={(e) => onUpdateGlField(g.id, "status", e.target.value)}
                      className={cn(
                        "h-7 text-xs font-semibold rounded border px-1 w-full",
                        isCancelled || g.status === "I" ? "bg-rose-50 text-rose-700 border-rose-300" : "bg-emerald-50 text-emerald-700 border-emerald-300"
                      )}
                    >
                      <option value="A">ปกติ</option>
                      <option value="I">ยกเลิก</option>
                    </select>
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="text-center px-1 py-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => onDeleteGlLine(g.id)} className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="shrink-0 p-2 px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
        <span className="text-slate-500 text-[11px]">* สามารถเพิ่มหรือปรับปรุงคู่บัญชีก่อนบันทึกได้ โดยยอดรวมเดบิตต้องเท่ากับเครดิต</span>
        <div className="flex items-center gap-4 font-mono font-bold">
          <span>รวมเดบิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(totDebit)}</strong></span>
          <span>รวมเครดิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(totCredit)}</strong></span>
          {!isBalanced && <span className="text-rose-600">ผลต่าง: {formatCurrency(diff)}</span>}
        </div>
      </div>
    </div>
  )
}


interface Arm210VatWhtTabProps {
  lookups: Arm210Lookups
  vatRecords: Arm210VatRow[]
  whtRecords: Arm210WhtRow[]
  isReadOnly: boolean
  errorField: string | null
  onAddVat: () => void
  onUpdateVat: (id: string, field: keyof Arm210VatRow, val: any) => void
  onDeleteVat: (id: string) => void
  onAddWht: (mode: "A" | "B" | "R") => void
  onUpdateWht: (id: string, field: keyof Arm210WhtRow, val: any) => void
  onDeleteWht: (id: string) => void
  onOpenWhtTypeLookup: (whtId: string) => void
}

export function Arm210VatWhtTab({
  lookups, vatRecords, whtRecords, isReadOnly, errorField,
  onAddVat, onUpdateVat, onDeleteVat,
  onAddWht, onUpdateWht, onDeleteWht, onOpenWhtTypeLookup,
}: Arm210VatWhtTabProps) {
  const errCls = (k: string) =>
    errorField === k ? "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700" : ""

  return (
    <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3 bg-slate-50/40 dark:bg-slate-900/20">
      {/* ส่วนที่ 1: ข้อมูลภาษีขาย / ภาษีซื้อ */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100 text-xs">
            <Receipt className="w-4 h-4 text-blue-600" />
            <span>รายละเอียดภาษีขาย / ใบกำกับภาษีที่ออกพร้อมรับเงิน</span>
            <span className="text-[11px] font-normal text-slate-500">({vatRecords.length} รายการ)</span>
          </div>
          {!isReadOnly && (
            <Button type="button" size="sm" variant="outline" onClick={onAddVat} className="h-6 text-[11px] px-2.5 gap-1">
              <Plus className="w-3 h-3" /> เพิ่มรายการภาษี
            </Button>
          )}
        </div>

        {vatRecords.length === 0 ? (
          <div className="text-center py-4 text-slate-400 text-xs">
            ไม่มีรายการภาษีขายเพิ่มเติม (ระบบจะสร้างให้อัตโนมัติเมื่อตัดใบกำกับค่าคอมมิชชั่นหรือรายการที่มีภาษีขาย)
          </div>
        ) : (
          <div className="space-y-2.5">
            {vatRecords.map((v, idx) => (
              <div key={v.id} className="rounded border border-slate-200 dark:border-slate-700 p-2.5 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] text-blue-700 dark:text-blue-400">รายการภาษีที่ {idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <select
                      disabled={isReadOnly}
                      value={v.status}
                      onChange={(e) => onUpdateVat(v.id, "status", e.target.value)}
                      className="h-6 text-[11px] rounded border border-slate-300 bg-white dark:bg-slate-800 px-1.5"
                    >
                      <option value="A">ปกติ</option>
                      <option value="I">ยกเลิก</option>
                    </select>
                    {!isReadOnly && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => onDeleteVat(v.id)} className="h-6 w-6 p-0 text-rose-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ประเภท</span>
                    <select
                      disabled={isReadOnly}
                      value={v.doc_code}
                      onChange={(e) => onUpdateVat(v.id, "doc_code", e.target.value)}
                      className="h-7 flex-1 rounded border border-slate-300 bg-white dark:bg-slate-800 px-1.5 text-xs"
                    >
                      <option value="112">ใบกำกับภาษีขาย</option>
                      <option value="115">ใบกำกับค่าคอมมิชชั่น/บริการ</option>
                      <option value="131">ใบเพิ่มหนี้</option>
                      <option value="151">ใบลดหนี้</option>
                      <option value="111">เชื่อมโยงลูกหนี้</option>
                    </select>
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">เลขที่ใบกำกับ</span>
                    <Input
                      disabled={isReadOnly}
                      value={v.tax_inv_no}
                      maxLength={15}
                      onChange={(e) => onUpdateVat(v.id, "tax_inv_no", e.target.value)}
                      className={cn("h-7 text-xs font-mono flex-1 bg-white dark:bg-slate-800", errCls(`vat_no_${v.id}`))}
                    />
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">วันที่ใบกำกับ</span>
                    <div className="flex-1">
                      <AS400DatePicker disabled={isReadOnly} value={v.tax_inv_date} onChange={(val) => onUpdateVat(v.id, "tax_inv_date", val)} />
                    </div>
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">สาขา / แผนก</span>
                    <Input disabled={isReadOnly} value={v.branch_code} maxLength={2} onChange={(e) => onUpdateVat(v.id, "branch_code", e.target.value)} className="h-7 w-12 text-center font-mono text-xs bg-white dark:bg-slate-800" />
                    <Input disabled={isReadOnly} value={v.dept_code} maxLength={2} onChange={(e) => onUpdateVat(v.id, "dept_code", e.target.value)} className="h-7 w-12 text-center font-mono text-xs bg-white dark:bg-slate-800" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">รหัสบัญชี</span>
                    <Input disabled={isReadOnly} value={v.account_code} maxLength={7} onChange={(e) => onUpdateVat(v.id, "account_code", e.target.value)} className="h-7 w-24 font-mono text-xs bg-white dark:bg-slate-800" />
                    <Input disabled={isReadOnly} value={v.account_name} maxLength={40} onChange={(e) => onUpdateVat(v.id, "account_name", e.target.value)} className="h-7 flex-1 text-xs bg-white dark:bg-slate-800" />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">สกุลเงิน</span>
                    <Input disabled={isReadOnly} value={v.currency_code} maxLength={3} onChange={(e) => onUpdateVat(v.id, "currency_code", e.target.value)} className="h-7 w-14 text-center font-mono text-xs bg-white dark:bg-slate-800" />
                    <Input type="number" step="0.0001" disabled={isReadOnly} value={v.exchange_rate} onChange={(e) => onUpdateVat(v.id, "exchange_rate", parseFloat(e.target.value) || 1)} className="h-7 flex-1 text-right font-mono text-xs bg-white dark:bg-slate-800" />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">มูลค่าก่อนภาษี</span>
                    <Input type="number" step="0.01" disabled={isReadOnly} value={v.amount} onChange={(e) => onUpdateVat(v.id, "amount", parseFloat(e.target.value) || 0)} className="h-7 flex-1 text-right font-mono font-bold text-xs bg-white dark:bg-slate-800" />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">อัตราภาษี</span>
                    <select disabled={isReadOnly} value={v.vat_type} onChange={(e) => onUpdateVat(v.id, "vat_type", e.target.value)} className="h-7 flex-1 rounded border border-slate-300 bg-white dark:bg-slate-800 px-1 text-xs">
                      {lookups.vat_types.map((vt) => (
                        <option key={vt.code} value={vt.code}>{vt.name} ({vt.rate}%)</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ยอดภาษี</span>
                    <Input type="number" step="0.01" disabled={isReadOnly} value={v.vat_amount} onChange={(e) => onUpdateVat(v.id, "vat_amount", parseFloat(e.target.value) || 0)} className="h-7 flex-1 text-right font-mono font-bold text-xs text-blue-700 bg-white dark:bg-slate-800" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ส่วนที่ 2: ข้อมูลภาษีหัก ณ ที่จ่าย และถูกหัก ณ ที่จ่าย */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100 text-xs">
            <Receipt className="w-4 h-4 text-amber-600" />
            <span>รายละเอียดภาษีหัก ณ ที่จ่าย และภาษีถูกหัก ณ ที่จ่าย</span>
            <span className="text-[11px] font-normal text-slate-500">({whtRecords.length} รายการ)</span>
          </div>
          {!isReadOnly && (
            <div className="flex items-center gap-1.5">
              <Button type="button" size="sm" variant="outline" onClick={() => onAddWht("R")} className="h-6 text-[11px] px-2.5 gap-1">
                <Plus className="w-3 h-3" /> เพิ่มรายการถูกหัก ณ ที่จ่าย
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => onAddWht("B")} className="h-6 text-[11px] px-2.5 gap-1">
                <Plus className="w-3 h-3" /> เพิ่มรายการออกหนังสือรับรอง 50 ทวิ
              </Button>
            </div>
          )}
        </div>

        {whtRecords.length === 0 ? (
          <div className="text-center py-4 text-slate-400 text-xs">
            ไม่มีรายการภาษีหัก ณ ที่จ่าย
          </div>
        ) : (
          <div className="space-y-2.5">
            {whtRecords.map((w, idx) => (
              <div key={w.id} className="rounded border border-amber-200 dark:border-amber-900/60 p-2.5 bg-amber-50/30 dark:bg-amber-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] text-amber-800 dark:text-amber-300">
                    รายการหัก ณ ที่จ่ายที่ {idx + 1} ({w.wht_mode === "R" ? "ถูกหัก ณ ที่จ่าย" : w.wht_mode === "A" ? "ภ.ง.ด.3" : "ภ.ง.ด.53"})
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      disabled={isReadOnly}
                      value={w.wht_mode}
                      onChange={(e) => onUpdateWht(w.id, "wht_mode", e.target.value)}
                      className="h-6 text-[11px] rounded border border-slate-300 bg-white dark:bg-slate-800 px-1.5"
                    >
                      <option value="R">ถูกหัก ณ ที่จ่าย</option>
                      <option value="B">ออกหัก ณ ที่จ่าย (ภ.ง.ด.53)</option>
                      <option value="A">ออกหัก ณ ที่จ่าย (ภ.ง.ด.3)</option>
                    </select>
                    {!isReadOnly && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => onDeleteWht(w.id)} className="h-6 w-6 p-0 text-rose-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ชื่อผู้ถูกหัก/ผู้จ่าย</span>
                    <Input disabled={isReadOnly} value={w.payee_name} maxLength={50} onChange={(e) => onUpdateWht(w.id, "payee_name", e.target.value)} className={cn("h-7 flex-1 text-xs bg-white dark:bg-slate-800", errCls(`wht_name_${w.id}`))} />
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">เลขผู้เสียภาษี/อ้างอิง</span>
                    <Input disabled={isReadOnly} value={w.tax_id} maxLength={15} onChange={(e) => onUpdateWht(w.id, "tax_id", e.target.value)} className={cn("h-7 flex-1 font-mono text-xs bg-white dark:bg-slate-800", errCls(`wht_tax_${w.id}`))} />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">วันที่จ่าย/รับ</span>
                    <div className="flex-1"><AS400DatePicker disabled={isReadOnly} value={w.pay_date} onChange={(val) => onUpdateWht(w.id, "pay_date", val)} /></div>
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">วันที่หนังสือรับรอง</span>
                    <div className="flex-1"><AS400DatePicker disabled={isReadOnly} value={w.cert_date} onChange={(val) => onUpdateWht(w.id, "cert_date", val)} /></div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-6 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ที่อยู่ 1</span>
                    <Input disabled={isReadOnly} value={w.address1} maxLength={50} onChange={(e) => onUpdateWht(w.id, "address1", e.target.value)} className={cn("h-7 flex-1 text-xs bg-white dark:bg-slate-800", errCls(`wht_adr_${w.id}`))} />
                  </div>
                  <div className="md:col-span-6 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ที่อยู่ 2</span>
                    <Input disabled={isReadOnly} value={w.address2} maxLength={50} onChange={(e) => onUpdateWht(w.id, "address2", e.target.value)} className="h-7 flex-1 text-xs bg-white dark:bg-slate-800" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ประเภทเงินได้</span>
                    <Input disabled={isReadOnly} value={w.income_type} maxLength={2} onChange={(e) => onUpdateWht(w.id, "income_type", e.target.value)} className="h-7 w-12 font-mono text-center text-xs bg-white dark:bg-slate-800" />
                    <Input disabled value={w.income_type_name} className="h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-800" />
                    {!isReadOnly && (
                      <Button type="button" size="sm" onClick={() => onOpenWhtTypeLookup(w.id)} className="h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px]">ค้นหา</Button>
                    )}
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">อัตรา (%)</span>
                    <Input type="number" step="0.1" disabled={isReadOnly} value={w.wht_rate} onChange={(e) => onUpdateWht(w.id, "wht_rate", parseFloat(e.target.value) || 0)} className="h-7 flex-1 text-right font-mono text-xs bg-white dark:bg-slate-800" />
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ฐานเงินได้ (ก่อนภาษี)</span>
                    <Input
                      type="text"
                      disabled
                      value={formatCurrency(w.base_amount || 0)}
                      className="h-7 flex-1 text-right font-mono font-bold text-xs text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600 shrink-0">ยอดภาษีหัก ณ ที่จ่าย</span>
                    <Input
                      type="text"
                      disabled
                      value={formatCurrency(w.wht_amount || 0)}
                      className="h-7 flex-1 text-right font-mono font-bold text-xs text-amber-700 dark:text-amber-400 bg-slate-50 dark:bg-slate-800/80 cursor-not-allowed disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
