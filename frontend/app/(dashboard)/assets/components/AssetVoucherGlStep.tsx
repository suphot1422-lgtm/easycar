"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ArrowLeft, Save, Plus, Trash2, Search, AlertCircle } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

export interface GlJournalLine {
  seq: number
  status: string
  prefix: string
  account_code: string
  account_name: string
  debit: number
  credit: number
  narration: string
  cheque_no?: string
  ref_vendor?: string
}

interface AssetVoucherGlStepProps {
  title: string
  docNoLabel: string
  docDate: string
  description: string
  glLines: GlJournalLine[]
  setGlLines: React.Dispatch<React.SetStateAction<GlJournalLine[]>>
  accounts: { code: string; name: string }[]
  saving: boolean
  formError: string | null
  onBack: () => void
  onConfirmSave: () => void
}

export function AssetVoucherGlStep({
  title,
  docNoLabel,
  docDate,
  description,
  glLines,
  setGlLines,
  accounts,
  saving,
  formError,
  onBack,
  onConfirmSave,
}: AssetVoucherGlStepProps) {
  const [accModalIdx, setAccModalIdx] = useState<number | null>(null)
  const [accSearch, setAccSearch] = useState("")

  const activeLines = glLines.filter((l) => l.status === "A")
  const totalDebit = activeLines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const totalCredit = activeLines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
  const diff = Math.round((totalDebit - totalCredit) * 100) / 100
  const isBalanced = Math.abs(diff) < 0.01 && activeLines.length > 0

  const updateLine = (idx: number, patch: Partial<GlJournalLine>) => {
    setGlLines((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
  }

  const addLine = () => {
    setGlLines((prev) => [
      ...prev,
      {
        seq: prev.length + 1,
        status: "A",
        prefix: prev[0]?.prefix || "0000",
        account_code: accounts[0]?.code || "250000",
        account_name: accounts[0]?.name || "",
        debit: 0,
        credit: 0,
        narration: description || title,
      },
    ])
  }

  const filteredAccounts = accounts.filter(
    (a) =>
      a.code.toLowerCase().includes(accSearch.trim().toLowerCase()) ||
      a.name.toLowerCase().includes(accSearch.trim().toLowerCase())
  )

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border px-4 py-2.5 rounded-lg flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">{title} — ตรวจสอบและปรับปรุงคู่บัญชีแยกประเภท</h2>
          <p className="text-[11px] text-muted-foreground">
            เลขที่ใบสำคัญอ้างอิง: <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{docNoLabel}</span> | วันที่:{" "}
            <span className="font-mono font-semibold text-foreground">{docDate}</span> | รายการ:{" "}
            <span className="text-foreground font-medium">{description || "-"}</span>
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addLine} className="h-7 text-xs">
          <Plus className="h-3.5 w-3.5 mr-1" />
          เพิ่มบรรทัดบัญชี
        </Button>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800/80">
            <TableRow className="h-8 text-[11px] font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="w-24">รหัสหน่วยงาน</TableHead>
              <TableHead className="w-36">รหัสบัญชี</TableHead>
              <TableHead>ชื่อบัญชี / คำอธิบายรายการ</TableHead>
              <TableHead className="w-32 text-right">เดบิต (บาท)</TableHead>
              <TableHead className="w-32 text-right">เครดิต (บาท)</TableHead>
              <TableHead className="w-16 text-center">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {glLines.map((ln, idx) => (
              <TableRow key={idx} className={cn("h-9 text-xs", ln.status === "I" && "opacity-45 bg-slate-50")}>
                <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                <TableCell>
                  <Input
                    value={ln.prefix}
                    onChange={(e) => updateLine(idx, { prefix: e.target.value })}
                    maxLength={6}
                    className="h-7 text-xs font-mono"
                  />
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Input
                      value={ln.account_code}
                      onChange={(e) => {
                        const code = e.target.value
                        const found = accounts.find((a) => a.code === code)
                        updateLine(idx, { account_code: code, account_name: found?.name || ln.account_name })
                      }}
                      className="h-7 text-xs font-mono font-bold"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setAccModalIdx(idx)}
                      className="h-7 px-1.5"
                      title="ค้นหาผังบัญชี (F4)"
                    >
                      <Search className="h-3 w-3" />
                    </Button>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[260px]">
                    {ln.account_name || "-"}
                  </div>
                  <Input
                    value={ln.narration}
                    onChange={(e) => updateLine(idx, { narration: e.target.value })}
                    className="h-6 text-[11px] mt-0.5 text-slate-500"
                    maxLength={60}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    step="0.01"
                    value={ln.debit}
                    onChange={(e) =>
                      updateLine(idx, {
                        debit: parseFloat(e.target.value) || 0,
                        credit: parseFloat(e.target.value) > 0 ? 0 : ln.credit,
                      })
                    }
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono text-right font-bold"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    step="0.01"
                    value={ln.credit}
                    onChange={(e) =>
                      updateLine(idx, {
                        credit: parseFloat(e.target.value) || 0,
                        debit: parseFloat(e.target.value) > 0 ? 0 : ln.debit,
                      })
                    }
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono text-right font-bold"
                  />
                </TableCell>
                <TableCell className="text-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => updateLine(idx, { status: ln.status === "A" ? "I" : "A" })}
                    className={cn("h-7 px-2 text-xs", ln.status === "A" ? "text-rose-600" : "text-emerald-600")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-6">
            <span>
              รวมเดบิต: <strong className="font-mono text-slate-900 dark:text-white">฿{formatCurrency(totalDebit)}</strong>
            </span>
            <span>
              รวมเครดิต: <strong className="font-mono text-slate-900 dark:text-white">฿{formatCurrency(totalCredit)}</strong>
            </span>
            <span className={cn("font-mono font-bold", isBalanced ? "text-emerald-600" : "text-rose-600")}>
              ผลต่าง: ฿{formatCurrency(diff)} {isBalanced ? "(สมดุล)" : "(ไม่สมดุล)"}
            </span>
          </div>
        </div>
      </div>

      {formError && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-3">
        <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={saving} className="h-8 px-4 text-xs">
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          กลับไปแก้ไขรายการ (F12)
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={onConfirmSave}
          disabled={saving || !isBalanced}
          className="h-8 px-5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs"
        >
          <Save className="h-3.5 w-3.5 mr-1.5" />
          {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกใบสำคัญและลงบัญชี (Enter)"}
        </Button>
      </div>

      <Dialog open={accModalIdx !== null} onOpenChange={(o) => !o && setAccModalIdx(null)}>
        <DialogContent showClose={false} className="max-w-lg bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
          <DialogHeader className="bg-slate-900 text-white p-3 px-4 shrink-0">
            <DialogTitle className="text-xs font-bold text-white">ค้นหาผังบัญชีแยกประเภท (F4)</DialogTitle>
          </DialogHeader>
          <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
            <Input
              value={accSearch}
              onChange={(e) => setAccSearch(e.target.value)}
              aria-label="ค้นหารหัสบัญชีหรือชื่อบัญชี"
              className="h-8 text-xs shrink-0"
              autoFocus
            />
            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded divide-y max-h-64">
              {filteredAccounts.map((a) => (
                <div
                  key={a.code}
                  onClick={() => {
                    if (accModalIdx !== null) {
                      updateLine(accModalIdx, { account_code: a.code, account_name: a.name })
                    }
                    setAccModalIdx(null)
                  }}
                  className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer flex justify-between gap-2"
                >
                  <span className="font-mono font-bold text-rose-700">{a.code}</span>
                  <span className="truncate text-right">{a.name}</span>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter className="p-2.5 bg-slate-50 dark:bg-slate-950 border-t shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={() => setAccModalIdx(null)} className="h-7.5 px-3 text-xs">
              ปิดหน้าต่าง (F12)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
