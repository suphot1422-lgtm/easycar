"use client"

import React, { useState } from "react"
import { Plus, Search, Trash2, FileText, CheckCircle2, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { Apm210Lookups, GlEntryLine, LookupOption, VatLinkData, formatMoney } from "./types"
import { Apm210VatModal } from "./Apm210VatModal"

interface GlStepProps {
  glEntries: GlEntryLine[]
  lookups: Apm210Lookups
  defaultPrefix: string
  defaultNarrative: string
  defaultVendor: string
  defaultDate: string
  glSearchText: string
  isCanceledDoc?: boolean
  onChangeEntries: (entries: GlEntryLine[]) => void
  onRequestLookup: (
    title: string,
    items: LookupOption[],
    onPick: (item: LookupOption) => void,
    asyncSearchUrl?: string
  ) => void
}

function GlAmountCell({
  value,
  disabled = false,
  onCommit,
}: {
  value: number
  disabled?: boolean
  onCommit: (v: number) => void
}) {
  return (
    <AS400AmountInput
      value={value}
      disabled={disabled}
      onChange={(v) => onCommit(Math.round(v * 100) / 100)}
      className={cn(
        "h-7 text-xs font-bold px-2 w-full",
        disabled
          ? "!bg-transparent !border-transparent !shadow-none !text-rose-700 dark:!text-rose-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
          : "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
      )}
    />
  )
}

export function Apm210GlStep({
  glEntries,
  lookups,
  defaultPrefix,
  defaultNarrative,
  defaultVendor,
  defaultDate,
  glSearchText,
  isCanceledDoc = false,
  onChangeEntries,
  onRequestLookup,
}: GlStepProps) {
  const [vatRowIdx, setVatRowIdx] = useState<number | null>(null)
  const [vatDraft, setVatDraft] = useState<VatLinkData | null>(null)

  const totalDr = glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
  const totalCr = glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)
  const diff = Math.round((totalDr - totalCr) * 100) / 100
  const isBalanced = Math.abs(diff) < 0.01

  const updateRow = (idx: number, patch: Partial<GlEntryLine>) => {
    const next = [...glEntries]
    next[idx] = { ...next[idx], ...patch }
    onChangeEntries(next)
  }

  const removeRow = (idx: number) => {
    onChangeEntries(
      glEntries.filter((_, i) => i !== idx).map((g, i) => ({ ...g, seq_no: i + 1 }))
    )
  }

  const openVatModal = (idx: number, flagOverride?: string) => {
    const row = glEntries[idx]
    const flag = flagOverride || row.link_flag || "1"
    const amt = row.debit_amount > 0 ? row.debit_amount : row.credit_amount
    const brn = (row.prefix_code || defaultPrefix).slice(0, 2) || "00"
    const dep = (row.prefix_code || defaultPrefix).slice(2, 4) || "00"
    const vatTypeCode = flag === "2" ? "7" : "1"
    const vt = lookups.vat_types.find((v) => v.code === vatTypeCode)
    const pct = vt?.rate ?? 7
    setVatRowIdx(idx)
    setVatDraft(
      row.vat_link || {
        action_type: "A",
        record_type: "1",
        branch_code: brn,
        department: dep,
        tax_invoice_no: "",
        tax_invoice_date: defaultDate,
        vendor_code: defaultVendor,
        account_code: row.account_code,
        serial_no: "",
        currency_code: "BHT",
        currency_rate: 1.0,
        currency_amount: amt,
        amount_bht: amt,
        vat_flag: "Y",
        vat_type: vatTypeCode,
        vat_percent: pct,
        vat_amount: Math.round(amt * (pct / 100) * 100) / 100,
      }
    )
  }

  const q = glSearchText.trim().toLowerCase()
  const displayed = q
    ? glEntries
        .map((g, idx) => ({ g, idx }))
        .filter(
          ({ g }) =>
            (g.account_code || "").toLowerCase().includes(q) ||
            (g.account_name || "").toLowerCase().includes(q) ||
            (g.narrative || "").toLowerCase().includes(q)
        )
    : glEntries.map((g, idx) => ({ g, idx }))

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
            <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800">
              <TableHead className="w-10 text-center px-1 py-1.5">ลำดับ</TableHead>
              <TableHead className="w-24 text-center px-1.5 py-1.5">สาขา/แผนก</TableHead>
              <TableHead className="w-40 text-center px-1.5 py-1.5">รหัสผังบัญชี</TableHead>
              <TableHead className="min-w-[200px] text-left px-2 py-1.5">ชื่อบัญชี / คำอธิบายรายการ</TableHead>
              <TableHead className="w-24 text-center px-1.5 py-1.5">เลขที่เช็ค</TableHead>
              <TableHead className="w-28 text-right px-2 py-1.5 font-bold">เดบิต (บาท)</TableHead>
              <TableHead className="w-28 text-right px-2 py-1.5 font-bold">เครดิต (บาท)</TableHead>
              <TableHead className="w-36 text-center px-1.5 py-1.5">เชื่อมโยงภาษี</TableHead>
              <TableHead className="w-16 text-center px-1 py-1.5">สถานะ</TableHead>
              <TableHead className="w-10 text-center px-1 py-1.5">ลบ</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {displayed.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-10 text-slate-400 font-sans">
                  {glEntries.length === 0 ? "ยังไม่มีรายการลงบัญชี" : "ไม่พบรายการตามคำค้นหา"}
                </TableCell>
              </TableRow>
            ) : (
              displayed.map(({ g, idx }) => (
                <TableRow
                  key={idx}
                  className={cn(
                    "divide-x divide-slate-100 dark:divide-slate-800/60",
                    isCanceledDoc
                      ? "bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 font-semibold"
                      : "hover:bg-slate-50/70"
                  )}
                >
                  <TableCell className={cn("text-center py-1 px-1 text-[11px]", isCanceledDoc ? "text-rose-700 dark:text-rose-400" : "text-slate-500")}>
                    {idx + 1}
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <Input
                      value={g.prefix_code}
                      disabled={isCanceledDoc}
                      maxLength={6}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => updateRow(idx, { prefix_code: e.target.value })}
                      className={cn(
                        "h-7 text-xs font-mono font-semibold text-center px-1 w-full",
                        isCanceledDoc
                          ? "!bg-transparent !border-transparent !shadow-none !text-rose-700 dark:!text-rose-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          : "bg-white dark:bg-slate-800"
                      )}
                    />
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <div className="relative flex items-center">
                      <Input
                        value={g.account_code}
                        disabled={isCanceledDoc}
                        maxLength={12}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const code = e.target.value
                          const acc = lookups.accounts.find((a) => a.code === code.trim())
                          updateRow(idx, {
                            account_code: code,
                            account_name: acc?.name || g.account_name,
                            narrative: g.narrative || acc?.name || "",
                          })
                        }}
                        onKeyDown={(e) => {
                          if (!isCanceledDoc && (e.key === "F2" || e.key === "F4")) {
                            e.preventDefault()
                            onRequestLookup("ค้นหารหัสผังบัญชี", lookups.accounts, (item) =>
                              updateRow(idx, {
                                account_code: item.code,
                                account_name: item.name,
                                narrative: g.narrative || item.name,
                              })
                            )
                          }
                        }}
                        className={cn(
                          "h-7 text-xs font-mono font-bold text-center w-full",
                          isCanceledDoc
                            ? "px-1 !bg-transparent !border-transparent !shadow-none !text-rose-700 dark:!text-rose-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            : "pr-7 bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400"
                        )}
                      />
                      {!isCanceledDoc && (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestLookup("ค้นหารหัสผังบัญชี", lookups.accounts, (item) =>
                              updateRow(idx, {
                                account_code: item.code,
                                account_name: item.name,
                                narrative: g.narrative || item.name,
                              })
                            )
                          }
                          className="absolute right-1 text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-left px-1.5 py-1 font-sans">
                    <Input
                      value={g.narrative ?? ""}
                      disabled={isCanceledDoc}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => updateRow(idx, { narrative: e.target.value })}
                      className={cn(
                        "h-7 text-xs w-full font-sans",
                        isCanceledDoc
                          ? "!bg-transparent !border-transparent !shadow-none !text-rose-700 dark:!text-rose-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          : "bg-white dark:bg-slate-800"
                      )}
                    />
                  </TableCell>
                  <TableCell className="text-center px-1 py-1">
                    <Input
                      value={g.cheque_no || ""}
                      disabled={isCanceledDoc}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => updateRow(idx, { cheque_no: e.target.value })}
                      className={cn(
                        "h-7 text-xs font-mono text-center w-full",
                        isCanceledDoc
                          ? "!bg-transparent !border-transparent !shadow-none !text-rose-700 dark:!text-rose-400 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          : "bg-white dark:bg-slate-800"
                      )}
                    />
                  </TableCell>
                  <TableCell className="px-1 py-1">
                    <GlAmountCell
                      value={Number(g.debit_amount || 0)}
                      disabled={isCanceledDoc}
                      onCommit={(v) =>
                        updateRow(idx, { debit_amount: v, credit_amount: v > 0 ? 0 : g.credit_amount })
                      }
                    />
                  </TableCell>
                  <TableCell className="px-1 py-1">
                    <GlAmountCell
                      value={Number(g.credit_amount || 0)}
                      disabled={isCanceledDoc}
                      onCommit={(v) =>
                        updateRow(idx, { credit_amount: v, debit_amount: v > 0 ? 0 : g.debit_amount })
                      }
                    />
                  </TableCell>
                  <TableCell className="px-1 py-1 font-sans">
                    <div className="flex items-center gap-1">
                      <select
                        value={g.link_flag || "N"}
                        disabled={isCanceledDoc}
                        onChange={(e) => {
                          const fl = e.target.value
                          updateRow(idx, {
                            link_flag: fl,
                            vat_link: fl === "N" ? null : g.vat_link,
                          })
                          if (fl !== "N") openVatModal(idx, fl)
                        }}
                        className={cn(
                          "h-7 text-[11px] border rounded px-1 flex-1",
                          isCanceledDoc
                            ? "bg-transparent border-transparent text-rose-700 dark:text-rose-400 font-semibold opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                            : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        )}
                      >
                        <option value="N">ไม่เชื่อมโยง</option>
                        <option value="1">ภาษีซื้อ</option>
                        <option value="2">ภาษีขาย</option>
                      </select>
                      {!isCanceledDoc && (g.link_flag === "1" || g.link_flag === "2") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openVatModal(idx)}
                          className={cn(
                            "h-7 px-1.5 text-[11px] shrink-0",
                            g.vat_link?.tax_invoice_no
                              ? "border-emerald-300 text-emerald-700 bg-emerald-50"
                              : "border-amber-300 text-amber-700 bg-amber-50"
                          )}
                        >
                          <FileText className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center px-1 py-1 font-sans">
                    {isCanceledDoc ? (
                      <Badge
                        variant="outline"
                        className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 text-[10px]"
                      >
                        ยกเลิก
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 text-[10px]"
                      >
                        ปกติ
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-center px-0.5 py-1">
                    {!isCanceledDoc && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeRow(idx)}
                        className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* แถบสรุปด้านล่างตารางลงบัญชี */}
      <div className="shrink-0 p-2 px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
        <div className="flex items-center gap-2">
          {isBalanced ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" /> ยอดเดบิตและเครดิตสมดุล
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold text-[11px]">
              <AlertTriangle className="w-3.5 h-3.5" /> ยอดเดบิตและเครดิตไม่สมดุล (ผลต่าง {formatMoney(diff)} บาท)
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 font-mono font-bold text-xs">
          <span>
            รวมเดบิต: <strong className="text-blue-700 dark:text-blue-400">{formatMoney(totalDr)}</strong>
          </span>
          <span>
            รวมเครดิต: <strong className="text-blue-700 dark:text-blue-400">{formatMoney(totalCr)}</strong>
          </span>
        </div>
      </div>

      <Apm210VatModal
        open={vatRowIdx !== null && vatDraft !== null}
        linkFlag={vatRowIdx !== null ? glEntries[vatRowIdx]?.link_flag || "1" : "1"}
        initialDraft={vatDraft}
        lookups={lookups}
        onClose={() => {
          setVatRowIdx(null)
          setVatDraft(null)
        }}
        onSave={(saved) => {
          if (vatRowIdx !== null) {
            updateRow(vatRowIdx, { vat_link: saved })
          }
          setVatRowIdx(null)
          setVatDraft(null)
        }}
        onRequestLookup={onRequestLookup}
      />
    </div>
  )
}
