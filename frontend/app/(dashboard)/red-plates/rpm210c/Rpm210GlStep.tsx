"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react"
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
import { cn } from "@/lib/utils"
import { fmtThaiMoney, parseMoneyInput, RED_API_BASE } from "../_shared/redUtils"
import { GlAccountLookupModal } from "../_shared/RedPlateLookupModals"
import { HeaderDraftState, ReceiptGlLine, ReceiptPlateLine } from "./types"

interface Props {
  isEdit: boolean
  editYar?: number
  header: HeaderDraftState
  plates: ReceiptPlateLine[]
  glLines: ReceiptGlLine[]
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
  onChangeGl,
  onBack,
  onSaved,
}: Props) {
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidRowIdx, setInvalidRowIdx] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [lookupRowIdx, setLookupRowIdx] = useState<number | null>(null)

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
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-rose-400" />
            <h2 className="text-sm font-bold">ขั้นตอนที่ 3: ตรวจสอบและแก้ไขรายการลงบัญชีแยกประเภท</h2>
          </div>
          <span className="text-xs text-slate-300 font-mono">
            เลขที่ใบรับเงิน: {header.doc_no_fmt} · ลูกค้า {header.customer_code}
          </span>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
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
            <Table>
              <TableHeader className="bg-slate-100">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center text-xs">#</TableHead>
                  <TableHead className="w-20 text-center text-xs">หน่วยงาน</TableHead>
                  <TableHead className="w-36 text-xs">รหัสบัญชี</TableHead>
                  <TableHead className="min-w-[160px] text-xs">ชื่อบัญชี</TableHead>
                  <TableHead className="w-28 text-xs">เลขที่เช็ค</TableHead>
                  <TableHead className="w-28 text-right text-xs">เดบิต</TableHead>
                  <TableHead className="w-28 text-right text-xs">เครดิต</TableHead>
                  <TableHead className="min-w-[180px] text-xs">คำอธิบาย</TableHead>
                  <TableHead className="w-20 text-center text-xs">สถานะ</TableHead>
                  <TableHead className="w-14 text-center text-xs">ลบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {glLines.map((line, idx) => {
                  const isRowErr = invalidRowIdx === idx
                  return (
                    <TableRow
                      key={idx}
                      className={cn("text-xs", line.status === "I" && "bg-slate-50 opacity-60")}
                    >
                      <TableCell className="py-1.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          maxLength={6}
                          value={line.prefix}
                          onChange={(e) => updateLine(idx, { prefix: e.target.value })}
                          className="h-7 text-xs font-mono text-center border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <div className="flex items-center gap-1">
                          <Input
                            maxLength={7}
                            value={line.acct_code}
                            onChange={(e) => updateLine(idx, { acct_code: e.target.value })}
                            className={cn(
                              "h-7 text-xs font-mono font-bold",
                              isRowErr ? "border-rose-400 bg-rose-50" : "border-slate-300"
                            )}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="ค้นหารหัสบัญชี (F2)"
                            className="h-7 w-7 p-0 shrink-0 border-slate-300"
                            onClick={() => setLookupRowIdx(idx)}
                          >
                            <Search className="w-3 h-3" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="py-1.5 text-slate-700">{line.acct_name || "-"}</TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          maxLength={12}
                          value={line.cheque_no}
                          onChange={(e) => updateLine(idx, { cheque_no: e.target.value })}
                          className="h-7 text-xs font-mono border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          value={line.debit_amount ? String(line.debit_amount) : ""}
                          onChange={(e) => {
                            const v = parseMoneyInput(e.target.value)
                            updateLine(idx, {
                              debit_amount: v,
                              credit_amount: v > 0 ? 0 : line.credit_amount,
                            })
                          }}
                          placeholder="0.00"
                          className="h-7 text-xs text-right font-mono border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          value={line.credit_amount ? String(line.credit_amount) : ""}
                          onChange={(e) => {
                            const v = parseMoneyInput(e.target.value)
                            updateLine(idx, {
                              credit_amount: v,
                              debit_amount: v > 0 ? 0 : line.debit_amount,
                            })
                          }}
                          placeholder="0.00"
                          className="h-7 text-xs text-right font-mono border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          maxLength={60}
                          value={line.narration}
                          onChange={(e) => updateLine(idx, { narration: e.target.value })}
                          className="h-7 text-xs border-slate-300"
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <select
                          value={line.status}
                          onChange={(e) => updateLine(idx, { status: e.target.value })}
                          className="h-7 w-full px-1 rounded border border-slate-300 bg-white text-xs"
                        >
                          <option value="A">ปกติ</option>
                          <option value="I">ยกเลิก</option>
                        </select>
                      </TableCell>
                      <TableCell className="py-1.5 text-center">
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

          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button type="button" size="sm" variant="outline" onClick={onBack} className="h-8 text-xs">
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            ย้อนกลับขั้นตอนที่ 2 (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving || !totals.isBalanced}
            onClick={handleSubmit}
            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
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
