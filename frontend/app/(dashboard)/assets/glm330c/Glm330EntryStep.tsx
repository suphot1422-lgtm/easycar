"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Plus, Search, Trash2, AlertCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AssetVoucherGlPanel, GlAccountOption } from "../components/AssetVoucherGlPanel"
import type { GlJournalLine } from "../components/AssetVoucherGlStep"
import { Glm330DraftLine } from "./types"

interface Glm330EntryStepProps {
  companyCode: string
  companyName: string
  branchCode: string
  onBranchChange: (b: string) => void
  branches: { code: string; name: string }[]
  period: string
  onPeriodChange: (p: string) => void
  docDate: string
  onDocDateChange: (d: string) => void
  customerCode: string
  customerName: string
  onCustomerCodeChange: (c: string) => void
  onOpenCustomerPicker: () => void
  description: string
  onDescriptionChange: (s: string) => void
  description1: string
  onDescription1Change: (s: string) => void
  description2: string
  onDescription2Change: (s: string) => void
  lines: Glm330DraftLine[]
  setLines: React.Dispatch<React.SetStateAction<Glm330DraftLine[]>>
  glLines: GlJournalLine[]
  setGlLines: (lines: GlJournalLine[]) => void
  accounts: GlAccountOption[]
  onOpenAssetPicker: (rowIdx: number) => void
  onAutoPreviewGl: () => Promise<GlJournalLine[] | null>
  loadingPreview: boolean
  formError: string | null
  onClearError: () => void
  editingDocNo?: number | null
  editingStatus?: "A" | "I"
  readOnly?: boolean
  readOnlyReason?: string | null
}

