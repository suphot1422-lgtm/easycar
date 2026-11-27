"use client"

import React, { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Prm170FormState, Prm170IdCardRow, Prm170Lookups } from "./types"

const selCls =
  "w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
const lblCls = "text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1"

export function Prm170FamilyTab({
  form, onPatch,
}: { form: Prm170FormState; onPatch: (p: Partial<Prm170FormState>) => void }) {
  const isSingle = form.marital_status === "S"
  return (
    <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      {isSingle && (
        <div className="rounded border border-amber-200 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
          สถานภาพปัจจุบันคือ <strong>โสด</strong> — หากต้องการบันทึกข้อมูลคู่สมรสและบุตร กรุณาเปลี่ยนสถานภาพสมรสเป็น &quot;สมรส&quot; ในแท็บ 1 ก่อน
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className={lblCls}>การจดทะเบียนสมรส</label>
          <select disabled={isSingle} value={form.marriage_reg} onChange={(e) => onPatch({ marriage_reg: e.target.value })} className={selCls}>
            <option value="N">N — ไม่ได้จดทะเบียน</option>
            <option value="Y">Y — จดทะเบียนสมรส</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>ชื่อคู่สมรส</label>
          <Input disabled={isSingle} maxLength={15} value={form.spouse_first_name} onChange={(e) => onPatch({ spouse_first_name: e.target.value })} className="h-8 text-xs" />
        </div>
        <div>
          <label className={lblCls}>นามสกุลคู่สมรส</label>
          <Input disabled={isSingle} maxLength={25} value={form.spouse_last_name} onChange={(e) => onPatch({ spouse_last_name: e.target.value })} className="h-8 text-xs" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>หมายเลขทะเบียนสมรส</label>
          <Input disabled={isSingle} maxLength={10} value={form.marriage_reg_no} onChange={(e) => onPatch({ marriage_reg_no: e.target.value })} className="h-8 text-xs font-mono" />
        </div>
        <div>
          <label className={lblCls}>สถานที่จดทะเบียนสมรส</label>
          <Input disabled={isSingle} maxLength={35} value={form.marriage_reg_place} onChange={(e) => onPatch({ marriage_reg_place: e.target.value })} className="h-8 text-xs" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>สถานภาพการทำงานคู่สมรส</label>
          <select disabled={isSingle} value={form.spouse_working} onChange={(e) => onPatch({ spouse_working: e.target.value })} className={selCls}>
            <option value="N">N — ไม่มีเงินได้</option>
            <option value="Y">Y — มีเงินได้</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>การคำนวณภาษี</label>
          <select disabled={isSingle} value={form.separate_tax} onChange={(e) => onPatch({ separate_tax: e.target.value })} className={selCls}>
            <option value="Y">Y — แยกคำนวณ</option>
            <option value="N">N — รวมคำนวณ</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>จำนวนบุตรที่กำลังศึกษา</label>
          <Input disabled={isSingle} maxLength={2} value={form.children_studying} onChange={(e) => onPatch({ children_studying: e.target.value.replace(/\D/g, "") })} className="h-8 text-xs font-mono text-right" />
        </div>
        <div>
          <label className={lblCls}>จำนวนบุตรที่ไม่ได้ศึกษา</label>
          <Input disabled={isSingle} maxLength={2} value={form.children_not_studying} onChange={(e) => onPatch({ children_not_studying: e.target.value.replace(/\D/g, "") })} className="h-8 text-xs font-mono text-right" />
        </div>
      </div>
    </div>
  )
}

export function Prm170EducationTab({
  form, lookups, onPatch,
}: { form: Prm170FormState; lookups: Prm170Lookups; onPatch: (p: Partial<Prm170FormState>) => void }) {
  return (
    <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className={lblCls}>ระดับวุฒิการศึกษา</label>
          <select value={form.education_code} onChange={(e) => onPatch({ education_code: e.target.value })} className={selCls}>
            <option value="">— เลือกวุฒิการศึกษา —</option>
            {lookups.educations.map((q) => (
              <option key={q.code} value={q.code}>{q.code} — {q.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>สาขาวิชา</label>
          <Input maxLength={40} value={form.education_major} onChange={(e) => onPatch({ education_major: e.target.value })} className="h-8 text-xs" />
        </div>
      </div>
    </div>
  )
}


export function Prm170IdCardsTab({
  idCards, lookups, onChangeCards,
}: {
  idCards: Prm170IdCardRow[]
  lookups: Prm170Lookups
  onChangeCards: (next: Prm170IdCardRow[]) => void
}) {
  const [draft, setDraft] = useState<Prm170IdCardRow>({
    card_code: lookups.card_types[0]?.code || "001",
    card_name: lookups.card_types[0]?.name || "บัตรประจำตัวประชาชน",
    card_no: "",
    issue_date: "",
    expire_date: "",
    issue_place: "",
    status: "A",
  })

  const handleAdd = () => {
    if (!draft.card_code || !draft.card_no.trim()) return
    const found = lookups.card_types.find((c) => c.code === draft.card_code)
    const row: Prm170IdCardRow = {
      ...draft,
      card_name: found?.name || draft.card_code,
      card_no: draft.card_no.trim(),
    }
    const existsIdx = idCards.findIndex((c) => c.card_code === row.card_code)
    if (existsIdx >= 0) {
      const copy = [...idCards]
      copy[existsIdx] = row
      onChangeCards(copy)
    } else {
      onChangeCards([...idCards, row])
    }
    setDraft((prev) => ({ ...prev, card_no: "", issue_date: "", expire_date: "", issue_place: "" }))
  }

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-900">
            <TableRow className="text-[11px]">
              <TableHead className="w-20 text-center">รหัสบัตร</TableHead>
              <TableHead>ประเภทบัตร</TableHead>
              <TableHead className="w-36">หมายเลขบัตร</TableHead>
              <TableHead className="w-24 text-center">วันออกบัตร</TableHead>
              <TableHead className="w-24 text-center">วันหมดอายุ</TableHead>
              <TableHead>สถานที่ออกบัตร</TableHead>
              <TableHead className="w-12 text-center">ลบ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-xs">
            {idCards.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-6 text-slate-400">
                  ยังไม่มีรายการบัตรประจำตัวของพนักงาน
                </TableCell>
              </TableRow>
            ) : (
              idCards.map((c) => (
                <TableRow key={c.card_code} className="hover:bg-slate-50/70">
                  <TableCell className="text-center font-mono font-bold">{c.card_code}</TableCell>
                  <TableCell>{c.card_name}</TableCell>
                  <TableCell className="font-mono font-semibold">{c.card_no}</TableCell>
                  <TableCell className="text-center font-mono">{c.issue_date || "—"}</TableCell>
                  <TableCell className="text-center font-mono">{c.expire_date || "—"}</TableCell>
                  <TableCell>{c.issue_place || "—"}</TableCell>
                  <TableCell className="text-center">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onChangeCards(idCards.filter((x) => x.card_code !== c.card_code))}
                      className="h-6 w-6 p-0 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="bg-white dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">เพิ่ม / ปรับปรุงรายการบัตรประจำตัว</div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
          <div className="md:col-span-3">
            <label className={lblCls}>ประเภทบัตร</label>
            <select value={draft.card_code} onChange={(e) => setDraft({ ...draft, card_code: e.target.value })} className={selCls}>
              {lookups.card_types.map((t) => (
                <option key={t.code} value={t.code}>{t.code} — {t.name}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className={lblCls}>หมายเลขบัตร</label>
            <Input maxLength={15} value={draft.card_no} onChange={(e) => setDraft({ ...draft, card_no: e.target.value })} className="h-8 text-xs font-mono" />
          </div>
          <div className="md:col-span-2">
            <label className={lblCls}>วันออกบัตร (วว/ดด/ปป)</label>
            <Input maxLength={8} placeholder="วว/ดด/ปป" value={draft.issue_date} onChange={(e) => setDraft({ ...draft, issue_date: e.target.value })} className="h-8 text-xs font-mono" />
          </div>
          <div className="md:col-span-2">
            <label className={lblCls}>วันหมดอายุ (วว/ดด/ปป)</label>
            <Input maxLength={8} placeholder="วว/ดด/ปป" value={draft.expire_date} onChange={(e) => setDraft({ ...draft, expire_date: e.target.value })} className="h-8 text-xs font-mono" />
          </div>
          <div className="md:col-span-2">
            <Button type="button" size="sm" onClick={handleAdd} className="h-8 w-full text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1">
              <Plus className="w-3.5 h-3.5" /> เพิ่มบัตร
            </Button>
          </div>
        </div>
        <div>
          <label className={lblCls}>สถานที่ออกบัตร</label>
          <Input maxLength={40} value={draft.issue_place} onChange={(e) => setDraft({ ...draft, issue_place: e.target.value })} className="h-8 text-xs" />
        </div>
      </div>
    </div>
  )
}

export function Prm170ShiftSalaryTab({
  form, lookups, onPatch,
}: { form: Prm170FormState; lookups: Prm170Lookups; onPatch: (p: Partial<Prm170FormState>) => void }) {
  return (
    <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className={lblCls}>กะเวลาทำงาน (ปัจจุบัน)</label>
          <select value={form.current_shift} onChange={(e) => onPatch({ current_shift: e.target.value })} className={selCls}>
            <option value="">— เลือกกะทำงาน —</option>
            {lookups.shifts.map((s) => (
              <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>กะเวลาทำงาน (ใหม่)</label>
          <select value={form.new_shift} onChange={(e) => onPatch({ new_shift: e.target.value })} className={selCls}>
            <option value="">— เลือกกะทำงาน —</option>
            {lookups.shifts.map((s) => (
              <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>กลุ่มเข้างาน (ปัจจุบัน)</label>
          <select value={form.current_group} onChange={(e) => onPatch({ current_group: e.target.value })} className={selCls}>
            <option value="">— เลือกกลุ่มเข้างาน —</option>
            {lookups.shift_groups.map((g) => (
              <option key={g.code} value={g.code}>{g.code} — {g.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>กลุ่มเข้างาน (ใหม่)</label>
          <select value={form.new_group} onChange={(e) => onPatch({ new_group: e.target.value })} className={selCls}>
            <option value="">— เลือกกลุ่มเข้างาน —</option>
            {lookups.shift_groups.map((g) => (
              <option key={g.code} value={g.code}>{g.code} — {g.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>หน่วยสกุลเงิน</label>
          <select
            value={form.currency_note}
            onChange={(e) => {
              const code = e.target.value
              const found = lookups.currencies.find((c) => c.code === code)
              onPatch({ currency_note: code, exchange_rate: String(found?.va2 || 1.0) })
            }}
            className={selCls}
          >
            {(lookups.currencies.length > 0 ? lookups.currencies : [{ code: "BHT", name: "บาท" }]).map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>อัตราแลกเปลี่ยน</label>
          <Input value={form.exchange_rate} onChange={(e) => onPatch({ exchange_rate: e.target.value })} className="h-8 text-xs font-mono text-right" />
        </div>
        <div>
          <label className={lblCls}>วันที่เริ่มจ่ายภาษี (วว/ดด/ปป)</label>
          <Input maxLength={8} placeholder="วว/ดด/ปป" value={form.tax_start_date} onChange={(e) => onPatch({ tax_start_date: e.target.value })} className="h-8 text-xs font-mono" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>สูตรในการคำนวณเงินเดือน</label>
          <select value={form.formula_code} onChange={(e) => onPatch({ formula_code: e.target.value })} className={selCls}>
            <option value="">— เลือกสูตรคำนวณ —</option>
            {lookups.formulas.map((f) => (
              <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>ชนิดค่าธรรมเนียมธนาคาร</label>
          <select value={form.fee_code} onChange={(e) => onPatch({ fee_code: e.target.value })} className={selCls}>
            <option value="">— ไม่คิดค่าธรรมเนียม —</option>
            {lookups.fees.map((f) => (
              <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
