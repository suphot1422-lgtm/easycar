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
import { AssetVoucherGlPanel, GlAccountOption } from "../components/AssetVoucherGlPanel"
import type { GlJournalLine } from "../components/AssetVoucherGlStep"
import { Glm310DraftLine } from "./types"

interface Glm310EntryStepProps {
  companyCode: string
  companyName: string
  branchCode: string
  onBranchChange: (b: string) => void
  branches: { code: string; name: string }[]
  departments: { code: string; name: string }[]
  period: string
  onPeriodChange: (p: string) => void
  docDate: string
  onDocDateChange: (d: string) => void
  description: string
  onDescriptionChange: (s: string) => void
  lines: Glm310DraftLine[]
  setLines: React.Dispatch<React.SetStateAction<Glm310DraftLine[]>>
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

export function Glm310EntryStep({
  companyCode,
  companyName,
  branchCode,
  onBranchChange,
  branches,
  departments,
  period,
  onPeriodChange,
  docDate,
  onDocDateChange,
  description,
  onDescriptionChange,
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
}: Glm310EntryStepProps) {
  const [activeTab, setActiveTab] = useState<"items" | "gl">("items")

  const addLine = () => {
    if (lines.length >= 20) return
    onClearError()
    const defToBrn = branches.find((b) => b.code !== branchCode)?.code || "01"
    const defToDep = departments[0]?.code || "00"
    setLines((prev) => [
      ...prev,
      { from_barcode: "", to_barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, to_branch: defToBrn, to_dept: defToDep },
    ])
  }

  const updateLine = (idx: number, patch: Partial<Glm310DraftLine>) => {
    onClearError()
    setGlLines([])
    const resetToBarcode = "from_barcode" in patch || "to_branch" in patch || "to_dept" in patch
    setLines((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, ...patch, ...(resetToBarcode ? { to_barcode: "" } : {}) } : r))
    )
  }

  const removeLine = (idx: number) => {
    onClearError()
    setGlLines([])
    if (lines.length <= 1) {
      setLines([{ from_barcode: "", to_barcode: "", asset_name: "", cost: 0, acc_dep: 0, nbv: 0, to_branch: "01", to_dept: "00" }])
      return
    }
    setLines((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleTabChange = async (tab: "items" | "gl") => {
    setActiveTab(tab)
    if (tab === "gl" && glLines.length === 0 && lines.some((l) => l.from_barcode.trim())) {
      await onAutoPreviewGl()
    }
  }

  const totalCost = lines.reduce((s, l) => s + (Number(l.cost) || 0), 0)
  const totalDep = lines.reduce((s, l) => s + (Number(l.acc_dep) || 0), 0)

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2.5">
      <div className="shrink-0 bg-card border border-border rounded-lg px-3.5 py-2.5 space-y-2 shadow-xs">
        <div className="flex items-center justify-between border-b border-border pb-1.5">
          <span className="text-xs font-bold text-foreground">
            1. ข้อมูลหัวใบสำคัญโอนย้ายทรัพย์สิน
          </span>
          {editingDocNo !== null && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                เลขที่: 607-{editingDocNo}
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
            <Input value={`${companyCode} — ${companyName}`} disabled className="h-7 flex-1 min-w-0 text-xs font-bold text-red-700 bg-muted/50 [&:disabled]:[-webkit-text-fill-color:currentColor]" />
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขาต้นทาง *</label>
            <select
              value={branchCode}
              disabled={editingDocNo !== null || readOnly}
              onChange={(e) => {
                onClearError()
                onBranchChange(e.target.value)
              }}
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
              onChange={(e) => {
                onClearError()
                onPeriodChange(e.target.value)
              }}
              maxLength={5}
              className="h-7 flex-1 min-w-0 text-xs font-mono font-bold"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่โอนย้าย *</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={docDate}
                disabled={readOnly}
                onChange={(d) => {
                  onClearError()
                  onDocDateChange(d)
                }}
                inputClassName="h-7 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คำอธิบาย / หมายเหตุ</label>
            <Input
              value={description}
              readOnly={readOnly}
              onChange={(e) => {
                onClearError()
                onDescriptionChange(e.target.value)
              }}
              maxLength={30}
              className="h-7 flex-1 min-w-0 text-xs"
            />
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
              2. รายการทรัพย์สินที่โอนย้าย ({lines.length}/20)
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
              เพิ่มรายการ
            </Button>
          )}
        </div>

        {activeTab === "items" ? (
          <>
            <div className="flex-1 min-h-0 overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <TableRow className="h-8 text-[11px] font-bold">
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead className="min-w-[205px] w-[205px]">รหัสบาร์โค้ดเดิม *</TableHead>
              <TableHead className="min-w-[140px]">ชื่อทรัพย์สิน</TableHead>
              <TableHead className="w-36">สาขาปลายทาง *</TableHead>
              <TableHead className="w-36">แผนกปลายทาง *</TableHead>
              <TableHead className="min-w-[175px] w-[175px]">รหัสบาร์โค้ดใหม่ (ปลายทาง)</TableHead>
              <TableHead className="w-24 text-right">ราคาทุน</TableHead>
              <TableHead className="w-24 text-right">ค่าเสื่อมสะสม</TableHead>
              {!readOnly && <TableHead className="w-10 text-center">ลบ</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((ln, idx) => (
              <TableRow key={idx} className="h-9 text-xs">
                <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Input
                      value={ln.from_barcode}
                      readOnly={readOnly}
                      onChange={(e) => updateLine(idx, { from_barcode: e.target.value.toUpperCase() })}
                      className="h-7 min-w-0 flex-1 text-xs font-mono font-bold px-2"
                    />
                    {!readOnly && (
                      <Button type="button" variant="outline" size="sm" onClick={() => onOpenAssetPicker(idx)} className="h-7 w-7 p-0 shrink-0" title="ค้นหาทรัพย์สิน (F2)">
                        <Search className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
                <TableCell className="truncate max-w-[180px] font-medium">{ln.asset_name || "-"}</TableCell>
                <TableCell>
                  <select
                    value={ln.to_branch}
                    disabled={readOnly}
                    onChange={(e) => updateLine(idx, { to_branch: e.target.value })}
                    className="h-7 w-full px-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                  >
                    {(branches.length > 0 ? branches : [{ code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </TableCell>
                <TableCell>
                  <select
                    value={ln.to_dept}
                    disabled={readOnly}
                    onChange={(e) => updateLine(idx, { to_dept: e.target.value })}
                    className="h-7 w-full px-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                  >
                    {(departments.length > 0 ? departments : [{ code: "00", name: "ส่วนกลาง" }]).map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </TableCell>
                <TableCell>
                  {ln.to_barcode ? (
                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold whitespace-nowrap">
                      {ln.to_barcode}
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-slate-400">-</span>
                  )}
                </TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(ln.cost)}</TableCell>
                <TableCell className="text-right font-mono text-rose-600">{formatCurrency(ln.acc_dep)}</TableCell>
                {!readOnly && (
                  <TableCell className="text-center">
                    <Button type="button" variant="ghost" size="sm" onClick={() => removeLine(idx)} className="h-7 px-1.5 text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
          </Table>
            </div>

            <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t px-4 py-2 flex justify-end gap-6 text-xs">
              <span>ราคาทุนรวม: <strong className="font-mono">฿{formatCurrency(totalCost)}</strong></span>
              <span>ค่าเสื่อมสะสมรวม: <strong className="font-mono text-rose-600">฿{formatCurrency(totalDep)}</strong></span>
            </div>
          </>
        ) : (
          <AssetVoucherGlPanel
            glLines={glLines}
            onChangeGlLines={setGlLines}
            accounts={accounts}
            defaultPrefix={`${branchCode}00`}
            defaultNarration={description || "โอนย้ายทรัพย์สินระหว่างสาขา"}
            onAutoPreview={async () => { await onAutoPreviewGl() }}
            loadingPreview={loadingPreview}
            readOnly={readOnly}
          />
        )}
      </div>
    </div>
  )
}
