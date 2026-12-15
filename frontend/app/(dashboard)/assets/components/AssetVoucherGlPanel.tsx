"use client"

import { useState } from "react"
import { RefreshCw, Plus, Search, Trash2, CheckCircle2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import type { GlJournalLine } from "./AssetVoucherGlStep"

export interface GlAccountOption {
  code: string
  name: string
}

interface AssetVoucherGlPanelProps {
  glLines: GlJournalLine[]
  onChangeGlLines: (lines: GlJournalLine[]) => void
  accounts: GlAccountOption[]
  defaultPrefix: string
  defaultNarration: string
  onAutoPreview: () => void | Promise<void>
  loadingPreview?: boolean
  readOnly?: boolean
}

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function AssetVoucherGlPanel({
  glLines,
  onChangeGlLines,
  accounts,
  defaultPrefix,
  defaultNarration,
  onAutoPreview,
  loadingPreview = false,
  readOnly = false,
}: AssetVoucherGlPanelProps) {
  const [accPickerIdx, setAccPickerIdx] = useState<number | null>(null)
  const [accSearch, setAccSearch] = useState("")

  const totalDr = glLines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const totalCr = glLines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
  const diff = Math.abs(totalDr - totalCr)
  const balanced = glLines.length > 0 && diff < 0.01

  const updateLine = (idx: number, patch: Partial<GlJournalLine>) => {
    const next = [...glLines]
    next[idx] = { ...next[idx], ...patch }
    onChangeGlLines(next)
  }

  const addLine = () => {
    onChangeGlLines([
      ...glLines,
      {
        seq: glLines.length + 1,
        status: "A",
        prefix: defaultPrefix,
        account_code: "",
        account_name: "",
        debit: 0,
        credit: 0,
        narration: defaultNarration,
        ref_vendor: "",
        cheque_no: "",
      },
    ])
  }

  const removeLine = (idx: number) => {
    onChangeGlLines(glLines.filter((_, i) => i !== idx).map((l, i) => ({ ...l, seq: i + 1 })))
  }

  const filteredAccounts = accounts.filter((a) => {
    const q = accSearch.trim().toLowerCase()
    return !q || a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
  })

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-400">
            เดบิต: <strong className="font-mono text-slate-900 dark:text-white tabular-nums">{fmt(totalDr)}</strong>
          </span>
          <span className="font-medium text-slate-600 dark:text-slate-400">
            เครดิต: <strong className="font-mono text-slate-900 dark:text-white tabular-nums">{fmt(totalCr)}</strong>
          </span>
          {glLines.length > 0 && (
            balanced ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-semibold">
                <CheckCircle2 className="w-3 h-3" /> สมดุล
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 px-2 py-0.5 text-[11px] font-semibold">
                <AlertCircle className="w-3 h-3" /> ไม่สมดุล (ต่าง {fmt(diff)})
              </span>
            )
          )}
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onAutoPreview}
              disabled={loadingPreview}
              className="h-7 px-2.5 text-xs border-sky-200 text-sky-700 hover:bg-sky-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loadingPreview ? "animate-spin" : ""}`} />
              ดึงคู่บัญชีอัตโนมัติ
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={addLine} className="h-7 px-2.5 text-xs">
              <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มบรรทัดบัญชี
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {glLines.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-xs text-slate-400">
            <p>ยังไม่มีรายการลงบัญชีแยกประเภท</p>
            {!readOnly && (
              <p className="mt-1">กดปุ่ม &ldquo;ดึงคู่บัญชีอัตโนมัติ&rdquo; หรือ &ldquo;+ เพิ่มบรรทัดบัญชี&rdquo; เพื่อสร้างรายการ</p>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900">
              <TableRow className="border-b border-slate-200 dark:border-slate-800">
                <TableHead className="w-10 text-center text-[11px] font-semibold text-slate-600 dark:text-slate-400">#</TableHead>
                <TableHead className="w-24 text-[11px] font-semibold text-slate-600 dark:text-slate-400">หน่วยงาน</TableHead>
                <TableHead className="w-36 text-[11px] font-semibold text-slate-600 dark:text-slate-400">รหัสบัญชี</TableHead>
                <TableHead className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ชื่อบัญชี</TableHead>
                <TableHead className="w-32 text-right text-[11px] font-semibold text-slate-600 dark:text-slate-400">เดบิต</TableHead>
                <TableHead className="w-32 text-right text-[11px] font-semibold text-slate-600 dark:text-slate-400">เครดิต</TableHead>
                <TableHead className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">คำอธิบายรายการ</TableHead>
                {!readOnly && <TableHead className="w-10 text-center text-[11px] font-semibold text-slate-600 dark:text-slate-400">ลบ</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {glLines.map((ln, idx) => (
                <TableRow key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <TableCell className="text-center font-mono text-xs text-slate-400 py-1.5">{idx + 1}</TableCell>
                  <TableCell className="py-1.5">
                    <Input
                      value={ln.prefix}
                      readOnly={readOnly}
                      onChange={(e) => updateLine(idx, { prefix: e.target.value })}
                      className="h-7 text-xs font-mono"
                    />
                  </TableCell>
                  <TableCell className="py-1.5">
                    <div className="flex items-center gap-1">
                      <Input
                        value={ln.account_code}
                        readOnly={readOnly}
                        onChange={(e) => {
                          const code = e.target.value
                          const found = accounts.find((a) => a.code === code.trim())
                          updateLine(idx, { account_code: code, account_name: found ? found.name : ln.account_name })
                        }}
                        className="h-7 text-xs font-mono flex-1 min-w-0"
                      />
                      {!readOnly && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setAccSearch("")
                            setAccPickerIdx(idx)
                          }}
                          className="h-7 px-1.5 shrink-0"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-700 dark:text-slate-300 py-1.5 max-w-[200px] truncate">
                    {ln.account_name || "-"}
                  </TableCell>
                  <TableCell className="py-1.5">
                    <AS400AmountInput
                      value={ln.debit}
                      decimals={2}
                      readOnly={readOnly}
                      onChange={(v) => updateLine(idx, { debit: v, ...(v > 0 ? { credit: 0 } : {}) })}
                      className="h-7 text-xs font-mono text-right tabular-nums"
                    />
                  </TableCell>
                  <TableCell className="py-1.5">
                    <AS400AmountInput
                      value={ln.credit}
                      decimals={2}
                      readOnly={readOnly}
                      onChange={(v) => updateLine(idx, { credit: v, ...(v > 0 ? { debit: 0 } : {}) })}
                      className="h-7 text-xs font-mono text-right tabular-nums"
                    />
                  </TableCell>
                  <TableCell className="py-1.5">
                    <Input
                      value={ln.narration}
                      readOnly={readOnly}
                      onChange={(e) => updateLine(idx, { narration: e.target.value })}
                      className="h-7 text-xs"
                    />
                  </TableCell>
                  {!readOnly && (
                    <TableCell className="text-center py-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeLine(idx)}
                        className="h-7 w-7 p-0 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={accPickerIdx !== null} onOpenChange={(o) => !o && setAccPickerIdx(null)}>
        <DialogContent className="max-w-2xl" showClose={false}>
          <DialogHeader className="bg-slate-900 text-white px-5 py-3 -mx-6 -mt-6 rounded-t-lg">
            <DialogTitle className="text-sm font-semibold text-white">ค้นหาผังบัญชีแยกประเภท (F4)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <Input
              value={accSearch}
              onChange={(e) => setAccSearch(e.target.value)}
              placeholder="พิมพ์รหัสบัญชีหรือชื่อบัญชี..."
              className="h-8 text-xs"
              autoFocus
            />
            <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-md">
              <Table>
                <TableHeader className="sticky top-0 bg-slate-50 dark:bg-slate-900">
                  <TableRow>
                    <TableHead className="w-28 text-xs">รหัสบัญชี</TableHead>
                    <TableHead className="text-xs">ชื่อบัญชี</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAccounts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center text-xs text-slate-400 py-6">
                        ไม่พบผังบัญชีที่ตรงกับคำค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAccounts.map((a) => (
                      <TableRow
                        key={a.code}
                        onClick={() => {
                          if (accPickerIdx !== null) {
                            updateLine(accPickerIdx, { account_code: a.code, account_name: a.name })
                          }
                          setAccPickerIdx(null)
                        }}
                        className="cursor-pointer hover:bg-rose-50/70 dark:hover:bg-rose-950/30"
                      >
                        <TableCell className="font-mono text-xs text-rose-600 font-semibold py-1.5">{a.code}</TableCell>
                        <TableCell className="text-xs py-1.5">{a.name}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => setAccPickerIdx(null)} className="h-7 text-xs">
                ปิดหน้าต่าง (F12)
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
