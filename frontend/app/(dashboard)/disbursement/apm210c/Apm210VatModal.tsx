"use client"

import React, { useState, useEffect } from "react"
import { Search, Check, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { Apm210Lookups, LookupOption, VatLinkData, formatMoney } from "./types"

interface VatModalProps {
  open: boolean
  linkFlag: string // "1" = ภาษีซื้อ (SCRN11), "2" = ภาษีขาย (SCRN19)
  initialDraft: VatLinkData | null
  lookups: Apm210Lookups
  onClose: () => void
  onSave: (data: VatLinkData) => void
  onRequestLookup: (
    title: string,
    items: LookupOption[],
    onPick: (item: LookupOption) => void,
    asyncSearchUrl?: string
  ) => void
}

const LOCKED_CLS =
  "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/80 font-bold opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Apm210VatModal({
  open,
  linkFlag,
  initialDraft,
  lookups,
  onClose,
  onSave,
  onRequestLookup,
}: VatModalProps) {
  const [draft, setDraft] = useState<VatLinkData | null>(initialDraft)
  const [err, setErr] = useState("")
  const [errField, setErrField] = useState("")

  useEffect(() => {
    setDraft(initialDraft)
    setErr("")
    setErrField("")
  }, [initialDraft, open])

  if (!open || !draft) return null

  const isSales = linkFlag === "2"
  const docTypeOptions = isSales
    ? [
        { code: "1", label: "1 — ใบกำกับภาษีขายเชื่อ (112)" },
        { code: "2", label: "2 — ใบเพิ่มหนี้ลูกหนี้ (131)" },
        { code: "3", label: "3 — ใบลดหนี้ลูกหนี้ (151)" },
        { code: "4", label: "4 — ขายสด / รายวันขาย (111)" },
      ]
    : [
        { code: "1", label: "1 — ใบกำกับภาษีซื้อเชื่อ (602)" },
        { code: "2", label: "2 — ใบเพิ่มหนี้เจ้าหนี้ (231)" },
        { code: "3", label: "3 — ใบลดหนี้เจ้าหนี้ (251)" },
        { code: "4", label: "4 — ซื้อสด / จ่ายตรง (601)" },
        { code: "5", label: "5 — อื่นๆ (601)" },
      ]

  const branchName = lookups.branches.find((b) => b.code === draft.branch_code)?.name || ""
  const deptName = lookups.departments.find((d) => d.code === draft.department)?.name || ""
  const vendorName = lookups.vendors.find((v) => v.code === draft.vendor_code)?.name || ""
  const accountName = lookups.accounts.find((a) => a.code === draft.account_code)?.name || ""
  const selectedVat = lookups.vat_types.find((v) => v.code === draft.vat_type)

  const patchDraft = (patch: Partial<VatLinkData>) => {
    setDraft((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      if ("vat_flag" in patch && next.vat_flag === "N") {
        next.vat_type = ""
        next.vat_percent = 0
        next.vat_amount = 0
      } else if ("vat_type" in patch || "vat_flag" in patch) {
        if (next.vat_flag === "Y") {
          const vt = lookups.vat_types.find((x) => x.code === (next.vat_type || "1"))
          const pct = vt?.rate ?? (next.vat_type === "1" || next.vat_type === "7" ? 7 : 0)
          next.vat_percent = pct
          next.vat_amount = Math.round(Number(next.amount_bht || 0) * (pct / 100) * 100) / 100
        }
      }
      if ("currency_code" in patch) {
        const cur = lookups.currencies.find((c) => c.code === next.currency_code)
        const rate = cur?.rate || 1
        next.currency_rate = rate
        next.amount_bht = Math.round(Number(next.currency_amount || 0) * rate * 100) / 100
        if (next.vat_flag === "Y") {
          next.vat_amount = Math.round(next.amount_bht * (Number(next.vat_percent || 0) / 100) * 100) / 100
        }
      }
      if ("currency_amount" in patch || "currency_rate" in patch) {
        const bht = Math.round(Number(next.currency_amount || 0) * Number(next.currency_rate || 1) * 100) / 100
        next.amount_bht = bht
        if (next.vat_flag === "Y") {
          next.vat_amount = Math.round(bht * (Number(next.vat_percent || 0) / 100) * 100) / 100
        }
      }
      if ("amount_bht" in patch && !("currency_amount" in patch) && !("currency_rate" in patch)) {
        if (next.vat_flag === "Y") {
          next.vat_amount = Math.round(Number(next.amount_bht || 0) * (Number(next.vat_percent || 0) / 100) * 100) / 100
        }
      }
      return next
    })
  }

  const handleConfirm = () => {
    if (!draft.tax_invoice_no.trim()) {
      setErr("กรุณาระบุเลขที่ใบกำกับภาษี")
      setErrField("tax_invoice_no")
      return
    }
    if (!draft.tax_invoice_date.trim()) {
      setErr("กรุณาระบุวันที่ใบกำกับภาษี")
      setErrField("tax_invoice_date")
      return
    }
    if (!draft.vendor_code.trim()) {
      setErr("กรุณาระบุรหัสผู้จำหน่าย / ลูกค้า")
      setErrField("vendor_code")
      return
    }
    onSave(draft)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {isSales
              ? "บันทึกข้อมูลเชื่อมโยงภาษีขาย (ลูกหนี้)"
              : "บันทึกข้อมูลเชื่อมโยงภาษีซื้อ (เจ้าหนี้)"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            ระบุรายละเอียดใบกำกับภาษีสำหรับบันทึกลงทะเบียนภาษีซื้อ / ภาษีขาย
          </DialogDescription>
        </DialogHeader>

        <div className="p-4 space-y-2.5 text-xs max-h-[75vh] overflow-y-auto">
          {/* แถว 1: การทำงาน, ประเภทเอกสาร, สาขา, แผนก */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                การทำงาน
              </label>
              <select
                value={draft.action_type}
                onChange={(e) => patchDraft({ action_type: e.target.value })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2"
              >
                <option value="A">A — เพิ่ม / ใช้งาน</option>
                <option value="I">I — ยกเลิก</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                ประเภทเอกสารภาษี
              </label>
              <select
                value={draft.record_type}
                onChange={(e) => patchDraft({ record_type: e.target.value })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2"
              >
                {docTypeOptions.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                สาขาอ้างอิง
              </label>
              <div className="flex gap-1">
                <Input
                  value={draft.branch_code}
                  maxLength={2}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => patchDraft({ branch_code: e.target.value })}
                  className="h-7 w-14 text-xs font-mono text-center"
                />
                <Input value={branchName} disabled className={cn("h-7 flex-1 text-xs", LOCKED_CLS)} />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                แผนกอ้างอิง
              </label>
              <div className="flex gap-1">
                <Input
                  value={draft.department}
                  maxLength={2}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => patchDraft({ department: e.target.value })}
                  className="h-7 w-14 text-xs font-mono text-center"
                />
                <Input value={deptName} disabled className={cn("h-7 flex-1 text-xs", LOCKED_CLS)} />
              </div>
            </div>
          </div>

          {/* แถว 2: เลขที่ใบกำกับ, วันที่, รหัสเจ้าหนี้/ลูกค้า */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-4">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                เลขที่ใบกำกับภาษี *
              </label>
              <Input
                value={draft.tax_invoice_no}
                maxLength={15}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  setErr("")
                  setErrField("")
                  patchDraft({ tax_invoice_no: e.target.value })
                }}
                className={cn("h-7 text-xs font-mono font-bold", errField === "tax_invoice_no" && ERR_CLS)}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                วันที่ใบกำกับภาษี *
              </label>
              <AS400DatePicker
                value={draft.tax_invoice_date}
                onChange={(v) => {
                  setErr("")
                  setErrField("")
                  patchDraft({ tax_invoice_date: v })
                }}
                className={errField === "tax_invoice_date" ? ERR_CLS : ""}
              />
            </div>
            <div className="sm:col-span-5">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                {isSales ? "รหัสลูกค้า / คู่ค้า *" : "รหัสผู้จำหน่าย / เจ้าหนี้ *"}
              </label>
              <div className="flex gap-1">
                <Input
                  value={draft.vendor_code}
                  maxLength={5}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    setErr("")
                    setErrField("")
                    patchDraft({ vendor_code: e.target.value.toUpperCase() })
                  }}
                  className={cn("h-7 w-20 text-xs font-mono font-bold", errField === "vendor_code" && ERR_CLS)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onRequestLookup("ค้นหาผู้จำหน่าย / คู่ค้า", lookups.vendors, (item) =>
                      patchDraft({ vendor_code: item.code })
                    )
                  }
                  className="h-7 px-2 text-blue-600 border-blue-200 shrink-0"
                >
                  <Search className="w-3 h-3" />
                </Button>
                <Input value={vendorName} disabled className={cn("h-7 flex-1 text-xs", LOCKED_CLS)} />
              </div>
            </div>
          </div>

          {/* แถว 3: เลขตัวถัง (กรณีภาษีขาย) + ผังบัญชี */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            {isSales && (
              <div className="sm:col-span-5">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                  หมายเลขตัวถัง / หมายเลขเครื่อง
                </label>
                <div className="flex gap-1">
                  <Input
                    value={draft.serial_no}
                    maxLength={20}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => patchDraft({ serial_no: e.target.value.toUpperCase() })}
                    className="h-7 flex-1 text-xs font-mono"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onRequestLookup(
                        "ค้นหาหมายเลขตัวถัง / รถยนต์",
                        [],
                        (item) => patchDraft({ serial_no: item.code }),
                        "/api/v1/disbursement/apm210c/serials"
                      )
                    }
                    className="h-7 px-2 text-blue-600 border-blue-200 shrink-0"
                  >
                    <Search className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            )}
            <div className={isSales ? "sm:col-span-7" : "sm:col-span-12"}>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                รหัสผังบัญชีเชื่อมโยง
              </label>
              <div className="flex gap-1">
                <Input
                  value={draft.account_code}
                  maxLength={12}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => patchDraft({ account_code: e.target.value })}
                  className="h-7 w-32 text-xs font-mono font-bold"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onRequestLookup("ค้นหารหัสผังบัญชี", lookups.accounts, (item) =>
                      patchDraft({ account_code: item.code })
                    )
                  }
                  className="h-7 px-2 text-blue-600 border-blue-200 shrink-0"
                >
                  <Search className="w-3 h-3" />
                </Button>
                <Input value={accountName} disabled className={cn("h-7 flex-1 text-xs", LOCKED_CLS)} />
              </div>
            </div>
          </div>

          {/* แถว 4: สกุลเงิน, อัตราแลกเปลี่ยน, เงินต่างประเทศ, เงินบาท */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                สกุลเงิน
              </label>
              <select
                value={draft.currency_code}
                onChange={(e) => patchDraft({ currency_code: e.target.value })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-mono"
              >
                {lookups.currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                อัตราแลกเปลี่ยน
              </label>
              <Input
                type="number"
                step="0.0001"
                value={draft.currency_rate}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => patchDraft({ currency_rate: parseFloat(e.target.value) || 0 })}
                className="h-7 text-xs text-right font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                จำนวนเงินต่างประเทศ
              </label>
              <Input
                type="number"
                step="0.01"
                value={draft.currency_amount}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => patchDraft({ currency_amount: parseFloat(e.target.value) || 0 })}
                className="h-7 text-xs text-right font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                มูลค่าฐานภาษี (บาท)
              </label>
              <Input
                type="number"
                step="0.01"
                value={draft.amount_bht}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => patchDraft({ amount_bht: parseFloat(e.target.value) || 0 })}
                className="h-7 text-xs text-right font-mono font-bold text-blue-700"
              />
            </div>
          </div>

          {/* แถว 5: คิดภาษี, ประเภทภาษี, อัตรา, จำนวนภาษี */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-3">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                คิดภาษีมูลค่าเพิ่ม
              </label>
              <select
                value={draft.vat_flag}
                onChange={(e) => patchDraft({ vat_flag: e.target.value })}
                className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2"
              >
                <option value="Y">Y — คิดภาษีมูลค่าเพิ่ม</option>
                <option value="N">N — ไม่คิดภาษี / ยกเว้น</option>
              </select>
            </div>
            <div className="sm:col-span-5">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                ประเภทภาษีมูลค่าเพิ่ม
              </label>
              <select
                value={draft.vat_type}
                disabled={draft.vat_flag !== "Y"}
                onChange={(e) => patchDraft({ vat_type: e.target.value })}
                className={cn(
                  "h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md px-2",
                  draft.vat_flag !== "Y" ? LOCKED_CLS : "bg-white dark:bg-slate-900"
                )}
              >
                {lookups.vat_types.map((v) => (
                  <option key={v.code} value={v.code}>
                    {v.code} — {v.name}
                  </option>
                ))}
              </select>
              {selectedVat && (
                <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                  อัตราภาษี: {draft.vat_percent}%
                </div>
              )}
            </div>
            <div className="sm:col-span-4">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-0.5 block">
                จำนวนเงินภาษีมูลค่าเพิ่ม (บาท)
              </label>
              <Input
                type="number"
                step="0.01"
                disabled={draft.vat_flag !== "Y"}
                value={draft.vat_amount}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => patchDraft({ vat_amount: parseFloat(e.target.value) || 0 })}
                className={cn(
                  "h-7 text-xs text-right font-mono font-bold",
                  draft.vat_flag !== "Y" ? LOCKED_CLS : "text-emerald-700"
                )}
              />
            </div>
          </div>

          <div className="rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-3 py-1.5 flex justify-between items-center font-mono text-xs">
            <span className="font-sans text-slate-600">ยอดรวมทั้งสิ้น (ฐานภาษี + ภาษีมูลค่าเพิ่ม)</span>
            <strong className="text-blue-700 dark:text-blue-400">
              {formatMoney(Number(draft.amount_bht || 0) + Number(draft.vat_amount || 0))} บาท
            </strong>
          </div>

          {err && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{err}</span>
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            ยกเลิก
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1"
          >
            <Check className="w-3.5 h-3.5" /> ยืนยันข้อมูลภาษี
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
