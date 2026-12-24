"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Plus,
  Save,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { fmtThaiMoney, parseMoneyInput, RED_API_BASE } from "../_shared/redUtils"
import { GlAccountLookupItem, GlAccountLookupModal } from "../_shared/RedPlateLookupModals"
import { HeaderDraftState, ReceiptGlLine, ReceiptPlateLine, TaxLinkDraft } from "./types"

interface OrgPrefixLookupItem {
  prefix: string
  cmp_code: string
  div_code: string
  dep_code: string
  sec_code: string
  thai_name: string
  eng_name: string
}

interface Props {
  isEdit: boolean
  editYar?: number
  header: HeaderDraftState
  plates: ReceiptPlateLine[]
  glLines: ReceiptGlLine[]
  initialTaxLink?: TaxLinkDraft | null
  onChangeGl: (lines: ReceiptGlLine[]) => void
  onBack: () => void
  onSaved: (saved: {
    yar: number
    company_code: string
    branch_code: string
    doc_no: number
    message: string
  }) => void
}

export function Rpm210GlStep({
  isEdit,
  editYar,
  header,
  plates,
  glLines,
  initialTaxLink,
  onChangeGl,
  onBack,
  onSaved,
}: Props) {
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidRowIdx, setInvalidRowIdx] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [lookupRowIdx, setLookupRowIdx] = useState<number | null>(null)

  const [taxDraft, setTaxDraft] = useState<TaxLinkDraft>(() => {
    if (initialTaxLink) {
      return {
        ...initialTaxLink,
        link_type: initialTaxLink.link_type === "1" ? "1" : "2",
        vat_flag: initialTaxLink.vat_flag === "N" ? "N" : "Y",
      }
    }
    const total = parseMoneyInput(header.amount_str)
    const baseAmt = Math.round((total / 1.07) * 100) / 100
    const vatAmt = Math.round((total - baseAmt) * 100) / 100
    return {
      enabled: false,
      link_type: "2",
      record_code: "4",
      tax_inv_no: header.doc_no_fmt || "",
      tax_inv_date: header.receipt_date || "",
      vendor_or_cust: header.customer_code || "",
      division: header.branch_code || "00",
      department: plates[0]?.department || "01",
      acct_code: "542000",
      acct_name: "ภาษีมูลค่าเพิ่ม - ภาษีขาย",
      currency_code: "BHT",
      currency_rate: 1,
      amount: baseAmt,
      vat_flag: "Y",
      vat_type: "1",
      vat_amount: vatAmt,
      description: header.remark || "",
      chassis_no: header.chassis_no || "",
    }
  })

  const fetchOrgPrefixOptions = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<OrgPrefixLookupItem>[]> => {
      const qs = new URLSearchParams({ cmp_code: header.company_code, limit: "50" })
      if (q) qs.set("search", q)
      const res = await fetch(`${RED_API_BASE}/lookup/org-prefixes?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return ((data.items || []) as OrgPrefixLookupItem[]).map((item, idx) => ({
        key: `${item.prefix}-${idx}`,
        code: item.prefix,
        label: item.thai_name || item.eng_name || "",
        raw: item,
      }))
    },
    [header.company_code]
  )

  const hasTaxLinkedRow = useMemo(
    () => glLines.some((l) => l.status !== "I" && (l.tax_link === "1" || l.tax_link === "2")),
    [glLines]
  )

  const fetchGlLiveOptions = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<GlAccountLookupItem>[]> => {
      const qs = new URLSearchParams({ company_code: header.company_code, limit: "30", search: q })
      const res = await fetch(`${RED_API_BASE}/lookup/gl-accounts?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return ((data.items || []) as GlAccountLookupItem[]).map((item, idx) => ({
        key: `${item.acct_code}-${idx}`,
        code: item.acct_code,
        label: item.thai_name || item.eng_name || "",
        sublabel: item.acct_type || "",
        raw: item,
      }))
    },
    [header.company_code]
  )

  const totals = useMemo(() => {
    let dr = 0
    let cr = 0
    glLines.forEach((l) => {
      if (l.status === "I") return
      dr += Number(l.debit_amount || 0)
      cr += Number(l.credit_amount || 0)
    })
    dr = Math.round(dr * 100) / 100
    cr = Math.round(cr * 100) / 100
    const diff = Math.round((dr - cr) * 100) / 100
    return { dr, cr, diff, isBalanced: dr > 0 && Math.abs(diff) <= 0.005 }
  }, [glLines])

  const updateLine = (idx: number, patch: Partial<ReceiptGlLine>) => {
    setFormError(null)
    setInvalidRowIdx(null)
    onChangeGl(
      glLines.map((line, i) => {
        if (i !== idx) return line
        const next = { ...line, ...patch }
        next.dcr = Number(next.debit_amount || 0) > 0 ? "D" : "C"
        return next
      })
    )
  }

  const handleAddLine = () => {
    setFormError(null)
    const defaultNar = glLines[0]?.narration || header.remark || "รับเงินมัดจำป้ายแดง"
    onChangeGl([
      ...glLines,
      {
        seq: glLines.length + 1,
        prefix: `${header.branch_code}00`,
        acct_code: "",
        acct_name: "",
        cheque_no: header.cheque_no || "",
        dcr: "D",
        debit_amount: 0,
        credit_amount: 0,
        narration: defaultNar.slice(0, 60),
        status: "A",
        tax_link: "N",
      },
    ])
  }

  const handleSubmit = async () => {
    setFormError(null)
    setInvalidRowIdx(null)
    const activeLines = glLines.filter((l) => l.status !== "I")
    if (activeLines.length === 0) {
      return setFormError("ต้องมีรายการลงบัญชีที่ใช้งานอย่างน้อย 1 บรรทัด")
    }
    for (let idx = 0; idx < glLines.length; idx += 1) {
      const l = glLines[idx]
      if (l.status === "I") continue
      if (!l.acct_code.trim()) {
        setInvalidRowIdx(idx)
        return setFormError(`บรรทัดที่ ${idx + 1}: กรุณาระบุรหัสบัญชีแยกประเภท`)
      }
      const dr = Number(l.debit_amount || 0)
      const cr = Number(l.credit_amount || 0)
      if (dr <= 0 && cr <= 0) {
        setInvalidRowIdx(idx)
        return setFormError(`บรรทัดที่ ${idx + 1}: กรุณาระบุยอดเดบิตหรือเครดิตมากกว่า 0`)
      }
      if (dr > 0 && cr > 0) {
        setInvalidRowIdx(idx)
        return setFormError(`บรรทัดที่ ${idx + 1}: ห้ามกรอกยอดเดบิตและเครดิตพร้อมกัน`)
      }
    }
    if (!totals.isBalanced) {
      return setFormError(
        `ยอดรวมเดบิต (${fmtThaiMoney(totals.dr)}) และเครดิต (${fmtThaiMoney(totals.cr)}) ไม่สมดุลกัน (ผลต่าง ${fmtThaiMoney(totals.diff)})`
      )
    }

    setSaving(true)
    try {
      const payload = {
        company_code: header.company_code,
        branch_code: header.branch_code,
        period_mm: parseInt(header.period_mm, 10),
        period_yy: parseInt(header.period_yy, 10),
        receipt_date: header.receipt_date,
        order_year: parseInt(header.order_year, 10),
        order_no: parseInt(header.order_no, 10),
        customer_code: header.customer_code,
        payment_method: header.payment_method,
        bank_code: header.bank_code.trim().toUpperCase(),
        pay_in_type:
          header.payment_method === "2" || header.payment_method === "3"
            ? header.pay_in_type
            : "",
        cheque_no:
          header.payment_method === "2" || header.payment_method === "3"
            ? header.cheque_no.trim()
            : "",
        cheque_date:
          header.payment_method === "2" || header.payment_method === "3"
            ? header.cheque_date.trim()
            : "",
        amount: parseMoneyInput(header.amount_str),
        remark: header.remark.trim(),
        plates: plates.map((p) => ({
          department: p.department,
          province_code: p.province_code,
          plate_prefix: p.plate_prefix,
          plate_no: Number(p.plate_no),
          amount: Number(p.amount),
        })),
        gl_lines: glLines.map((l, idx) => ({
          seq: idx + 1,
          prefix: l.prefix.trim() || `${header.branch_code}00`,
          acct_code: l.acct_code.trim(),
          acct_name: l.acct_name,
          cheque_no: l.cheque_no.trim(),
          dcr: Number(l.debit_amount || 0) > 0 ? "D" : "C",
          debit_amount: Number(l.debit_amount || 0),
          credit_amount: Number(l.credit_amount || 0),
          narration: l.narration.trim(),
          status: l.status || "A",
          tax_link: l.tax_link || "N",
        })),
        tax_link_item: hasTaxLinkedRow
          ? {
              link_type: taxDraft.link_type || "2",
              tax_type: taxDraft.link_type || "2",
              record_code: taxDraft.record_code || "4",
              tax_inv_no: taxDraft.tax_inv_no.trim() || header.doc_no_fmt,
              tax_inv_date: taxDraft.tax_inv_date.trim() || header.receipt_date,
              vendor_or_cust: taxDraft.vendor_or_cust.trim() || header.customer_code,
              division: taxDraft.division.trim() || header.branch_code,
              department: taxDraft.department.trim() || "01",
              acct_code: taxDraft.acct_code.trim(),
              acct_name: taxDraft.acct_name.trim(),
              currency_code: (taxDraft.currency_code.trim() || "BHT").toUpperCase(),
              currency_rate: Number(taxDraft.currency_rate || 1),
              amount: Number(taxDraft.amount || 0),
              vat_flag: taxDraft.vat_flag || "Y",
              vat_type: taxDraft.vat_type || "1",
              vat_amount: Number(taxDraft.vat_amount || 0),
              description: taxDraft.description.trim(),
              chassis_no: taxDraft.chassis_no.trim(),
            }
          : null,
      }
      const url =
        isEdit && editYar && header.doc_no
          ? `${RED_API_BASE}/rpm210c/receipts/${editYar}/${header.company_code}/${header.branch_code}/${header.doc_no}`
          : `${RED_API_BASE}/rpm210c/receipts`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกใบรับเงินมัดจำป้ายแดงได้")
        return
      }
      onSaved({
        yar: Number(data.yar || editYar || header.period_yy),
        company_code: data.company_code || header.company_code,
        branch_code: data.branch_code || header.branch_code,
        doc_no: Number(data.doc_no || header.doc_no),
        message:
          data.message ||
          (isEdit ? "แก้ไขใบรับเงินมัดจำป้ายแดงเรียบร้อยแล้ว" : "บันทึกใบรับเงินมัดจำป้ายแดงเรียบร้อยแล้ว"),
      })
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ขณะบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (lookupRowIdx !== null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2" && glLines.length > 0) {
        e.preventDefault()
        setLookupRowIdx(0)
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onBack()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [lookupRowIdx, glLines.length, onBack])

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="shrink-0 px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-rose-600" />
            <h2 className="text-xs font-bold text-slate-900">ขั้นตอนที่ 3: ตรวจสอบและแก้ไขรายการลงบัญชีแยกประเภท</h2>
          </div>
          <span className="text-xs text-slate-600 font-mono">
            เลขที่ใบรับเงิน: <strong className="text-rose-700">{header.doc_no_fmt}</strong> · ลูกค้า {header.customer_code}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <div>
              <span className="text-[11px] text-slate-500 block">ป้ายแดงที่จัดสรร</span>
              <span className="font-mono font-bold text-rose-700">
                {plates.map((p) => p.full_plate).join(", ")}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">รวมเดบิต</span>
              <span className="font-mono font-bold text-sm text-slate-900">{fmtThaiMoney(totals.dr)}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">รวมเครดิต</span>
              <span className="font-mono font-bold text-sm text-slate-900">{fmtThaiMoney(totals.cr)}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">ผลต่าง (เดบิต - เครดิต)</span>
              {totals.isBalanced ? (
                <span className="inline-flex items-center gap-1 font-mono font-bold text-sm text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  0.00 (สมดุล)
                </span>
              ) : (
                <span className="font-mono font-bold text-sm text-rose-700">
                  {fmtThaiMoney(totals.diff)} (ไม่สมดุล)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800">
              รายการบัญชีอัตโนมัติ (เดบิตธนาคาร / เครดิตเงินมัดจำป้ายแดง / เครดิตภาษีขาย 7%)
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddLine}
              className="h-7 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              เพิ่มบรรทัดบัญชี
            </Button>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <Table className="border-collapse">
              <TableHeader className="bg-slate-100">
                <TableRow className="h-7 divide-x divide-slate-200 border-b border-slate-200">
                  <TableHead className="w-8 px-1 text-center text-[11px]">#</TableHead>
                  <TableHead className="w-20 px-1 text-center text-[11px]">หน่วยงาน</TableHead>
                  <TableHead className="w-32 px-1 text-[11px]">รหัสบัญชี</TableHead>
                  <TableHead className="min-w-[140px] px-2 text-[11px]">ชื่อบัญชี</TableHead>
                  <TableHead className="w-24 px-1 text-[11px]">เลขที่เช็ค</TableHead>
                  <TableHead className="w-28 px-1 text-right text-[11px]">เดบิต</TableHead>
                  <TableHead className="w-28 px-1 text-right text-[11px]">เครดิต</TableHead>
                  <TableHead className="min-w-[150px] px-1 text-[11px]">คำอธิบาย</TableHead>
                  <TableHead className="w-24 px-1 text-center text-[11px]">เชื่อมภาษี</TableHead>
                  <TableHead className="w-20 px-1 text-center text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-10 px-1 text-center text-[11px]">ลบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {glLines.map((line, idx) => {
                  const isRowErr = invalidRowIdx === idx
                  return (
                    <TableRow
                      key={idx}
                      className={cn(
                        "text-xs divide-x divide-slate-200 border-b border-slate-200",
                        line.status === "I" && "bg-slate-50 opacity-60"
                      )}
                    >
                      <TableCell className="p-0.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                      <TableCell className="p-0.5">
                        <AS400LiveSearchInput<OrgPrefixLookupItem>
                          value={line.prefix}
                          onChange={(val) => updateLine(idx, { prefix: val.replace(/-/g, "") })}
                          onSelect={(opt) => updateLine(idx, { prefix: opt.code })}
                          fetchOptions={fetchOrgPrefixOptions}
                          maxLength={6}
                          minChars={0}
                          placeholder="หน่วยงาน"
                          buttonStyle="none"
                          minDropdownWidth={240}
                          inputClassName="h-7 text-xs font-mono text-center border-slate-300 dark:border-slate-700"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <AS400LiveSearchInput<GlAccountLookupItem>
                          value={line.acct_code}
                          onChange={(val) => updateLine(idx, { acct_code: val })}
                          onSelect={(opt) =>
                            updateLine(idx, {
                              acct_code: opt.raw.acct_code,
                              acct_name: opt.raw.thai_name || opt.raw.eng_name || "",
                            })
                          }
                          fetchOptions={fetchGlLiveOptions}
                          onOpenLookup={() => setLookupRowIdx(idx)}
                          maxLength={7}
                          placeholder="รหัสบัญชี"
                          buttonStyle="inline-icon"
                          buttonTitle="ค้นหารหัสบัญชี (F4)"
                          inputClassName={cn(
                            "h-7 text-xs font-mono font-bold",
                            isRowErr ? "border-rose-400 bg-rose-50" : "border-slate-300"
                          )}
                        />
                      </TableCell>
                      <TableCell className="px-2 py-0.5 text-slate-700 truncate max-w-[180px]" title={line.acct_name}>
                        {line.acct_name || "-"}
                      </TableCell>
                      <TableCell className="p-0.5">
                        <Input
                          maxLength={12}
                          value={line.cheque_no}
                          onChange={(e) => updateLine(idx, { cheque_no: e.target.value })}
                          className="h-7 text-xs font-mono border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <AS400AmountInput
                          value={Number(line.debit_amount || 0)}
                          onChange={(v) =>
                            updateLine(idx, {
                              debit_amount: v,
                              credit_amount: v > 0 ? 0 : line.credit_amount,
                            })
                          }
                          className="h-7 text-xs border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <AS400AmountInput
                          value={Number(line.credit_amount || 0)}
                          onChange={(v) =>
                            updateLine(idx, {
                              credit_amount: v,
                              debit_amount: v > 0 ? 0 : line.debit_amount,
                            })
                          }
                          className="h-7 text-xs border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <Input
                          maxLength={60}
                          value={line.narration}
                          onChange={(e) => updateLine(idx, { narration: e.target.value })}
                          className="h-7 text-xs border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <select
                          value={line.tax_link || "N"}
                          onChange={(e) => {
                            const tl = e.target.value
                            updateLine(idx, { tax_link: tl })
                            if (tl === "1" || tl === "2") {
                              setTaxDraft((prev) => ({
                                ...prev,
                                enabled: true,
                                link_type: tl,
                                acct_code: line.acct_code || prev.acct_code,
                                acct_name: line.acct_name || prev.acct_name,
                              }))
                            }
                          }}
                          className="h-7 w-full px-1 rounded border border-slate-300 bg-white text-xs"
                        >
                          <option value="N">ไม่เชื่อม</option>
                          <option value="1">ภาษีซื้อ</option>
                          <option value="2">ภาษีขาย</option>
                        </select>
                      </TableCell>
                      <TableCell className="p-0.5">
                        <select
                          value={line.status}
                          onChange={(e) => updateLine(idx, { status: e.target.value })}
                          className="h-7 w-full px-1 rounded border border-slate-300 bg-white text-xs"
                        >
                          <option value="A">ปกติ</option>
                          <option value="I">ยกเลิก</option>
                        </select>
                      </TableCell>
                      <TableCell className="p-0.5 text-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={glLines.length <= 1}
                          onClick={() => onChangeGl(glLines.filter((_, i) => i !== idx))}
                          className="h-7 w-7 p-0 text-rose-700 border-rose-200 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {hasTaxLinkedRow && (
            <div className="border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 rounded-lg p-3 space-y-2">
              <div className="font-bold text-amber-900 dark:text-amber-200 text-xs">
                ข้อมูลเชื่อมโยงรายการภาษีเพิ่มเติม ({taxDraft.link_type === "1" ? "ภาษีซื้อ" : "ภาษีขาย"})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทรายการ</label>
                  <select
                    value={taxDraft.record_code}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, record_code: e.target.value }))}
                    className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="1">{taxDraft.link_type === "1" ? "1 — ใบกำกับซื้อ" : "1 — ใบกำกับขาย"}</option>
                    <option value="2">2 — ใบเพิ่มหนี้</option>
                    <option value="3">3 — ใบลดหนี้</option>
                    <option value="4">{taxDraft.link_type === "1" ? "4 — เชื่อมเจ้าหนี้" : "4 — เชื่อมลูกหนี้"}</option>
                    {taxDraft.link_type === "1" && <option value="5">5 — เชื่อมสินทรัพย์</option>}
                  </select>
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่ใบกำกับ</label>
                  <Input
                    maxLength={15}
                    value={taxDraft.tax_inv_no}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, tax_inv_no: e.target.value }))}
                    className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่ใบกำกับ</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={taxDraft.tax_inv_date}
                      onChange={(v) => setTaxDraft((p) => ({ ...p, tax_inv_date: v }))}
                      inputClassName="h-7 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">{taxDraft.link_type === "1" ? "รหัสผู้ขาย" : "รหัสลูกค้า"}</label>
                  <Input
                    maxLength={7}
                    value={taxDraft.vendor_or_cust}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, vendor_or_cust: e.target.value }))}
                    className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</label>
                  <Input
                    maxLength={2}
                    value={taxDraft.division}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, division: e.target.value }))}
                    className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก</label>
                  <Input
                    maxLength={2}
                    value={taxDraft.department}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, department: e.target.value }))}
                    className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สกุลเงิน</label>
                  <Input
                    maxLength={3}
                    value={taxDraft.currency_code}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, currency_code: e.target.value.toUpperCase() }))}
                    className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">อัตรา</label>
                  <AS400AmountInput
                    value={taxDraft.currency_rate}
                    onChange={(v) => setTaxDraft((p) => ({ ...p, currency_rate: v }))}
                    className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คิดภาษี</label>
                  <select
                    value={taxDraft.vat_flag}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, vat_flag: e.target.value === "N" ? "N" : "Y" }))}
                    className="h-7 flex-1 min-w-0 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="Y">มีภาษี</option>
                    <option value="N">ไม่มีภาษี</option>
                  </select>
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แบบภาษี</label>
                  <select
                    value={taxDraft.vat_type}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, vat_type: e.target.value }))}
                    className="h-7 flex-1 min-w-0 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="1">7% ปกติ</option>
                    <option value="0">0%</option>
                    <option value="5">7% แยกใน</option>
                  </select>
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ยอดก่อนภาษี</label>
                  <AS400AmountInput
                    value={taxDraft.amount}
                    onChange={(v) => setTaxDraft((p) => ({ ...p, amount: v }))}
                    className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ภาษีมูลค่าเพิ่ม</label>
                  <AS400AmountInput
                    value={taxDraft.vat_amount}
                    onChange={(v) => setTaxDraft((p) => ({ ...p, vat_amount: v }))}
                    className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
                {taxDraft.link_type === "2" && (
                  <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขตัวถัง</label>
                    <Input
                      maxLength={20}
                      value={taxDraft.chassis_no}
                      onChange={(e) => setTaxDraft((p) => ({ ...p, chassis_no: e.target.value }))}
                      className="h-7 flex-1 min-w-0 text-xs font-mono bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                    />
                  </div>
                )}
                <div className={cn("flex items-center gap-1.5 min-w-0", taxDraft.link_type === "2" ? "md:col-span-3" : "md:col-span-6")}>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">รายละเอียด</label>
                  <Input
                    maxLength={40}
                    value={taxDraft.description}
                    onChange={(e) => setTaxDraft((p) => ({ ...p, description: e.target.value }))}
                    className="h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>
          )}

          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" size="sm" variant="outline" onClick={onBack} className="h-7 text-xs">
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            ย้อนกลับขั้นตอนที่ 2 (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving || !totals.isBalanced}
            onClick={handleSubmit}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกใบรับเงินมัดจำ"}
          </Button>
        </div>
      </div>

      <GlAccountLookupModal
        open={lookupRowIdx !== null}
        onOpenChange={(open) => {
          if (!open) setLookupRowIdx(null)
        }}
        companyCode={header.company_code}
        onSelect={(item) => {
          if (lookupRowIdx !== null) {
            updateLine(lookupRowIdx, {
              acct_code: item.acct_code,
              acct_name: item.thai_name || item.eng_name || "",
            })
          }
        }}
      />
    </div>
  )
}
