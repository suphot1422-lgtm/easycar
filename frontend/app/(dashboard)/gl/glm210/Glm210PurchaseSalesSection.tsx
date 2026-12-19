"use client"

import React from "react"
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
import { AlertCircle, Check, Pencil, Plus, Trash2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { AS400LiveSearchInput } from "@/components/ui/as400-live-search-input"
import {
  fetchGlAccountLiveOptions,
  fetchGlCustomerLiveOptions,
  fetchGlVendorLiveOptions,
} from "../_shared/glLiveSearchFetchers"
import {
  Glm210PurchaseSalesItem,
  Glm210SubLedgerMeta,
  PurchaseSalesDocType,
  VatDocType,
} from "./types"

interface Glm210PurchaseSalesSectionProps {
  linkType: "1" | "2"
  companyCode: string
  lineAccountCode: string
  lineAmount: number
  isDebitLine: boolean
  isReadOnly: boolean
  meta: Glm210SubLedgerMeta | null
  items: Glm210PurchaseSalesItem[]
  draft: Glm210PurchaseSalesItem
  editingIndex: number | null
  isWalkinPartner: boolean
  onChangeItems: (items: Glm210PurchaseSalesItem[]) => void
  onChangeDraft: (next: Glm210PurchaseSalesItem) => void
  onChangeEditingIndex: (idx: number | null) => void
  onOpenPartnerLookup: () => void
  onOpenAccountLookup: () => void
  onFetchPartnerInfo: (code: string) => void
  onClearError: () => void
  onLocalError: (msg: string) => void
  onCheckDuplicate?: (
    item: Glm210PurchaseSalesItem,
    sameLineItems: Glm210PurchaseSalesItem[],
    ignoreIndex: number | null
  ) => Promise<string | null>
}

const LBL =
  "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
const SEL =
  "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs text-slate-800 dark:text-foreground disabled:bg-slate-50 dark:disabled:bg-slate-900"

const fmtAmt = (n: number) =>
  Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export function Glm210PurchaseSalesSection({
  linkType,
  companyCode,
  lineAmount,
  isDebitLine,
  isReadOnly,
  meta,
  items,
  draft,
  editingIndex,
  isWalkinPartner,
  onChangeItems,
  onChangeDraft,
  onChangeEditingIndex,
  onOpenPartnerLookup,
  onOpenAccountLookup,
  onFetchPartnerInfo,
  onClearError,
  onLocalError,
  onCheckDuplicate,
}: Glm210PurchaseSalesSectionProps) {
  const isPurchase = linkType === "1"
  const partnerLabel = isPurchase ? "เจ้าหนี้" : "ลูกหนี้"
  const isTaxInvMulti = draft.doc_type === "1" || draft.doc_type === "4"
  const isLinkApAr = draft.doc_type === "4"
  const isCreditNote = draft.doc_type === "3"
  const applyDocSign = (v: number, dt: PurchaseSalesDocType = draft.doc_type) => {
    if (dt === "3") return -Math.abs(v)
    if (dt === "4") return v
    return Math.abs(v)
  }
  const signedWithRef = (mag: number, refVal: number) => {
    if (isCreditNote) return -Math.abs(mag)
    if (isLinkApAr) return refVal < 0 ? -Math.abs(mag) : Math.abs(mag)
    return Math.abs(mag)
  }

  const patchDraft = (patch: Partial<Glm210PurchaseSalesItem>) => {
    onClearError()
    onChangeDraft({ ...draft, ...patch })
  }

  const itemEffAmt = (it: Glm210PurchaseSalesItem) =>
    isLinkApAr
      ? it.status !== "I"
        ? Number(it.base_amount || 0) + (it.has_vat === "Y" ? Number(it.vat_amount || 0) : 0)
        : 0
      : it.status !== "I" && it.has_vat === "Y"
        ? Number(it.vat_amount || 0)
        : 0
  const savedActiveTotal = items
    .filter((_, idx) => idx !== editingIndex)
    .reduce((acc, it) => acc + itemEffAmt(it), 0)
  const draftActiveAmt = itemEffAmt(draft)
  const usedTotal = isTaxInvMulti
    ? savedActiveTotal + draftActiveAmt
    : Number(draft.base_amount || 0) + Number(draft.has_vat === "Y" ? draft.vat_amount || 0 : 0)
  const remainBal = Math.round((lineAmount - (isLinkApAr ? Math.abs(usedTotal) : usedTotal)) * 100) / 100

  const sideWarning = (() => {
    if (isPurchase && draft.doc_type === "2" && !isDebitLine) {
      return "ใบเพิ่มหนี้ระบบซื้อ ใช้ได้เฉพาะบรรทัดด้านเดบิตเท่านั้น"
    }
    if (isPurchase && draft.doc_type === "3" && isDebitLine) {
      return "ใบลดหนี้ระบบซื้อ ใช้ได้เฉพาะบรรทัดด้านเครดิตเท่านั้น"
    }
    if (!isPurchase && draft.doc_type === "2" && isDebitLine) {
      return "ใบเพิ่มหนี้ระบบขาย ใช้ได้เฉพาะบรรทัดด้านเครดิตเท่านั้น"
    }
    if (!isPurchase && draft.doc_type === "3" && !isDebitLine) {
      return "ใบลดหนี้ระบบขาย ใช้ได้เฉพาะบรรทัดด้านเดบิตเท่านั้น"
    }
    return null
  })()

  const handleAddOrUpdateSubItem = async () => {
    onClearError()
    if (!draft.tax_invoice_no.trim()) {
      onLocalError("กรุณาระบุเลขที่ใบกำกับภาษี / เอกสาร")
      return
    }
    if (!draft.partner_code.trim()) {
      onLocalError(`กรุณาระบุรหัส${partnerLabel}`)
      return
    }
    if (!draft.partner_name.trim()) {
      onLocalError(`กรุณาระบุชื่อ${partnerLabel}`)
      return
    }
    if (
      isLinkApAr
        ? Math.abs(Number(draft.cur_amount || 0)) <= 0 || Math.abs(Number(draft.base_amount || 0)) <= 0
        : Number(draft.cur_amount || 0) <= 0 || Number(draft.base_amount || 0) <= 0
    ) {
      onLocalError(
        isLinkApAr
          ? "กรุณาระบุมูลค่าฐานภาษีก่อนภาษีมูลค่าเพิ่มไม่เท่ากับ 0"
          : "กรุณาระบุมูลค่าฐานภาษีก่อนภาษีมูลค่าเพิ่มมากกว่า 0"
      )
      return
    }
    if (
      draft.has_vat === "Y" &&
      Number(draft.vat_rate || 0) > 0 &&
      Math.abs(Number(draft.vat_amount || 0)) >= Math.abs(Number(draft.base_amount || 0))
    ) {
      onLocalError("ยอดภาษีมูลค่าเพิ่มต้องน้อยกว่ามูลค่าฐานภาษี (กรุณาระบุมูลค่าฐานภาษีก่อน VAT)")
      return
    }
    if (isPurchase && draft.doc_type === "4" && !draft.vendor_type?.trim()) {
      onLocalError("กรุณาเลือกประเภทเจ้าหนี้สำหรับการเชื่อมระบบเจ้าหนี้")
      return
    }
    const cleanItem: Glm210PurchaseSalesItem = {
      ...draft,
      doc_type: draft.doc_type,
      tax_invoice_no: draft.tax_invoice_no.trim().toUpperCase(),
      partner_code: draft.partner_code.trim().toUpperCase(),
    }
    if (onCheckDuplicate && cleanItem.status !== "I") {
      const dupErr = await onCheckDuplicate(cleanItem, items, editingIndex)
      if (dupErr) {
        onLocalError(dupErr)
        return
      }
    }
    let nextItems: Glm210PurchaseSalesItem[]
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < items.length) {
      nextItems = items.map((it, i) => (i === editingIndex ? cleanItem : it))
    } else {
      nextItems = [...items, { ...cleanItem, sub_seq: items.length + 1 }]
    }
    const nextActiveItems = isLinkApAr
      ? nextItems.filter((it) => it.status !== "I")
      : nextItems.filter((it) => it.status !== "I" && it.has_vat === "Y")
    const nextSum = Math.round(nextActiveItems.reduce((acc, it) => acc + itemEffAmt(it), 0) * 100) / 100
    const effNextSum = isLinkApAr ? Math.round(Math.abs(nextSum) * 100) / 100 : nextSum
    const sumLabel = isLinkApAr ? "ยอดมูลค่ารวมภาษี" : "ยอดภาษีรวม"
    const docLabel = isLinkApAr ? "ใบตั้งหนี้" : "ใบกำกับภาษี"
    if (effNextSum > lineAmount + 0.01) {
      if (editingIndex === null) {
        onLocalError(`${sumLabel} (${nextSum.toLocaleString("en-US", { minimumFractionDigits: 2 })}) เกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })})`)
        return
      }
      const normalized = nextItems.map((it, i) => ({ ...it, sub_seq: i + 1 }))
      onChangeItems(normalized)
      const overAmt = Math.round((effNextSum - lineAmount) * 100) / 100
      const nextIdx = editingIndex + 1 < normalized.length ? editingIndex + 1 : editingIndex
      onChangeEditingIndex(nextIdx)
      onChangeDraft({ ...normalized[nextIdx] })
      onLocalError(
        `อัปเดตใบย่อย #${editingIndex + 1} แล้ว (รวม ${nextSum.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท) — ยังเกินยอดบรรทัดบัญชี (${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) อยู่ ${overAmt.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท กรุณาแก้ไขใบย่อยถัดไปให้ยอดรวมเท่ากับยอดบรรทัดบัญชี`
      )
      return
    }
    onChangeItems(nextItems.map((it, i) => ({ ...it, sub_seq: i + 1 })))
    onChangeEditingIndex(null)
    const defaultRate = meta?.default_vat_rate ?? 7
    onChangeDraft({
      ...cleanItem,
      tax_invoice_no: "",
      cur_amount: 0,
      base_amount: 0,
      vat_rate: cleanItem.has_vat === "Y" ? defaultRate : 0,
      vat_amount: 0,
      status: "A",
    })
    const nextRemain = Math.round((lineAmount - effNextSum) * 100) / 100
    if (nextActiveItems.length > 0 && nextRemain > 0.01) {
      onLocalError(
        `บันทึกใบย่อยแล้ว (รวม ${nextSum.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท) — กรุณากรอก${docLabel}ใบที่ #${nextItems.length + 1} อีก ${nextRemain.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท ให้ครบยอดบรรทัดบัญชี ${lineAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท`
      )
    }
  }

  const handleDocTypeChange = (nextType: PurchaseSalesDocType) => {
    if (items.length > 0 && nextType !== items[0].doc_type) {
      onLocalError("กรุณาลบรายการใบย่อยในตารางออกก่อนเปลี่ยนประเภทเอกสาร")
      return
    }
    patchDraft({
      doc_type: nextType,
      cur_amount: applyDocSign(Number(draft.cur_amount || 0), nextType),
      base_amount: applyDocSign(Number(draft.base_amount || 0), nextType),
      vat_amount: draft.has_vat === "Y" ? applyDocSign(Number(draft.vat_amount || 0), nextType) : 0,
    })
  }

  return (
    <div className="space-y-2.5">
      {/* Top Status & Balance Bar */}
      <div className="rounded-lg border border-slate-200 dark:border-border bg-slate-50 dark:bg-slate-900/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            ลำดับใบย่อย:{" "}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {isTaxInvMulti
                ? editingIndex !== null
                  ? `#${editingIndex + 1} (แก้ไข)`
                  : `#${items.length + 1}`
                : "#1"}
            </strong>
          </span>
          <span>
            ด้านบัญชี:{" "}
            <strong className={isDebitLine ? "text-emerald-700 dark:text-emerald-400" : "text-sky-700 dark:text-sky-400"}>
              {isDebitLine ? "เดบิต" : "เครดิต"}
            </strong>
          </span>
          <span>
            ยอดบรรทัดบัญชี: <strong className="font-mono">{fmtAmt(lineAmount)}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500">
            {draft.doc_type === "1" ? "ยอดภาษีที่บันทึก:" : isLinkApAr ? "มูลค่ารวมภาษีที่บันทึก:" : "มูลค่ารวมภาษี:"}
          </span>
          <strong className="font-mono text-slate-800 dark:text-slate-200">{fmtAmt(usedTotal)}</strong>
          {isTaxInvMulti && (
            <>
              <span className="text-slate-400">|</span>
              <span className="text-slate-500">คงเหลือ:</span>
              <strong
                className={cn(
                  "font-mono",
                  Math.abs(remainBal) < 0.01
                    ? "text-emerald-700 dark:text-emerald-400"
                    : remainBal < 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-amber-700 dark:text-amber-400"
                )}
              >
                {fmtAmt(remainBal)}
              </strong>
            </>
          )}
        </div>
      </div>

      {sideWarning && (
        <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{sideWarning}</span>
        </div>
      )}

      {/* Section 1: ข้อมูลเอกสาร */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          1. ข้อมูลเอกสาร
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
        {/* Row 1: ประเภทเอกสาร (1-4) + สถานะ */}
        <div className="md:col-span-8 flex items-center gap-2 min-w-0">
          <label className={LBL}>ประเภทเอกสาร *</label>
          <select
            value={draft.doc_type}
            disabled={isReadOnly}
            onChange={(e) => handleDocTypeChange(e.target.value as PurchaseSalesDocType)}
            className={SEL}
          >
            <option value="1">1 — ใบกำกับภาษี</option>
            <option value="2">2 — ใบเพิ่มหนี้</option>
            <option value="3">3 — ใบลดหนี้</option>
            <option value="4">
              {isPurchase ? "4 — เชื่อมระบบเจ้าหนี้" : "4 — เชื่อมระบบลูกหนี้"}
            </option>
          </select>
        </div>
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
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

        {/* Row 2: สาขา + แผนก */}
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

        {/* Row 3: เลขที่ใบกำกับภาษี / เอกสาร + วันที่ */}
        <div className="md:col-span-7 flex items-center gap-2 min-w-0">
          <label className={LBL}>เลขที่ใบกำกับภาษี / เอกสาร *</label>
          <Input
            value={draft.tax_invoice_no}
            maxLength={15}
            disabled={isReadOnly}
            onChange={(e) =>
              patchDraft({ tax_invoice_no: e.target.value.toUpperCase() })
            }
            onBlur={async () => {
              if (!onCheckDuplicate || draft.status === "I") return
              if (!draft.tax_invoice_no.trim() || !draft.partner_code.trim()) return
              const dupErr = await onCheckDuplicate(draft, items, editingIndex)
              if (dupErr) onLocalError(dupErr)
            }}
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

      {/* Section 2: ข้อมูลเจ้าหนี้ / ลูกหนี้ และบัญชี */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          2. ข้อมูล{partnerLabel}และบัญชี
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">

        {isPurchase && (
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className={LBL}>
              ประเภทเจ้าหนี้{draft.doc_type === "4" ? " *" : ""}
            </label>
            <select
              value={draft.vendor_type}
              disabled={isReadOnly}
              onChange={(e) => patchDraft({ vendor_type: e.target.value })}
              className={SEL}
            >
              <option value="">— เลือกประเภทเจ้าหนี้ —</option>
              {(meta?.vendor_types || []).map((v) => (
                <option key={v.code} value={v.code}>
                  {v.code} — {v.thai_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Row 4: รหัส + ชื่อเจ้าหนี้ / ลูกหนี้ */}
        <div className="md:col-span-12 flex items-center gap-2 min-w-0">
          <label className={LBL}>รหัส{partnerLabel} *</label>
          <AS400LiveSearchInput
            value={draft.partner_code}
            maxLength={isPurchase ? 5 : 7}
            disabled={isReadOnly}
            uppercase
            wrapperClassName="w-32 shrink-0"
            buttonStyle={isReadOnly ? "none" : "inline-icon"}
            buttonTitle={`ค้นหารหัส${partnerLabel} (F4)`}
            fetchOptions={isPurchase ? fetchGlVendorLiveOptions : fetchGlCustomerLiveOptions}
            onOpenLookup={isReadOnly ? undefined : onOpenPartnerLookup}
            onBlurCustom={() => {
              if (!isReadOnly && draft.partner_code.trim()) {
                onFetchPartnerInfo(draft.partner_code)
              }
            }}
            onChange={(next) => patchDraft({ partner_code: next })}
            onSelect={(opt) => {
              const r = opt.raw
              patchDraft({
                partner_code: r.code,
                partner_name: r.display_name || r.thai_name,
              })
              onFetchPartnerInfo(r.code)
            }}
            inputClassName="h-7 w-full text-xs font-mono uppercase"
          />
          <Input
            value={draft.partner_name}
            maxLength={40}
            disabled={isReadOnly || !isWalkinPartner}
            placeholder={isWalkinPartner ? `ระบุชื่อ${partnerLabel}ขาจร` : ""}
            onChange={(e) => patchDraft({ partner_name: e.target.value })}
            className={cn(
              "h-7 flex-1 min-w-0 text-xs",
              (!isWalkinPartner || isReadOnly) && "bg-slate-50 dark:bg-slate-800/40"
            )}
          />
          {isWalkinPartner && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 shrink-0">
              ขาจร (แก้ไขได้)
            </span>
          )}
        </div>

        {/* Row 5: สถานประกอบการ / สาขา + เลขประจำตัวผู้เสียภาษี */}
        <div className="md:col-span-7 flex items-center gap-2 min-w-0">
          <label className={LBL}>สถานประกอบการ / สาขา</label>
          <select
            value={draft.establishment_type}
            disabled={isReadOnly || !isWalkinPartner}
            onChange={(e) => patchDraft({ establishment_type: e.target.value })}
            className={SEL}
          >
            {(meta?.establishment_types || []).length === 0 && (
              <>
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขา</option>
              </>
            )}
            {(meta?.establishment_types || []).map((est) => (
              <option key={est.code} value={est.code}>
                {est.code} — {est.thai_name}
              </option>
            ))}
          </select>
          <Input
            value={draft.branch_no}
            maxLength={5}
            disabled={isReadOnly || !isWalkinPartner}
            placeholder="สาขา 5 หลัก"
            onChange={(e) =>
              patchDraft({ branch_no: e.target.value.replace(/\D/g, "").slice(0, 5) })
            }
            className={cn(
              "h-7 w-24 shrink-0 text-xs font-mono text-center",
              (!isWalkinPartner || isReadOnly) && "bg-slate-50 dark:bg-slate-800/40"
            )}
          />
        </div>
        <div className="md:col-span-5 flex items-center gap-2 min-w-0">
          <label className={LBL}>เลขผู้เสียภาษี</label>
          <Input
            value={draft.tax_id}
            maxLength={13}
            disabled={isReadOnly || !isWalkinPartner}
            placeholder="13 หลัก"
            onChange={(e) =>
              patchDraft({ tax_id: e.target.value.replace(/\D/g, "").slice(0, 13) })
            }
            className={cn(
              "h-7 flex-1 min-w-0 text-xs font-mono",
              (!isWalkinPartner || isReadOnly) && "bg-slate-50 dark:bg-slate-800/40"
            )}
          />
        </div>
        {/* Row 6: รหัสบัญชี */}
        <div className="md:col-span-12 flex items-center gap-2 min-w-0">
          <label className={LBL}>รหัสบัญชี</label>
          <AS400LiveSearchInput
            value={draft.account_code}
            maxLength={7}
            disabled={isReadOnly}
            uppercase
            stripDashes
            wrapperClassName="w-32 shrink-0"
            buttonStyle={isReadOnly ? "none" : "inline-icon"}
            buttonTitle="ค้นหารหัสบัญชี 6 หลัก (F4)"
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
            value={draft.account_name || ""}
            className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/40"
          />
        </div>
        </div>
      </div>

      {/* Section 3: จำนวนเงินและภาษีมูลค่าเพิ่ม */}
      <div className="border border-border rounded-lg p-3 bg-card space-y-2">
        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-border pb-1.5">
          3. จำนวนเงินและภาษีมูลค่าเพิ่ม
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">

        {/* Row 7: สกุลเงิน / อัตราแลกเปลี่ยน + จำนวนเงินสกุล + จำนวนเงินบาท */}
        <div className="md:col-span-4 flex items-center gap-1.5 min-w-0">
          <label className={LBL}>สกุล / อัตรา</label>
          <select
            value={draft.currency_code}
            disabled={isReadOnly}
            onChange={(e) => {
              const code = e.target.value
              const curOpt = (meta?.currencies || []).find((c) => c.code === code)
              const rate = curOpt?.rate && curOpt.rate > 0 ? curOpt.rate : 1
              const base = Math.round(Number(draft.cur_amount || 0) * rate * 100) / 100
              const vRate = draft.has_vat === "Y" ? Number(draft.vat_rate || 7) : 0
              patchDraft({
                currency_code: code,
                exchange_rate: rate,
                base_amount: base,
                vat_amount: draft.has_vat === "Y" ? Math.round(base * vRate) / 100 : 0,
              })
            }}
            className="h-7 w-20 shrink-0 px-1.5 rounded border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-mono"
          >
            {(meta?.currencies || []).length === 0 && <option value="BHT">BHT</option>}
            {(meta?.currencies || []).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
          <AS400AmountInput
            value={Number(draft.exchange_rate || 1)}
            decimals={4}
            disabled={isReadOnly || draft.currency_code === "BHT"}
            onChange={(rate) => {
              const curAmt = Number(draft.cur_amount || 0)
              const base = signedWithRef(Math.round(Math.abs(curAmt) * rate * 100) / 100, curAmt)
              const vRate = draft.has_vat === "Y" ? Number(draft.vat_rate || 7) : 0
              patchDraft({
                exchange_rate: rate,
                base_amount: base,
                vat_amount: draft.has_vat === "Y" ? signedWithRef(Math.round(Math.abs(base) * vRate) / 100, base) : 0,
              })
            }}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
          />
        </div>
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className={LBL}>มูลค่าฐานภาษี (สกุล)</label>
          <AS400AmountInput
            value={Number(draft.cur_amount || 0)}
            decimals={2}
            disabled={isReadOnly}
            onChange={(val) => {
              const cur = applyDocSign(val)
              const rate = Number(draft.exchange_rate || 1)
              const base = signedWithRef(Math.round(Math.abs(cur) * rate * 100) / 100, cur)
              const vRate = draft.has_vat === "Y" ? Number(draft.vat_rate || 7) : 0
              patchDraft({
                cur_amount: cur,
                base_amount: base,
                vat_amount: draft.has_vat === "Y" ? signedWithRef(Math.round(Math.abs(base) * vRate) / 100, base) : 0,
              })
            }}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
          />
        </div>
        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className={LBL}>มูลค่าฐานภาษี (บาท)</label>
          <AS400AmountInput
            value={Number(draft.base_amount || 0)}
            decimals={2}
            disabled={isReadOnly}
            onChange={(val) => {
              const base = applyDocSign(val)
              const vRate = draft.has_vat === "Y" ? Number(draft.vat_rate || 7) : 0
              patchDraft({
                base_amount: base,
                cur_amount: draft.currency_code === "BHT" ? base : draft.cur_amount,
                vat_amount: draft.has_vat === "Y" ? signedWithRef(Math.round(Math.abs(base) * vRate) / 100, base) : 0,
              })
            }}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
          />
        </div>

        {/* Row 8: ภาษีมูลค่าเพิ่ม + ชนิดเอกสารภาษี (ซื้อเท่านั้น) + อัตราภาษี % + ยอดภาษี */}
        <div
          className={cn(
            "flex items-center gap-2 min-w-0",
            isPurchase ? "md:col-span-3" : "md:col-span-4"
          )}
        >
          <label className={LBL}>ภาษีมูลค่าเพิ่ม</label>
          <select
            value={draft.has_vat}
            disabled={isReadOnly}
            onChange={(e) => {
              const hv = e.target.value as "Y" | "N"
              const defRate = meta?.default_vat_rate ?? 7
              if (hv === "N") {
                patchDraft({ has_vat: "N", vat_rate: 0, vat_amount: 0 })
              } else {
                const r = Number(draft.vat_rate || 0) > 0 ? Number(draft.vat_rate) : defRate
                patchDraft({
                  has_vat: "Y",
                  vat_rate: r,
                  vat_amount: signedWithRef(
                    Math.round(Math.abs(Number(draft.base_amount || 0)) * r) / 100,
                    Number(draft.base_amount || 0)
                  ),
                })
              }
            }}
            className={SEL}
          >
            <option value="Y">มีภาษี (Y)</option>
            <option value="N">ไม่มีภาษี (N)</option>
          </select>
        </div>
        {isPurchase && (
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className={LBL}>ชนิดเอกสารภาษี</label>
            <select
              value={draft.vat_doc_type}
              disabled={isReadOnly}
              onChange={(e) => patchDraft({ vat_doc_type: e.target.value as VatDocType })}
              className={SEL}
            >
              <option value="1">1 — ใบกำกับภาษี</option>
              <option value="2">2 — ใบส่งสินค้า</option>
            </select>
          </div>
        )}
        <div
          className={cn(
            "flex items-center gap-1.5 min-w-0",
            isPurchase ? "md:col-span-2" : "md:col-span-3"
          )}
        >
          <label className={LBL}>% ภาษี</label>
          <AS400AmountInput
            value={Number(draft.vat_rate ?? 7)}
            decimals={2}
            disabled={isReadOnly || draft.has_vat === "N"}
            onChange={(val) =>
              patchDraft({
                vat_rate: val,
                vat_amount:
                  draft.has_vat === "Y"
                    ? signedWithRef(
                        Math.round(Math.abs(Number(draft.base_amount || 0)) * val) / 100,
                        Number(draft.base_amount || 0)
                      )
                    : 0,
              })
            }
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right"
          />
        </div>
        <div
          className={cn(
            "flex items-center gap-2 min-w-0",
            isPurchase ? "md:col-span-4" : "md:col-span-5"
          )}
        >
          <label className={LBL}>ยอดภาษีมูลค่าเพิ่ม</label>
          <AS400AmountInput
            value={Number(draft.vat_amount || 0)}
            decimals={2}
            disabled={isReadOnly || draft.has_vat === "N"}
            onChange={(val) => {
              const svat = applyDocSign(val)
              const curBase = Number(draft.base_amount || 0)
              const vRate = Number(draft.vat_rate || 0)
              if (Math.abs(svat) > 0 && Math.abs(curBase) === 0 && draft.has_vat === "Y" && vRate > 0) {
                const base = signedWithRef(Math.round(((Math.abs(svat) * 100) / vRate) * 100) / 100, svat)
                const exRate = Number(draft.exchange_rate || 1) || 1
                const cur = signedWithRef(Math.round((Math.abs(base) / exRate) * 100) / 100, base)
                patchDraft({ vat_amount: svat, base_amount: base, cur_amount: cur })
                return
              }
              patchDraft({ vat_amount: svat })
            }}
            className="h-7 flex-1 min-w-0 text-xs font-mono text-right font-semibold"
          />
        </div>
        </div>
      </div>

      {/* Multi-invoice section for Document Type 1 */}
      {isTaxInvMulti && (
        <div className="space-y-2">
          {!isReadOnly && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                * ระบบจะบันทึกและเปิดใบกำกับภาษีย่อยถัดไปให้อัตโนมัติจนยอดภาษีรวมครบยอดบรรทัดบัญชี (หากมีใบเดียวเต็มยอด กด ตกลง ด้านล่างได้ทันที)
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
                    <X className="w-3.5 h-3.5" />
                    ยกเลิกแก้ไข
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddOrUpdateSubItem}
                  className="h-7 px-2.5 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-semibold gap-1"
                >
                  {editingIndex !== null ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      อัปเดตใบย่อย #{editingIndex + 1}
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มใบกำกับเข้าตารางย่อย
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {items.length > 0 && (
            <div className="border border-border rounded-lg overflow-hidden bg-card">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800">
                  <TableRow className="h-7 text-[11px]">
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead className="w-32 font-mono">เลขที่ใบกำกับ</TableHead>
                    <TableHead className="w-24 text-center">วันที่</TableHead>
                    <TableHead>{partnerLabel}</TableHead>
                    <TableHead className="w-28 text-right">มูลค่า (บาท)</TableHead>
                    <TableHead className="w-24 text-right">ยอดภาษี</TableHead>
                    <TableHead className="w-16 text-center">สถานะ</TableHead>
                    {!isReadOnly && <TableHead className="w-20 text-center">จัดการ</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((it, idx) => (
                    <TableRow
                      key={`${it.tax_invoice_no}-${idx}`}
                      className={cn(
                        "h-7 text-xs",
                        editingIndex === idx && "bg-amber-50 dark:bg-amber-950/30"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] py-1">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono font-semibold py-1">
                        {it.tax_invoice_no}
                      </TableCell>
                      <TableCell className="text-center font-mono py-1">
                        {it.tax_invoice_date}
                      </TableCell>
                      <TableCell className="py-1 truncate max-w-[200px]">
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">
                          {it.partner_code}
                        </span>
                        {it.partner_name}
                      </TableCell>
                      <TableCell className="text-right font-mono py-1">
                        {fmtAmt(it.base_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold py-1">
                        {it.has_vat === "Y" ? fmtAmt(it.vat_amount) : "0.00"}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <span
                          className={
                            it.status === "I"
                              ? "text-rose-600 font-semibold"
                              : "text-emerald-700 font-semibold"
                          }
                        >
                          {it.status === "I" ? "ยกเลิก" : "ปกติ"}
                        </span>
                      </TableCell>
                      {!isReadOnly && (
                        <TableCell className="text-center py-1">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeEditingIndex(idx)
                                onChangeDraft({ ...it })
                              }}
                              className="p-1 text-slate-500 hover:text-blue-600"
                              title="แก้ไขใบย่อยนี้"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = items
                                  .filter((_, i) => i !== idx)
                                  .map((row, i) => ({ ...row, sub_seq: i + 1 }))
                                onChangeItems(next)
                                if (editingIndex === idx) onChangeEditingIndex(null)
                              }}
                              className="p-1 text-slate-500 hover:text-rose-600"
                              title="ลบใบย่อยนี้"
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
      )}
    </div>
  )
}
