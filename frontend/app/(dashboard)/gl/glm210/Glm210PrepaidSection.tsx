"use client"

import React, { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Lock, Pencil, Plus, Sparkles, Trash2, Check, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatGlAccountCode, formatGlPrefix } from "../_shared/glUtils"
import { GlAccountLookupModal, GlPrefixLookupModal } from "../_shared/GlLookupModals"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import {
  fetchGlAccountLiveOptions,
  fetchGlPrefixLiveOptions,
  fetchGlVendorLiveOptions,
} from "../_shared/glLiveSearchFetchers"
import { Glm210PrepaidItem } from "./types"

interface Glm210PrepaidSectionProps {
  companyCode: string
  defaultDate: string
  defaultPrefix: string
  defaultPartnerCode: string
  defaultNarration: string
  lineAmount: number
  isReadOnly: boolean
  genPrefix: string
  genAccount: string
  genAccountName: string
  genVendorCode: string
  genStartDate: string
  genNumMonths: number
  genNarration: string
  items: Glm210PrepaidItem[]
  onChangeGen: (patch: {
    prefix_code?: string
    account_code?: string
    account_name?: string
    partner_code?: string
    start_date?: string
    num_months?: number
    narration?: string
  }) => void
  onChangeItems: (items: Glm210PrepaidItem[]) => void
  onOpenVendorLookup: () => void
  onLocalError: (msg: string) => void
  onClearError: () => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

function parseDmyToYymmdd(dmy: string): number | null {
  const parts = (dmy || "").trim().split("/")
  if (parts.length !== 3) return null
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  const yy = parseInt(parts[2], 10)
  if (!dd || !mm || Number.isNaN(yy) || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null
  return (yy % 100) * 10000 + mm * 100 + dd
}

function advanceUpGt3DueDates(startDmy: string, n: number): string[] {
  const parts = (startDmy || "").trim().split("/")
  if (parts.length !== 3) return Array(n).fill(startDmy)
  const origDd = parseInt(parts[0], 10) || 1
  let curMm = parseInt(parts[1], 10) || 1
  let curYy = parseInt(parts[2], 10) || 26
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      curMm += 1
      if (curMm >= 13) {
        curMm = 1
        curYy = (curYy + 1) % 100
      }
    }
    let curDd = origDd
    if (curMm === 2 && curDd > 28) curDd = 28
    else if ([4, 6, 9, 11].includes(curMm) && curDd > 30) curDd = 30
    else if (curDd > 31) curDd = 31
    out.push(
      `${String(curDd).padStart(2, "0")}/${String(curMm).padStart(2, "0")}/${String(curYy).padStart(2, "0")}`
    )
  }
  return out
}

