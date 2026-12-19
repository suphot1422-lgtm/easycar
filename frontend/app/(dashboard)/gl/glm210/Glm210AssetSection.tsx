"use client"

import React, { useCallback, useMemo, useState } from "react"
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
import { Check, Pencil, Plus, Trash2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatGlAccountCode, GL_API_BASE } from "../_shared/glUtils"
import { GlLookupModalShell } from "../_shared/GlLookupModals"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import {
  fetchGlAccountLiveOptions,
  fetchGlAssetSubtypeLiveOptions,
  fetchGlUndisposedAssetLiveOptions,
  fetchGlVendorLiveOptions,
} from "../_shared/glLiveSearchFetchers"
import {
  Glm210AssetItem,
  Glm210AssetSubtypeOption,
  Glm210SubLedgerMeta,
  Glm210UndisposedAssetOption,
} from "./types"

interface Glm210AssetSectionProps {
  linkType: "3" | "4"
  companyCode: string
  lineAmount: number
  isDebitLine: boolean
  isReadOnly: boolean
  meta: Glm210SubLedgerMeta | null
  items: Glm210AssetItem[]
  draft: Glm210AssetItem
  editingIndex: number | null
  onChangeItems: (items: Glm210AssetItem[]) => void
  onChangeDraft: (draft: Glm210AssetItem) => void
  onChangeEditingIndex: (idx: number | null) => void
  onOpenVendorLookup: () => void
  onOpenAccountLookup: () => void
  onFetchVendorInfo: (code: string) => void
  onClearError: () => void
  onLocalError: (msg: string) => void
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground"

export function calcAssetEndDateDmy(startDmy: string, years: number): string {
  const parts = (startDmy || "").trim().split("/")
  if (parts.length !== 3) return startDmy || ""
  const dd = parseInt(parts[0], 10)
  const mm = parseInt(parts[1], 10)
  const yy = parseInt(parts[2], 10)
  if (!dd || !mm || Number.isNaN(yy)) return startDmy || ""
  if (!years || years <= 0) return startDmy
  const yyyy = (yy < 50 ? 2000 : 2000) + yy
  const targetYear = yyyy + years
  const lastDay = new Date(targetYear, mm, 0).getDate()
  const base = new Date(targetYear, mm - 1, Math.min(dd, lastDay))
  base.setDate(base.getDate() - 1)
  const rdd = String(base.getDate()).padStart(2, "0")
  const rmm = String(base.getMonth() + 1).padStart(2, "0")
  const ryy = String(base.getFullYear()).slice(-2)
  return `${rdd}/${rmm}/${ryy}`
}

function previewBarcode(d: Glm210AssetItem): string {
  if (!d.asset_group || !d.asset_type || !d.asset_serial) return d.barcode || "-"
  const parts = (d.tax_invoice_date || "").split("/")
  const mm = parts[1] || "01"
  const yy = parts[2] || "26"
  return `${d.asset_group.slice(0, 2)}${d.asset_type.slice(0, 2)}${(d.dept_code || "00").slice(0, 2)}${d.asset_type.slice(2, 4)}-${String(d.asset_serial).padStart(4, "0")}-${mm}${yy}`
}

export function Glm210AssetSection({
  linkType,
  companyCode,
  lineAmount,
  isDebitLine,
  isReadOnly,
  meta,
  items,
  draft,
  editingIndex,
  onChangeItems,
  onChangeDraft,
  onChangeEditingIndex,
  onOpenVendorLookup,
  onOpenAccountLookup,
  onFetchVendorInfo,
  onClearError,
  onLocalError,
}: Glm210AssetSectionProps) {
  const isAdd = linkType === "3"
  const [subtypeModalOpen, setSubtypeModalOpen] = useState(false)
  const [undisposedModalOpen, setUndisposedModalOpen] = useState(false)

  const patchDraft = (patch: Partial<Glm210AssetItem>) => {
    onChangeDraft({ ...draft, ...patch })
    onClearError()
  }

  const savedSum = useMemo(() => {
    return items
      .filter((it, idx) => it.status !== "I" && idx !== editingIndex)
      .reduce(
        (acc, it) => acc + Number(isAdd ? it.base_amount || 0 : it.depreciated_amt || 0),
        0
      )
  }, [items, editingIndex, isAdd])

  const curDraftAmt =
    draft.status !== "I"
      ? Number(isAdd ? draft.base_amount || 0 : draft.depreciated_amt || 0)
      : 0
  const totalRecorded = savedSum + curDraftAmt
  const balance = isAdd ? lineAmount - totalRecorded : totalRecorded

  const fetchSubtypes = useCallback(
    async (q: string): Promise<Glm210AssetSubtypeOption[]> => {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        branch_code: draft.branch_code || "00",
        asset_group: draft.asset_group || "",
      })
      if (q) qs.set("search", q)
      const res = await fetch(`${GL_API_BASE}/glm210/subledger/asset-subtypes?${qs.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return Array.isArray(json?.items) ? json.items : []
    },
    [companyCode, draft.branch_code, draft.asset_group]
  )

  const fetchUndisposed = useCallback(
    async (q: string): Promise<Glm210UndisposedAssetOption[]> => {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        branch_code: draft.branch_code || "",
        asset_group: draft.asset_group || "",
        dispose_date: draft.start_date || "",
      })
      if (q) qs.set("search", q)
      const res = await fetch(`${GL_API_BASE}/glm210/subledger/undisposed-assets?${qs.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return Array.isArray(json?.items) ? json.items : []
    },
    [companyCode, draft.branch_code, draft.asset_group, draft.start_date]
  )

  const handleAddOrUpdateItem = () => {
    if (!draft.tax_invoice_no.trim()) {
      onLocalError("กรุณาระบุเลขที่ใบกำกับภาษี / เอกสารทรัพย์สิน")
      return
    }
    if (!draft.asset_group.trim() || !draft.asset_type.trim()) {
      onLocalError("กรุณาระบุหมวดทรัพย์สินและประเภทย่อยทรัพย์สิน")
      return
    }
    if (isAdd) {
      if (draft.dep_type !== "100" && Number(draft.useful_life || 0) <= 0) {
        onLocalError("กรุณาระบุอายุการใช้งาน (ปี) มากกว่า 0")
        return
      }
      if (Number(draft.base_amount || 0) <= 0) {
        onLocalError("กรุณาระบุราคาทุนทรัพย์สินมากกว่า 0")
        return
      }
      if (!draft.asset_name.trim()) {
        onLocalError("กรุณาระบุชื่อ / รายละเอียดทรัพย์สิน")
        return
      }
      if (totalRecorded > lineAmount + 0.01) {
        if (editingIndex === null) {
          onLocalError("ยอดรวมราคาทุนทรัพย์สินเกินยอดบรรทัดบัญชี")
          return
        }
        const next = items.map((it, idx) =>
          idx === editingIndex ? { ...draft, sub_seq: idx + 1 } : it
        )
        onChangeItems(next)
        const overAmt = Math.round((totalRecorded - lineAmount) * 100) / 100
        const nextIdx = editingIndex + 1 < next.length ? editingIndex + 1 : editingIndex
        onChangeEditingIndex(nextIdx)
        onChangeDraft({ ...next[nextIdx] })
        onLocalError(
          `อัปเดตทรัพย์สิน #${editingIndex + 1} แล้ว (รวม ${totalRecorded.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท) — ยังเกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) อยู่ ${overAmt.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท กรุณาแก้ไขรายการถัดไปให้ยอดรวมเท่ากับยอดบรรทัดบัญชี`
        )
        return
      }
    } else {
      if (Number(draft.asset_serial || 0) <= 0) {
        onLocalError("กรุณาเลือกทรัพย์สินที่ต้องการจำหน่าย (กด F2 / แว่นขยาย)")
        return
      }
      if (Number(draft.depreciated_amt || 0) <= 0) {
        onLocalError("กรุณาระบุยอดค่าเสื่อมราคาสะสมมากกว่า 0")
        return
      }
    }
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < items.length) {
      const next = items.map((it, idx) =>
        idx === editingIndex ? { ...draft, sub_seq: idx + 1 } : it
      )
      onChangeItems(next)
      onChangeEditingIndex(null)
    } else {
      onChangeItems([...items, { ...draft, sub_seq: items.length + 1 }])
    }
    const rem = isAdd ? Math.max(0, Number((lineAmount - totalRecorded).toFixed(2))) : 0
    onChangeDraft({
      ...draft,
      asset_type: "",
      asset_type_name: "",
      asset_serial: 0,
      barcode: "",
      base_amount: rem,
      salvage_value: draft.dep_type === "100" ? rem : 1,
      depreciated_amt: 0,
      asset_name: isAdd ? draft.asset_name : "",
      asset_desc2: isAdd ? draft.asset_desc2 : "",
    })
  }