export function Glm330EntryStep({
  companyCode,
  companyName,
  branchCode,
  onBranchChange,
  branches,
  period,
  onPeriodChange,
  docDate,
  onDocDateChange,
  customerCode,
  customerName,
  onCustomerCodeChange,
  onOpenCustomerPicker,
  description,
  onDescriptionChange,
  description1,
  onDescription1Change,
  description2,
  onDescription2Change,
  lines,
  setLines,
  glLines,
  setGlLines,
  accounts,
  onOpenAssetPicker,
  onAutoPreviewGl,
  loadingPreview,
  formError,
  onClearError,
  editingDocNo = null,
  editingStatus = "A",
  readOnly = false,
  readOnlyReason = null,
}: Glm330EntryStepProps) {
  const [activeTab, setActiveTab] = useState<"items" | "gl">("items")

  const addLine = () => {
    if (lines.length >= 20) return
    onClearError()
    setLines((prev) => [...prev, { barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, sale_price: 0 }])
  }

  const updateLine = (idx: number, patch: Partial<Glm330DraftLine>) => {
    onClearError()
    setGlLines([])
    setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  }

  const removeLine = (idx: number) => {
    onClearError()
    setGlLines([])
    if (lines.length <= 1) {
      setLines([{ barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, sale_price: 0 }])
      return
    }
    setLines((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleTabChange = async (tab: "items" | "gl") => {
    setActiveTab(tab)
    if (tab === "gl" && glLines.length === 0 && lines.some((l) => l.barcode.trim())) {
      await onAutoPreviewGl()
    }
  }

  const totalPrice = lines.reduce((s, l) => s + (Number(l.sale_price) || 0), 0)
  const totalVat = Math.round(totalPrice * 0.07 * 100) / 100
  const grandTotal = Math.round((totalPrice + totalVat) * 100) / 100
  const totalCost = lines.reduce((s, l) => s + (Number(l.cost) || 0), 0)

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2.5">
      <div className="shrink-0 bg-card border border-border rounded-lg px-3.5 py-2.5 space-y-2 shadow-xs">
        <div className="flex items-center justify-between border-b border-border pb-1.5">
          <span className="text-xs font-bold text-foreground">
            1. ข้อมูลหัวเอกสารขายทรัพย์สินและผู้ซื้อ
          </span>
          {editingDocNo !== null && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                เลขที่: 604-{editingDocNo}
              </span>
              <span className={`px-2 py-0.5 rounded-full font-semibold ${
                editingStatus === "I"
                  ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  : readOnly
                    ? "bg-slate-100 text-slate-700"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              }`}>
                {editingStatus === "I" ? "ยกเลิกแล้ว (ดูอย่างเดียว)" : readOnly ? "ดูอย่างเดียว" : "แก้ไข"}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
            <Input value={`${companyCode} — ${companyName}`} readOnly className="h-7 flex-1 min-w-0 text-xs bg-muted/50 font-semibold" />
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา *</label>
            <select
              value={branchCode}
              disabled={editingDocNo !== null || readOnly}
              onChange={(e) => { onClearError(); onBranchChange(e.target.value) }}
              className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-input bg-background font-semibold disabled:opacity-60"
            >
              {(branches.length > 0 ? branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวด (ดด/ปป) *</label>
            <Input
              value={period}
              readOnly={readOnly}
              onChange={(e) => { onClearError(); onPeriodChange(e.target.value) }}
              maxLength={5}
              className="h-7 flex-1 min-w-0 text-xs font-mono"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่ขาย *</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker value={docDate} disabled={readOnly} onChange={(d) => { onClearError(); onDocDateChange(d) }} inputClassName="h-7 text-xs" />
            </div>
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ผู้ซื้อ / ลูกค้า *</label>
            <div className="flex flex-1 min-w-0 items-center gap-1">
              <Input
                value={customerCode}
                readOnly={readOnly}
                onChange={(e) => { onClearError(); onCustomerCodeChange(e.target.value) }}
                maxLength={7}
                className="h-7 w-24 text-xs font-mono shrink-0"
              />
              {!readOnly && (
                <Button type="button" variant="outline" size="sm" onClick={onOpenCustomerPicker} title="ค้นหาผู้ซื้อ (F2)" className="h-7 px-2 shrink-0">
                  <Search className="h-3 w-3" />
                </Button>
              )}
              <Input value={customerName} readOnly className="h-7 flex-1 min-w-0 text-xs bg-muted/50" />
            </div>
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คำอธิบายรายการ (1)</label>
            <Input value={description} readOnly={readOnly} onChange={(e) => { onClearError(); onDescriptionChange(e.target.value) }} maxLength={30} className="h-7 flex-1 min-w-0 text-xs" />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">รายละเอียดเพิ่มเติม (2)</label>
            <Input value={description1} readOnly={readOnly} onChange={(e) => { onClearError(); onDescription1Change(e.target.value) }} maxLength={30} className="h-7 flex-1 min-w-0 text-xs" />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุเพิ่มเติม (3)</label>
            <Input value={description2} readOnly={readOnly} onChange={(e) => { onClearError(); onDescription2Change(e.target.value) }} maxLength={30} className="h-7 flex-1 min-w-0 text-xs" />
          </div>
        </div>

        {readOnly && readOnlyReason && (
          <div className="mt-1.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{readOnlyReason}</span>
          </div>
        )}

        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col bg-card border border-border rounded-lg overflow-hidden shadow-xs">
        <div className="shrink-0 flex items-center justify-between px-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-6 -mb-px">
            <button
              type="button"
              onClick={() => handleTabChange("items")}
              className={`py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "items"
                  ? "border-rose-700 text-rose-700 dark:text-rose-400 dark:border-rose-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              2. รายการทรัพย์สินที่ขาย ({lines.length}/20)
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("gl")}
              className={`py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === "gl"
                  ? "border-rose-700 text-rose-700 dark:text-rose-400 dark:border-rose-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>3. รายการลงบัญชี (GL)</span>
              {glLines.length > 0 && (
                <span className="rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 px-1.5 py-0.5 text-[10px] font-mono">
                  {glLines.length}
                </span>
              )}
            </button>
          </div>
          {activeTab === "items" && !readOnly && (
            <Button type="button" size="sm" variant="outline" onClick={addLine} disabled={lines.length >= 20} className="h-7 text-xs my-1">
              <Plus className="h-3.5 w-3.5 mr-1" />
              เพิ่มแถว
            </Button>
          )}
        </div>

        {activeTab === "items" ? (
          <>
            <div className="flex-1 min-h-0 overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                  <TableRow className="h-8 text-[11px] font-bold">
                    <TableHead className="w-8 text-center">#</TableHead>
                    <TableHead className="w-52">รหัสทรัพย์สิน *</TableHead>
                    <TableHead>ชื่อทรัพย์สิน</TableHead>
                    <TableHead className="w-24 text-right">ราคาทุน</TableHead>
                    <TableHead className="w-24 text-right">ค่าเสื่อมสะสม</TableHead>
                    <TableHead className="w-24 text-right">มูลค่าบัญชี</TableHead>
                    <TableHead className="w-32 text-right">ราคาขายก่อนภาษี *</TableHead>
                    <TableHead className="w-24 text-right">กำไร/(ขาดทุน)</TableHead>
                    {!readOnly && <TableHead className="w-10 text-center">ลบ</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((row, idx) => {
                    const gl = (Number(row.sale_price) || 0) - (Number(row.nbv) || 0)
                    return (
                      <TableRow key={idx} className="h-9 text-xs">
                        <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Input value={row.barcode} readOnly={readOnly} onChange={(e) => updateLine(idx, { barcode: e.target.value })} className="h-7 text-xs font-mono" />
                            {!readOnly && (
                              <Button type="button" variant="outline" size="sm" onClick={() => onOpenAssetPicker(idx)} title="ค้นหาทรัพย์สิน (F2)" className="h-7 px-2 shrink-0">
                                <Search className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="truncate max-w-44">{row.asset_name || "-"}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(row.cost)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(row.acc_dep)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(row.nbv)}</TableCell>
                        <TableCell>
                          <AS400AmountInput
                            value={row.sale_price}
                            decimals={2}
                            readOnly={readOnly}
                            onChange={(v) => updateLine(idx, { sale_price: v })}
                            className="h-7 text-xs text-right font-mono"
                          />
                        </TableCell>
                        <TableCell className={`text-right font-mono font-semibold ${gl >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {formatCurrency(gl)}
                        </TableCell>
                        {!readOnly && (
                          <TableCell className="text-center">
                            <Button type="button" variant="ghost" size="sm" onClick={() => removeLine(idx)} className="h-7 px-1.5 text-rose-600">
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                  <TableRow className="bg-slate-50 dark:bg-slate-800/50 font-bold text-xs">
                    <TableCell colSpan={3} className="text-right">รวมทั้งหมด</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(totalCost)}</TableCell>
                    <TableCell colSpan={2} />
                    <TableCell className="text-right font-mono">{formatCurrency(totalPrice)}</TableCell>
                    <TableCell colSpan={readOnly ? 1 : 2} />
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            <div className="shrink-0 flex items-center justify-end gap-5 px-4 py-2 border-t border-border bg-slate-50/70 dark:bg-slate-900/50 text-xs">
              <span className="text-slate-600 dark:text-slate-400">ภาษีขาย 7%: <strong className="font-mono">{formatCurrency(totalVat)}</strong></span>
              <span className="text-rose-700 dark:text-rose-400 font-bold">ยอดรวมสุทธิ: <span className="font-mono">{formatCurrency(grandTotal)}</span></span>
            </div>
          </>
        ) : (
          <AssetVoucherGlPanel
            glLines={glLines}
            onChangeGlLines={setGlLines}
            accounts={accounts}
            defaultPrefix={`${branchCode}00`}
            defaultNarration={description || "ขายทรัพย์สินถาวร"}
            onAutoPreview={async () => { await onAutoPreviewGl() }}
            loadingPreview={loadingPreview}
            readOnly={readOnly}
          />
        )}
      </div>
    </div>
  )
}