export function Glm210PrepaidSection({
  companyCode,
  defaultDate,
  defaultPrefix,
  defaultPartnerCode,
  defaultNarration,
  lineAmount,
  isReadOnly,
  genPrefix,
  genAccount,
  genAccountName,
  genVendorCode,
  genStartDate,
  genNumMonths,
  genNarration,
  items,
  onChangeGen,
  onChangeItems,
  onOpenVendorLookup,
  onLocalError,
  onClearError,
}: Glm210PrepaidSectionProps) {
  const [prefixModalTarget, setPrefixModalTarget] = useState<"gen" | "row" | null>(null)
  const [accModalTarget, setAccModalTarget] = useState<"gen" | "row" | null>(null)
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [rowDraft, setRowDraft] = useState<Glm210PrepaidItem | null>(null)

  const activeSum = useMemo(
    () =>
      items
        .filter((it) => it.status !== "I")
        .reduce((acc, it) => acc + Number(it.amount || 0), 0),
    [items]
  )
  const diff = Number((lineAmount - activeSum).toFixed(2))
  const hasPostedRows = items.some((it) => it.is_posted)

  const handleGenerate = () => {
    onClearError()
    const pfx = (genPrefix || defaultPrefix || "").trim()
    if (!pfx || pfx.replace(/-/g, "").length < 4) {
      onLocalError("กรุณาระบุรหัสหน่วยงานค่าใช้จ่ายให้ครบถึงระดับแผนก")
      return
    }
    if (!genAccount.trim()) {
      onLocalError("กรุณาระบุรหัสบัญชีค่าใช้จ่ายสำหรับตัดจ่ายรายงวด")
      return
    }
    const stNum = parseDmyToYymmdd(genStartDate || defaultDate)
    const docNum = parseDmyToYymmdd(defaultDate)
    if (!stNum) {
      onLocalError("กรุณาระบุวันที่ตัดจ่ายงวดแรกให้ถูกต้อง")
      return
    }
    if (docNum && stNum < docNum) {
      onLocalError("วันที่ตัดจ่ายงวดแรกต้องไม่น้อยกว่าวันที่เอกสารใบสำคัญ")
      return
    }
    const n = Number(genNumMonths || 0)
    if (n <= 0 || n > 120) {
      onLocalError("กรุณาระบุจำนวนงวด (1-120 งวด)")
      return
    }
    if (lineAmount <= 0) {
      onLocalError("ยอดตั้งค่าใช้จ่ายจ่ายล่วงหน้าในบรรทัดบัญชีต้องมากกว่า 0")
      return
    }
    if (hasPostedRows) {
      onLocalError("มีงวดที่ผ่านรายการบัญชีแล้ว ไม่สามารถสร้างตารางใหม่ทับได้ กรุณาแก้ไขงวดที่ยังไม่ผ่านรายการแทน")
      return
    }
    // Exact AS/400 UP@GT3 truncation + last-month remainder
    const wamtx = Math.floor((lineAmount * 100) / n) / 100
    const rem = Number((lineAmount - Number((wamtx * n).toFixed(2))).toFixed(2))
    const wamty = Number((wamtx + rem).toFixed(2))
    const dueDates = advanceUpGt3DueDates(genStartDate || defaultDate, n)
    const generated: Glm210PrepaidItem[] = dueDates.map((due, idx) => ({
      sub_seq: idx + 1,
      status: "A",
      prefix_code: pfx.replace(/-/g, "").slice(0, 6),
      account_code: genAccount.trim(),
      account_name: genAccountName,
      partner_code: (genVendorCode || defaultPartnerCode || "").trim(),
      invoice_no: "",
      cheque_no: "",
      amount: idx === n - 1 ? wamty : wamtx,
      due_date: due,
      narration: (genNarration || defaultNarration || "").slice(0, 60),
      is_posted: false,
    }))
    onChangeItems(generated)
    setEditingIdx(null)
    setRowDraft(null)
  }

  const startNewRow = () => {
    setEditingIdx(items.length)
    setRowDraft({
      sub_seq: items.length + 1,
      status: "A",
      prefix_code: (genPrefix || defaultPrefix || "0000").replace(/-/g, "").slice(0, 6),
      account_code: genAccount || "",
      account_name: genAccountName || "",
      partner_code: genVendorCode || defaultPartnerCode || "",
      invoice_no: "",
      cheque_no: "",
      amount: Math.max(0, diff),
      due_date: genStartDate || defaultDate,
      narration: genNarration || defaultNarration || "",
      is_posted: false,
    })
  }

  const saveRowDraft = () => {
    if (!rowDraft) return
    onClearError()
    const dueNum = parseDmyToYymmdd(rowDraft.due_date)
    const docNum = parseDmyToYymmdd(defaultDate)
    if (!dueNum) {
      onLocalError("กรุณาระบุวันที่ตัดจ่ายให้ถูกต้อง")
      return
    }
    if (docNum && dueNum < docNum) {
      onLocalError("วันที่ตัดจ่ายต้องไม่น้อยกว่าวันที่เอกสารใบสำคัญ")
      return
    }
    if (!rowDraft.account_code.trim()) {
      onLocalError("กรุณาระบุรหัสบัญชีค่าใช้จ่าย")
      return
    }
    if (rowDraft.status === "A" && Number(rowDraft.amount || 0) <= 0) {
      onLocalError("ยอดเงินตัดจ่ายต้องมากกว่า 0")
      return
    }
    const next = [...items]
    if (editingIdx !== null && editingIdx < next.length) {
      next[editingIdx] = { ...rowDraft, sub_seq: editingIdx + 1 }
    } else {
      next.push({ ...rowDraft, sub_seq: next.length + 1 })
    }
    onChangeItems(next)
    setEditingIdx(null)
    setRowDraft(null)
  }

  return (
    <div className="space-y-3">
      {/* Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded border border-slate-200 dark:border-border bg-slate-50 dark:bg-slate-900/50 text-xs">
        <div className="flex items-center gap-3">
          <span>
            ยอดตั้งจ่ายล่วงหน้า:{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            ยอดตัดจ่ายรวม ({items.filter((x) => x.status !== "I").length} งวด):{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {activeSum.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>
        <div>
          <span>
            ผลต่าง:{" "}
            <strong
              className={cn(
                "font-mono",
                items.length > 0 && Math.abs(diff) > 0.01 ? "text-rose-600" : "text-emerald-700"
              )}
            >
              {diff.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>
      </div>

      {/* Section 1: ตั้งค่าสร้างตารางตัดจ่ายค่าใช้จ่ายล่วงหน้า */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          1. ข้อมูลตั้งต้นสำหรับสร้างตารางตัดจ่ายรายงวด
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>หน่วยงานค่าใช้จ่าย *</label>
            <AS400LiveSearchInput
              value={genPrefix}
              maxLength={6}
              disabled={isReadOnly}
              uppercase
              stripDashes
              placeholder="เช่น 0006"
              wrapperClassName="flex-1 min-w-0"
              buttonStyle={isReadOnly ? "none" : "inline-icon"}
              buttonTitle="ค้นหาหน่วยงาน (F4)"
              fetchOptions={(q) => fetchGlPrefixLiveOptions(companyCode, q)}
              onOpenLookup={isReadOnly ? undefined : () => setPrefixModalTarget("gen")}
              onChange={(next) => onChangeGen({ prefix_code: next })}
              onSelect={(opt) => onChangeGen({ prefix_code: opt.raw.prefix_code })}
              inputClassName="h-7 w-full text-xs font-mono uppercase"
            />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสเจ้าหนี้ (ถ้ามี)</label>
            <AS400LiveSearchInput
              value={genVendorCode}
              maxLength={5}
              disabled={isReadOnly}
              uppercase
              wrapperClassName="flex-1 min-w-0"
              buttonStyle={isReadOnly ? "none" : "inline-icon"}
              buttonTitle="ค้นหารหัสเจ้าหนี้ (F4)"
              fetchOptions={fetchGlVendorLiveOptions}
              onOpenLookup={isReadOnly ? undefined : onOpenVendorLookup}
              onChange={(next) => onChangeGen({ partner_code: next })}
              onSelect={(opt) => onChangeGen({ partner_code: opt.raw.code })}
              inputClassName="h-7 w-full text-xs font-mono uppercase"
            />
          </div>

          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสบัญชีค่าใช้จ่าย *</label>
            <AS400LiveSearchInput
              value={genAccount}
              maxLength={7}
              disabled={isReadOnly}
              uppercase
              stripDashes
              wrapperClassName="w-32 shrink-0"
              buttonStyle={isReadOnly ? "none" : "inline-icon"}
              buttonTitle="ค้นหารหัสบัญชีค่าใช้จ่าย (F4)"
              fetchOptions={(q) => fetchGlAccountLiveOptions(companyCode, q, true)}
              onOpenLookup={isReadOnly ? undefined : () => setAccModalTarget("gen")}
              onChange={(next) => onChangeGen({ account_code: next, account_name: "" })}
              onSelect={(opt) => {
                const r = opt.raw
                onChangeGen({
                  account_code: r.account_code,
                  account_name: r.display_name || r.thai_name,
                })
              }}
              inputClassName="h-7 w-full text-xs font-mono"
            />
            <Input
              disabled
              value={
                genAccountName
                  ? `${formatGlAccountCode(genAccount)} — ${genAccountName}`
                  : formatGlAccountCode(genAccount)
              }
              className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
            />
          </div>

          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>วันที่ชำระ / ตัดจ่ายงวดแรก *</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={genStartDate}
                disabled={isReadOnly}
                onChange={(d) => onChangeGen({ start_date: d })}
                inputClassName="h-7 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>จำนวนงวด (เดือน) *</label>
            <Input
              type="text"
              inputMode="numeric"
              disabled={isReadOnly}
              value={String(genNumMonths || 1)}
              onFocus={(e) => e.target.select()}
              onChange={(e) =>
                onChangeGen({ num_months: parseInt(e.target.value.replace(/\D/g, ""), 10) || 0 })
              }
              className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
            />
          </div>
          <div className="md:col-span-4 flex items-center justify-end gap-2 min-w-0">
            {!isReadOnly && (
              <Button
                type="button"
                size="sm"
                onClick={handleGenerate}
                disabled={hasPostedRows}
                className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1 w-full md:w-auto"
              >
                <Sparkles className="w-3.5 h-3.5" />
                สร้างตารางตัดจ่ายอัตโนมัติ
              </Button>
            )}
          </div>

          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>คำอธิบายรายการ</label>
            <Input
              value={genNarration}
              maxLength={47}
              disabled={isReadOnly}
              onChange={(e) => onChangeGen({ narration: e.target.value })}
              className="h-7 flex-1 min-w-0 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Section 2: ตารางกำหนดการตัดจ่ายรายงวด */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-border pb-1.5">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            2. ตารางกำหนดการตัดจ่ายรายงวด ({items.length} งวด)
          </span>
          {!isReadOnly && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={startNewRow}
              className="h-6 px-2.5 text-[11px] border-emerald-600 text-emerald-700 hover:bg-emerald-50 gap-1"
            >
              <Plus className="w-3 h-3" />
              เพิ่มงวด
            </Button>
          )}
        </div>

        {/* Inline Row Editor when editing/adding an unposted installment */}
        {rowDraft && !isReadOnly && (
          <div className="p-2.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>งวด #{rowDraft.sub_seq} · หน่วยงาน</label>
              <Input
                value={rowDraft.prefix_code}
                maxLength={6}
                onChange={(e) => setRowDraft({ ...rowDraft, prefix_code: e.target.value.toUpperCase() })}
                className="h-7 flex-1 text-xs font-mono uppercase"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>รหัสบัญชี</label>
              <AS400LiveSearchInput
                value={rowDraft.account_code}
                maxLength={7}
                uppercase
                stripDashes
                wrapperClassName="flex-1 min-w-0"
                buttonStyle="inline-icon"
                buttonTitle="ค้นหารหัสบัญชี (F4)"
                fetchOptions={(q) => fetchGlAccountLiveOptions(companyCode, q, true)}
                onOpenLookup={() => setAccModalTarget("row")}
                onChange={(next) => setRowDraft({ ...rowDraft, account_code: next })}
                onSelect={(opt) => {
                  const r = opt.raw
                  setRowDraft({
                    ...rowDraft,
                    account_code: r.account_code,
                    account_name: r.display_name || r.thai_name,
                  })
                }}
                inputClassName="h-7 w-full text-xs font-mono"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>วันที่ตัดจ่าย</label>
              <div className="flex-1 min-w-0">
                <AS400DatePicker
                  value={rowDraft.due_date}
                  onChange={(d) => setRowDraft({ ...rowDraft, due_date: d })}
                  inputClassName="h-7 text-xs"
                />
              </div>
            </div>
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>จำนวนเงิน</label>
              <AS400AmountInput
                value={Number(rowDraft.amount || 0)}
                decimals={2}
                onChange={(val) => setRowDraft({ ...rowDraft, amount: val })}
                className="h-7 flex-1 text-xs font-mono text-right"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>เลขที่ใบแจ้งหนี้</label>
              <Input
                value={rowDraft.invoice_no || ""}
                maxLength={14}
                onChange={(e) => setRowDraft({ ...rowDraft, invoice_no: e.target.value.toUpperCase() })}
                className="h-7 flex-1 text-xs font-mono uppercase"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>เลขที่เช็ค</label>
              <Input
                value={rowDraft.cheque_no || ""}
                maxLength={12}
                onChange={(e) => setRowDraft({ ...rowDraft, cheque_no: e.target.value.toUpperCase() })}
                className="h-7 flex-1 text-xs font-mono uppercase"
              />
            </div>
            <div className="md:col-span-6 flex items-center gap-1.5">
              <label className={LBL}>คำอธิบาย</label>
              <Input
                value={rowDraft.narration}
                maxLength={47}
                onChange={(e) => setRowDraft({ ...rowDraft, narration: e.target.value })}
                className="h-7 flex-1 text-xs"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-1.5">
              <label className={LBL}>สถานะ</label>
              <select
                value={rowDraft.status}
                onChange={(e) => setRowDraft({ ...rowDraft, status: e.target.value as "A" | "I" })}
                className="h-7 flex-1 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs"
              >
                <option value="A">ปกติ</option>
                <option value="I">ยกเลิก</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-1.5">
              <Button type="button" size="sm" onClick={saveRowDraft} className="h-7 px-2.5 text-xs bg-blue-600 text-white gap-1">
                <Check className="w-3 h-3" /> บันทึกงวด
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => { setEditingIdx(null); setRowDraft(null) }} className="h-7 px-2 text-xs">
                <X className="w-3 h-3" />
              </Button>
            </div>
          </div>
        )}

        <div className="border border-border rounded overflow-hidden max-h-56 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 dark:bg-slate-900">
                <TableHead className="w-12 text-center text-[11px]">งวด</TableHead>
                <TableHead className="w-24 text-[11px]">หน่วยงาน</TableHead>
                <TableHead className="w-28 text-[11px]">รหัสบัญชี</TableHead>
                <TableHead className="w-24 text-center text-[11px]">วันที่ตัดจ่าย</TableHead>
                <TableHead className="w-28 text-right text-[11px]">จำนวนเงิน</TableHead>
                <TableHead className="w-28 text-[11px]">เลขที่ใบแจ้งหนี้</TableHead>
                <TableHead className="w-24 text-[11px]">เลขที่เช็ค</TableHead>
                <TableHead className="text-[11px]">คำอธิบาย</TableHead>
                <TableHead className="w-24 text-center text-[11px]">สถานะ</TableHead>
                {!isReadOnly && <TableHead className="w-16 text-center text-[11px]">จัดการ</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isReadOnly ? 9 : 10} className="text-center text-xs text-slate-400 py-6">
                    ยังไม่มีรายการตารางตัดจ่าย — กรอกข้อมูลด้านบนแล้วกด &ldquo;สร้างตารางตัดจ่ายอัตโนมัติ&rdquo;
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it, idx) => (
                  <TableRow
                    key={`${it.sub_seq}-${idx}`}
                    className={cn(
                      it.is_posted && "bg-pink-50/50 dark:bg-pink-950/20",
                      it.status === "I" && "opacity-60 line-through"
                    )}
                  >
                    <TableCell className="text-center font-mono text-xs">{it.sub_seq}</TableCell>
                    <TableCell className="font-mono text-xs">{formatGlPrefix(it.prefix_code)}</TableCell>
                    <TableCell className="font-mono text-xs">{formatGlAccountCode(it.account_code)}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{it.due_date}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold">
                      {Number(it.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{it.invoice_no || "-"}</TableCell>
                    <TableCell className="font-mono text-xs">{it.cheque_no || "-"}</TableCell>
                    <TableCell className="text-xs truncate max-w-[160px]">{it.narration}</TableCell>
                    <TableCell className="text-center text-[11px]">
                      {it.is_posted ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-pink-100 text-pink-800 font-semibold">
                          <Lock className="w-2.5 h-2.5" /> ผ่านแล้ว
                        </span>
                      ) : it.status === "I" ? (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">ยกเลิก</span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold">รอตัดจ่าย</span>
                      )}
                    </TableCell>
                    {!isReadOnly && (
                      <TableCell className="text-center">
                        {it.is_posted ? (
                          <Lock className="w-3.5 h-3.5 text-pink-500 mx-auto" />
                        ) : (
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => { setEditingIdx(idx); setRowDraft({ ...it }) }}
                              className="p-1 text-slate-500 hover:text-blue-600"
                              title="แก้ไขงวด"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const kept = items.filter((_, i) => i !== idx)
                                const used = new Set(
                                  kept.filter((r) => r.is_posted).map((r) => Number(r.sub_seq || 0)).filter((n) => n > 0)
                                )
                                let nextSeq = 1
                                onChangeItems(
                                  kept.map((r) => {
                                    if (r.is_posted) return r
                                    while (used.has(nextSeq)) nextSeq += 1
                                    used.add(nextSeq)
                                    return { ...r, sub_seq: nextSeq++ }
                                  })
                                )
                              }}
                              className="p-1 text-slate-500 hover:text-rose-600"
                              title="ลบงวด"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <GlPrefixLookupModal
        open={prefixModalTarget !== null}
        onOpenChange={(o) => { if (!o) setPrefixModalTarget(null) }}
        companyCode={companyCode}
        onSelect={(p) => {
          if (prefixModalTarget === "gen") {
            onChangeGen({ prefix_code: p.prefix_code })
          } else if (rowDraft) {
            setRowDraft({ ...rowDraft, prefix_code: p.prefix_code })
          }
          setPrefixModalTarget(null)
        }}
      />

      <GlAccountLookupModal
        open={accModalTarget !== null}
        onOpenChange={(o) => { if (!o) setAccModalTarget(null) }}
        companyCode={companyCode}
        detailOnly={true}
        onSelect={(acc) => {
          if (accModalTarget === "gen") {
            onChangeGen({
              account_code: acc.account_code,
              account_name: acc.display_name || acc.thai_name,
            })
          } else if (rowDraft) {
            setRowDraft({
              ...rowDraft,
              account_code: acc.account_code,
              account_name: acc.display_name || acc.thai_name,
            })
          }
          setAccModalTarget(null)
        }}
      />
    </div>
  )
}