  const subSeqNo = editingIndex !== null ? editingIndex + 1 : items.length + 1
  const depTypes = meta?.depreciation_types || [
    { code: "100", thai_name: "ไม่คิดค่าเสื่อม" },
    { code: "101", thai_name: "คิดค่าเสื่อมแบบเส้นตรง" },
  ]

  return (
    <div className="space-y-3">
      {/* Top Status & Balance Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded border border-slate-200 dark:border-border bg-slate-50 dark:bg-slate-900/50 text-xs">
        <div className="flex items-center gap-3">
          <span>
            ลำดับทรัพย์สิน:{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              #{subSeqNo}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            ด้านบัญชี:{" "}
            <strong className={isDebitLine ? "text-emerald-700" : "text-blue-700"}>
              {isDebitLine ? "เดบิต" : "เครดิต"}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            ยอดบรรทัดบัญชี:{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span>
            {isAdd ? "ยอดราคาทุนรวม:" : "ค่าเสื่อมสะสมรวม:"}{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {totalRecorded.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            {isAdd ? "คงเหลือ:" : "สถานะ:"}{" "}
            <strong
              className={cn(
                "font-mono",
                isAdd && balance < -0.01 ? "text-rose-600" : "text-emerald-700"
              )}
            >
              {isAdd
                ? balance.toLocaleString("en-US", { minimumFractionDigits: 2 })
                : `${items.length || 1} รายการ`}
            </strong>
          </span>
        </div>
      </div>

      {/* Section 1: ข้อมูลเอกสารทรัพย์สิน */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          1. ข้อมูลเอกสารทรัพย์สิน
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-7 flex items-center gap-2 min-w-0">
            <label className={LBL}>ประเภทเอกสาร *</label>
            <select
              value={isAdd ? "1" : draft.doc_type}
              disabled={isReadOnly || isAdd}
              onChange={(e) => patchDraft({ doc_type: e.target.value as "1" | "2" })}
              className={SEL}
            >
              {isAdd ? (
                <option value="1">1 — ซื้อทรัพย์สิน</option>
              ) : (
                <>
                  <option value="1">1 — ขายทรัพย์สิน</option>
                  <option value="2">2 — ชำรุด / ตัดจำหน่าย</option>
                </>
              )}
            </select>
          </div>
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>สถานะ</label>
            <select
              value={draft.status || "A"}
              disabled={isReadOnly}
              onChange={(e) => patchDraft({ status: e.target.value as "A" | "I" })}
              className={SEL}
            >
              <option value="A">ปกติ</option>
              <option value="I">ยกเลิก</option>
            </select>
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>สาขา</label>
            <select
              value={draft.branch_code}
              disabled={isReadOnly}
              onChange={(e) => patchDraft({ branch_code: e.target.value })}
              className={SEL}
            >
              {(meta?.branches || []).length === 0 && (
                <option value={draft.branch_code || "00"}>{draft.branch_code || "00"}</option>
              )}
              {(meta?.branches || []).map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.thai_name || b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>แผนก</label>
            <select
              value={draft.dept_code}
              disabled={isReadOnly}
              onChange={(e) => patchDraft({ dept_code: e.target.value })}
              className={SEL}
            >
              {!(meta?.departments || []).some((d) => d.code === draft.dept_code) && (
                <option value={draft.dept_code || "00"}>{draft.dept_code || "00"}</option>
              )}
              {(meta?.departments || []).map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.thai_name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-7 flex items-center gap-2 min-w-0">
            <label className={LBL}>เลขที่ใบกำกับภาษี / เอกสาร *</label>
            <Input
              value={draft.tax_invoice_no}
              maxLength={15}
              disabled={isReadOnly}
              onChange={(e) => patchDraft({ tax_invoice_no: e.target.value.toUpperCase() })}
              className="h-7 flex-1 min-w-0 text-xs font-mono uppercase"
            />
          </div>
          <div className="md:col-span-5 flex items-center gap-2 min-w-0">
            <label className={LBL}>วันที่เอกสาร</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                value={draft.tax_invoice_date}
                disabled={isReadOnly}
                onChange={(d) => patchDraft({ tax_invoice_date: d })}
                inputClassName="h-7 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: ข้อมูลคู่ค้า บัญชี และรหัสทรัพย์สิน */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          2. ข้อมูลผู้ขาย บัญชี และรหัสทรัพย์สิน
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสเจ้าหนี้ / คู่ค้า</label>
            <AS400LiveSearchInput
              value={draft.partner_code}
              maxLength={5}
              disabled={isReadOnly || !isAdd}
              uppercase
              wrapperClassName="w-32 shrink-0"
              buttonStyle={!isReadOnly && isAdd ? "inline-icon" : "none"}
              buttonTitle="ค้นหารหัสเจ้าหนี้ (F4)"
              fetchOptions={fetchGlVendorLiveOptions}
              onOpenLookup={!isReadOnly && isAdd ? onOpenVendorLookup : undefined}
              onBlurCustom={() => {
                if (!isReadOnly && isAdd && draft.partner_code.trim()) {
                  onFetchVendorInfo(draft.partner_code)
                }
              }}
              onChange={(next) => patchDraft({ partner_code: next })}
              onSelect={(opt) => {
                const r = opt.raw
                patchDraft({
                  partner_code: r.code,
                  partner_name: r.display_name || r.thai_name,
                })
                onFetchVendorInfo(r.code)
              }}
              inputClassName="h-7 w-full text-xs font-mono uppercase"
            />
            <Input
              value={draft.partner_name}
              disabled
              className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
            />
          </div>

          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสบัญชีทรัพย์สิน</label>
            <AS400LiveSearchInput
              value={draft.account_code}
              maxLength={7}
              disabled={isReadOnly}
              uppercase
              stripDashes
              wrapperClassName="w-32 shrink-0"
              buttonStyle={isReadOnly ? "none" : "inline-icon"}
              buttonTitle="ค้นหารหัสบัญชี (F4)"
              fetchOptions={(q) => fetchGlAccountLiveOptions(companyCode, q, true)}
              onOpenLookup={isReadOnly ? undefined : onOpenAccountLookup}
              onChange={(next) => patchDraft({ account_code: next, account_name: "" })}
              onSelect={(opt) => {
                const r = opt.raw
                patchDraft({
                  account_code: r.account_code,
                  account_name: r.display_name || r.thai_name,
                })
              }}
              inputClassName="h-7 w-full text-xs font-mono"
            />
            <Input
              disabled
              value={
                draft.account_name
                  ? `${formatGlAccountCode(draft.account_code)} — ${draft.account_name}`
                  : formatGlAccountCode(draft.account_code)
              }
              className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
            />
          </div>

          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>รหัสทรัพย์สิน (หมวด / ประเภท / ลำดับ) *</label>
            <Input
              value={draft.asset_group}
              maxLength={2}
              disabled={isReadOnly || !isAdd}
              placeholder="หมวด"
              onChange={(e) => patchDraft({ asset_group: e.target.value.toUpperCase() })}
              className={cn("h-7 w-14 shrink-0 text-xs font-mono text-center uppercase", !isAdd && "bg-slate-50 dark:bg-slate-800/40")}
            />
            <AS400LiveSearchInput<Glm210AssetSubtypeOption | Glm210UndisposedAssetOption>
              value={draft.asset_type}
              maxLength={4}
              disabled={isReadOnly}
              uppercase
              placeholder="ประเภทย่อย"
              wrapperClassName="w-28 shrink-0"
              buttonStyle={isReadOnly ? "none" : "inline-icon"}
              buttonTitle={isAdd ? "ค้นหาประเภทย่อยทรัพย์สิน (F2)" : "ค้นหาทรัพย์สินที่ยังไม่จำหน่าย (F2)"}
              fetchOptions={async (q) =>
                isAdd
                  ? fetchGlAssetSubtypeLiveOptions(companyCode, draft.branch_code, draft.asset_group, q)
                  : fetchGlUndisposedAssetLiveOptions(
                      companyCode,
                      draft.branch_code,
                      draft.asset_group,
                      draft.start_date,
                      q
                    )
              }
              onOpenLookup={
                isReadOnly
                  ? undefined
                  : () => (isAdd ? setSubtypeModalOpen(true) : setUndisposedModalOpen(true))
              }
              onChange={(next) => patchDraft({ asset_type: next })}
              onSelect={(opt) => {
                if (isAdd) {
                  const r = opt.raw as Glm210AssetSubtypeOption
                  patchDraft({
                    asset_type: r.code,
                    asset_type_name: r.thai_name,
                    asset_serial: r.next_serial,
                  })
                } else {
                  const r = opt.raw as Glm210UndisposedAssetOption
                  patchDraft({
                    branch_code: r.branch_code || draft.branch_code,
                    dept_code: r.dept_code || draft.dept_code,
                    asset_group: r.asset_group,
                    asset_type: r.asset_type,
                    asset_serial: r.asset_serial,
                    barcode: r.barcode,
                    account_code: r.account_code || draft.account_code,
                    account_name: r.account_name || draft.account_name,
                    partner_code: r.vendor_code || draft.partner_code,
                    tax_invoice_no: r.tax_invoice_no || draft.tax_invoice_no,
                    tax_invoice_date: r.tax_invoice_date_formatted || draft.tax_invoice_date,
                    base_amount: r.cost_amount,
                    depreciated_amt: r.depreciated_amt,
                    asset_name: r.desc1 || draft.asset_name,
                    asset_desc2: r.desc2 || draft.asset_desc2,
                  })
                }
              }}
              inputClassName="h-7 w-full text-xs font-mono uppercase"
            />
            <Input
              type="text"
              inputMode="numeric"
              disabled={isReadOnly || isAdd}
              value={String(draft.asset_serial || 0)}
              onChange={(e) =>
                patchDraft({ asset_serial: parseInt(e.target.value.replace(/\D/g, ""), 10) || 0 })
              }
              className={cn("h-7 w-16 shrink-0 text-xs font-mono text-right", isAdd && "bg-slate-50 dark:bg-slate-800/40")}
              title="เลขลำดับทรัพย์สิน"
            />
            <Input
              disabled
              value={
                draft.asset_type_name
                  ? `${draft.asset_type_name} (${previewBarcode(draft)})`
                  : previewBarcode(draft)
              }
              className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
            />
          </div>
        </div>
      </div>

      {/* Section 3: ข้อมูลค่าเสื่อมราคาและรายละเอียดทรัพย์สิน */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          3. {isAdd ? "ข้อมูลค่าเสื่อมราคาและรายละเอียดทรัพย์สิน" : "ข้อมูลวันที่จำหน่าย ค่าเสื่อมสะสม และรายละเอียดทรัพย์สิน"}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          {isAdd ? (
            <>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>วิธีคิดค่าเสื่อม</label>
                <select
                  value={draft.dep_type || "101"}
                  disabled={isReadOnly}
                  onChange={(e) => {
                    const dt = e.target.value
                    const nextLife = dt === "100" ? 0 : draft.useful_life || 5
                    patchDraft({
                      dep_type: dt,
                      useful_life: nextLife,
                      end_date: calcAssetEndDateDmy(draft.start_date, nextLife),
                      salvage_value:
                        dt === "100" ? Number(draft.base_amount || 0) : Number(draft.salvage_value || 1) || 1,
                    })
                  }}
                  className={SEL}
                >
                  {depTypes.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.thai_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>วันที่เริ่มคิดค่าเสื่อม *</label>
                <div className="flex-1 min-w-0">
                  <AS400DatePicker
                    value={draft.start_date}
                    disabled={isReadOnly}
                    onChange={(d) =>
                      patchDraft({
                        start_date: d,
                        end_date: calcAssetEndDateDmy(d, draft.useful_life),
                      })
                    }
                    inputClassName="h-7 text-xs"
                  />
                </div>
              </div>

              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={LBL}>อายุใช้งาน (ปี)</label>
                <Input
                  type="text"
                  inputMode="numeric"
                  disabled={isReadOnly || draft.dep_type === "100"}
                  value={String(draft.useful_life ?? 5)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const yr = parseInt(e.target.value.replace(/\D/g, ""), 10) || 0
                    patchDraft({
                      useful_life: yr,
                      end_date: calcAssetEndDateDmy(draft.start_date, yr),
                    })
                  }}
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={LBL}>วันที่สิ้นสุด</label>
                <Input
                  disabled
                  value={draft.end_date || calcAssetEndDateDmy(draft.start_date, draft.useful_life)}
                  className="h-7 flex-1 min-w-0 text-xs font-mono bg-slate-50 dark:bg-slate-800/40"
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={LBL}>ราคาทุน (บาท) *</label>
                <AS400AmountInput
                  value={Number(draft.base_amount || 0)}
                  decimals={2}
                  disabled={isReadOnly}
                  onChange={(val) =>
                    patchDraft({
                      base_amount: val,
                      salvage_value:
                        draft.dep_type === "100" ? val : Number(draft.salvage_value || 1) || 1,
                    })
                  }
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                />
              </div>
              <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                <label className={LBL}>มูลค่าซาก</label>
                <AS400AmountInput
                  value={Number(draft.salvage_value ?? 1)}
                  decimals={2}
                  disabled={isReadOnly || draft.dep_type === "100"}
                  onChange={(val) => patchDraft({ salvage_value: val })}
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
                />
              </div>
            </>
          ) : (
            <>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>วันที่จำหน่าย / คิดค่าเสื่อมถึงวันที่ *</label>
                <div className="flex-1 min-w-0">
                  <AS400DatePicker
                    value={draft.start_date}
                    disabled={isReadOnly}
                    onChange={(d) => patchDraft({ start_date: d })}
                    inputClassName="h-7 text-xs"
                  />
                </div>
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={LBL}>ยอดค่าเสื่อมราคาสะสม *</label>
                <AS400AmountInput
                  value={Number(draft.depreciated_amt || 0)}
                  decimals={2}
                  disabled={isReadOnly}
                  onChange={(val) => patchDraft({ depreciated_amt: val })}
                  className="h-7 flex-1 min-w-0 text-xs font-mono text-right font-semibold"
                />
              </div>
            </>
          )}

          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>รายละเอียดทรัพย์สิน (1) *</label>
            <Input
              value={draft.asset_name}
              maxLength={50}
              disabled={isReadOnly || !isAdd}
              onChange={(e) => patchDraft({ asset_name: e.target.value })}
              className={cn("h-7 flex-1 min-w-0 text-xs", !isAdd && "bg-slate-50 dark:bg-slate-800/40")}
            />
          </div>
          <div className="md:col-span-12 flex items-center gap-2 min-w-0">
            <label className={LBL}>รายละเอียดเพิ่มเติม (2)</label>
            <Input
              value={draft.asset_desc2}
              maxLength={50}
              disabled={isReadOnly || !isAdd}
              onChange={(e) => patchDraft({ asset_desc2: e.target.value })}
              className={cn("h-7 flex-1 min-w-0 text-xs", !isAdd && "bg-slate-50 dark:bg-slate-800/40")}
            />
          </div>
        </div>
      </div>

      {/* Multi-asset row toolbar & list */}
      <div className="space-y-2">
        {!isReadOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              * หากมีทรัพย์สินหลายรายการในบรรทัดนี้ กด &ldquo;เพิ่มรายการเข้าตารางย่อย&rdquo; ทีละรายการ (หากมี 1 รายการ กด ตกลง ด้านล่างได้ทันที)
            </span>
            <div className="flex items-center gap-1.5">
              {editingIndex !== null && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onChangeEditingIndex(null)}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <X className="w-3 h-3" />
                  ยกเลิกแก้ไขรายการ
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddOrUpdateItem}
                className="h-7 px-3 text-xs border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-semibold gap-1"
              >
                {editingIndex !== null ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {editingIndex !== null ? "อัปเดตรายการในตาราง" : "เพิ่มรายการเข้าตารางย่อย"}
              </Button>
            </div>
          </div>
        )}

        {items.length > 0 && (
          <div className="border border-border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50 dark:bg-slate-900">
                  <TableHead className="w-10 text-center text-[11px]">#</TableHead>
                  <TableHead className="w-28 text-[11px]">รหัสทรัพย์สิน</TableHead>
                  <TableHead className="text-[11px]">รายละเอียดทรัพย์สิน</TableHead>
                  <TableHead className="w-28 text-[11px]">เลขเอกสาร</TableHead>
                  <TableHead className="w-28 text-right text-[11px]">
                    {isAdd ? "ราคาทุน" : "ค่าเสื่อมสะสม"}
                  </TableHead>
                  {!isReadOnly && <TableHead className="w-16 text-center text-[11px]">จัดการ</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((it, idx) => (
                  <TableRow key={`${it.asset_group}-${it.asset_type}-${idx}`}>
                    <TableCell className="text-center font-mono text-xs">{idx + 1}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {it.asset_group}-{it.asset_type}-{it.asset_serial || "ใหม่"}
                    </TableCell>
                    <TableCell className="text-xs truncate max-w-[200px]">{it.asset_name}</TableCell>
                    <TableCell className="font-mono text-xs">{it.tax_invoice_no}</TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {Number(isAdd ? it.base_amount : it.depreciated_amt).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </TableCell>
                    {!isReadOnly && (
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onChangeDraft({ ...it })
                              onChangeEditingIndex(idx)
                            }}
                            className="p-1 text-slate-500 hover:text-blue-600"
                            title="แก้ไขรายการ"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeItems(items.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-500 hover:text-rose-600"
                            title="ลบรายการ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Asset Subtype Lookup (Lk=3) */}
      <GlLookupModalShell<Glm210AssetSubtypeOption>
        open={subtypeModalOpen}
        onOpenChange={setSubtypeModalOpen}
        title={`ค้นหาประเภทย่อยทรัพย์สิน (หมวด ${draft.asset_group || "-"})`}
        subtitle={`สาขา ${draft.branch_code || "00"} · เลือกประเภทย่อยเพื่อรับเลขลำดับถัดไปอัตโนมัติ`}
        searchPlaceholder="ค้นหารหัสประเภทย่อย หรือชื่อทรัพย์สิน..."
        fetchItems={fetchSubtypes}
        getRowKey={(r, i) => `${r.code}-${i}`}
        onSelect={(item) => {
          patchDraft({
            asset_type: item.code,
            asset_type_name: item.thai_name,
            asset_serial: item.next_serial,
          })
          setSubtypeModalOpen(false)
        }}
        columns={[
          { header: "รหัสย่อย", className: "w-24 font-mono font-bold text-emerald-700", render: (r) => r.code },
          { header: "ชื่อประเภททรัพย์สิน", render: (r) => r.thai_name },
          { header: "ลำดับถัดไป", className: "w-28 text-right font-mono", render: (r) => String(r.next_serial) },
        ]}
      />

      {/* Undisposed Assets Lookup (Lk=4) */}
      <GlLookupModalShell<Glm210UndisposedAssetOption>
        open={undisposedModalOpen}
        onOpenChange={setUndisposedModalOpen}
        title="ค้นหาทรัพย์สินที่ยังไม่จำหน่าย"
        subtitle={`บริษัท ${companyCode} · คำนวณค่าเสื่อมสะสมถึงวันที่ ${draft.start_date || "-"}`}
        searchPlaceholder="ค้นหาบาร์โค้ด, รหัสย่อย, เลขที่เอกสาร หรือชื่อทรัพย์สิน..."
        fetchItems={fetchUndisposed}
        getRowKey={(r, i) => `${r.asset_group}-${r.asset_type}-${r.asset_serial}-${i}`}
        maxWidthClass="max-w-4xl"
        onSelect={(item) => {
          patchDraft({
            branch_code: item.branch_code || draft.branch_code,
            dept_code: item.dept_code || draft.dept_code,
            asset_group: item.asset_group,
            asset_type: item.asset_type,
            asset_serial: item.asset_serial,
            barcode: item.barcode,
            asset_type_name: item.barcode,
            account_code: item.account_code || draft.account_code,
            account_name: item.account_name || draft.account_name,
            partner_code: item.vendor_code || draft.partner_code,
            depreciated_amt: item.depreciated_amt,
            asset_name: item.desc1,
            asset_desc2: item.desc2,
          })
          setUndisposedModalOpen(false)
        }}
        columns={[
          { header: "รหัสบาร์โค้ด", className: "w-44 font-mono text-xs font-bold text-emerald-700", render: (r) => r.barcode || `${r.asset_group}-${r.asset_type}-${r.asset_serial}` },
          { header: "รายละเอียด", className: "text-xs", render: (r) => r.desc1 },
          { header: "วันที่เริ่ม", className: "w-24 font-mono text-center text-xs", render: (r) => r.start_date_formatted },
          { header: "ราคาทุน", className: "w-24 text-right font-mono text-xs", render: (r) => r.cost_amount.toLocaleString("en-US", { minimumFractionDigits: 2 }) },
          { header: "ค่าเสื่อมสะสม", className: "w-24 text-right font-mono text-xs font-semibold text-blue-700", render: (r) => r.depreciated_amt.toLocaleString("en-US", { minimumFractionDigits: 2 }) },
          { header: "คงเหลือสุทธิ", className: "w-24 text-right font-mono text-xs", render: (r) => r.net_value.toLocaleString("en-US", { minimumFractionDigits: 2 }) },
        ]}
      />
    </div>
  )
}
