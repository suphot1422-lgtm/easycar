"use client"

import React from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { calcAgeFromBeDmy, Prm170FormState, Prm170Lookups } from "./types"

interface TabAProps {
  form: Prm170FormState
  lookups: Prm170Lookups
  isEdit: boolean
  errorField: string | null
  onPatch: (patch: Partial<Prm170FormState>) => void
}

const selCls =
  "w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
const lblCls = "text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1"
const errCls = "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"

export function Prm170PersonalTab({ form, lookups, isEdit, errorField, onPatch }: TabAProps) {
  const age = calcAgeFromBeDmy(form.birth_date)
  return (
    <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label className={lblCls}>บริษัท</label>
          <select value={form.company_code} disabled={isEdit} onChange={(e) => onPatch({ company_code: e.target.value })} className={selCls}>
            {(lookups.companies.length > 0 ? lookups.companies : [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }]).map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>กลุ่ม / สาขา</label>
          <select value={form.div_code} disabled={isEdit} onChange={(e) => onPatch({ div_code: e.target.value })} className={selCls}>
            {lookups.divisions.map((d) => (
              <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>รหัสพนักงาน (ว่าง = รันอัตโนมัติ)</label>
          <Input
            disabled={isEdit}
            maxLength={6}
            value={form.emp_no}
            onChange={(e) => onPatch({ emp_no: e.target.value.replace(/\D/g, "") })}
            placeholder="เช่น 010088"
            className={cn("h-8 text-xs font-mono font-bold", errorField === "emp_no" && errCls)}
          />
        </div>
        <div>
          <label className={lblCls}>เลขรหัสบัตรตอก</label>
          <Input
            maxLength={6}
            value={form.time_card_no}
            onChange={(e) => onPatch({ time_card_no: e.target.value.replace(/\D/g, "") })}
            className="h-8 text-xs font-mono"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="md:col-span-2">
          <label className={lblCls}>คำนำหน้า</label>
          <select value={form.prefix_code} onChange={(e) => onPatch({ prefix_code: e.target.value })} className={selCls}>
            {lookups.prefixes.map((p) => (
              <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
            ))}
          </select>
        </div>
        <div className="md:col-span-5">
          <label className={lblCls}>ชื่อ <span className="text-rose-500">*</span></label>
          <Input
            maxLength={15}
            value={form.first_name}
            onChange={(e) => onPatch({ first_name: e.target.value })}
            className={cn("h-8 text-xs font-semibold", errorField === "first_name" && errCls)}
          />
        </div>
        <div className="md:col-span-5">
          <label className={lblCls}>นามสกุล</label>
          <Input maxLength={25} value={form.last_name} onChange={(e) => onPatch({ last_name: e.target.value })} className="h-8 text-xs font-semibold" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>เพศ</label>
          <select
            value={form.sex}
            onChange={(e) => {
              const sex = e.target.value
              const prefix_code = sex === "M" ? "1" : form.marital_status === "M" ? "2" : "3"
              onPatch({ sex, prefix_code })
            }}
            className={selCls}
          >
            <option value="M">M — ชาย</option>
            <option value="F">F — หญิง</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>สถานภาพสมรส</label>
          <select
            value={form.marital_status}
            onChange={(e) => {
              const marital_status = e.target.value
              const prefix_code = form.sex === "M" ? "1" : marital_status === "M" ? "2" : "3"
              onPatch({ marital_status, prefix_code })
            }}
            className={selCls}
          >
            <option value="S">S — โสด</option>
            <option value="M">M — สมรส</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>วันเดือนปีเกิด (วว/ดด/ปปปป พ.ศ.)</label>
          <Input
            maxLength={10}
            value={form.birth_date}
            placeholder="เช่น 23/09/2527"
            onChange={(e) => onPatch({ birth_date: e.target.value })}
            className="h-8 text-xs font-mono"
          />
        </div>
        <div>
          <label className={lblCls}>อายุปัจจุบัน</label>
          <Input
            readOnly
            tabIndex={-1}
            value={age.years || age.months || age.days ? `${age.years} ปี ${age.months} เดือน ${age.days} วัน` : "—"}
            className="h-8 text-xs font-mono bg-slate-50 dark:bg-slate-900/60 text-slate-700"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>สัญชาติ</label>
          <select value={form.nationality} onChange={(e) => onPatch({ nationality: e.target.value })} className={selCls}>
            <option value="">— เลือกสัญชาติ —</option>
            {lookups.nationalities.map((n) => (
              <option key={n.code} value={n.code}>{n.code} — {n.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>เชื้อชาติ</label>
          <select value={form.race} onChange={(e) => onPatch({ race: e.target.value })} className={selCls}>
            <option value="">— เลือกเชื้อชาติ —</option>
            {lookups.races.map((n) => (
              <option key={n.code} value={n.code}>{n.code} — {n.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>ศาสนา</label>
          <select value={form.religion} onChange={(e) => onPatch({ religion: e.target.value })} className={selCls}>
            <option value="">— เลือกศาสนา —</option>
            {lookups.religions.map((r) => (
              <option key={r.code} value={r.code}>{r.code} — {r.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>ที่อยู่บรรทัดที่ 1</label>
          <Input maxLength={40} value={form.address1} onChange={(e) => onPatch({ address1: e.target.value })} className="h-8 text-xs" />
        </div>
        <div>
          <label className={lblCls}>ที่อยู่บรรทัดที่ 2</label>
          <Input maxLength={40} value={form.address2} onChange={(e) => onPatch({ address2: e.target.value })} className="h-8 text-xs" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>รหัสไปรษณีย์</label>
          <Input maxLength={10} value={form.zip_code} onChange={(e) => onPatch({ zip_code: e.target.value })} className="h-8 text-xs font-mono" />
        </div>
        <div>
          <label className={lblCls}>เบอร์โทรศัพท์</label>
          <Input maxLength={20} value={form.phone} onChange={(e) => onPatch({ phone: e.target.value })} className="h-8 text-xs font-mono" />
        </div>
        <div>
          <label className={lblCls}>สังกัดแผนก</label>
          <select value={form.dept_code} onChange={(e) => onPatch({ dept_code: e.target.value })} className={selCls}>
            <option value="">— เลือกแผนก —</option>
            {lookups.departments.map((d) => (
              <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>หน่วยงานย่อย</label>
          <Input maxLength={2} value={form.sec_code} onChange={(e) => onPatch({ sec_code: e.target.value })} className="h-8 text-xs font-mono" />
        </div>
      </div>
    </div>
  )
}


export function Prm170EmploymentTab({ form, lookups, onPatch }: Omit<TabAProps, "isEdit" | "errorField">) {
  const workAge = calcAgeFromBeDmy(form.hire_date)
  return (
    <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label className={lblCls}>ประเภทการจ้าง</label>
          <select value={form.hire_type} onChange={(e) => onPatch({ hire_type: e.target.value })} className={selCls}>
            <option value="P">P — พนักงานประจำ</option>
            <option value="B">B — ทดลองงาน / ชั่วคราว</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className={lblCls}>ตำแหน่ง</label>
          <select value={form.position_code} onChange={(e) => onPatch({ position_code: e.target.value })} className={selCls}>
            <option value="">— เลือกตำแหน่ง —</option>
            {lookups.positions.map((p) => (
              <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>ทดลองงาน (เดือน)</label>
          <Input
            maxLength={2}
            value={form.probation_months}
            onChange={(e) => onPatch({ probation_months: e.target.value.replace(/\D/g, "") })}
            className="h-8 text-xs font-mono text-right"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>วันที่เริ่มงาน (วว/ดด/ปปปป พ.ศ.)</label>
          <Input
            maxLength={10}
            value={form.hire_date}
            placeholder="เช่น 16/07/2550"
            onChange={(e) => onPatch({ hire_date: e.target.value })}
            className="h-8 text-xs font-mono"
          />
        </div>
        <div>
          <label className={lblCls}>อายุงาน</label>
          <Input
            readOnly
            tabIndex={-1}
            value={workAge.years || workAge.months || workAge.days ? `${workAge.years} ปี ${workAge.months} เดือน ${workAge.days} วัน` : "—"}
            className="h-8 text-xs font-mono bg-slate-50 dark:bg-slate-900/60"
          />
        </div>
        <div>
          <label className={lblCls}>ประเภทพนักงาน</label>
          <select value={form.emp_type} onChange={(e) => onPatch({ emp_type: e.target.value })} className={selCls}>
            <option value="M">M — รายเดือน</option>
            <option value="D">D — รายวัน</option>
            <option value="C">C — รายเหมา</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>ประเภทรอบการจ่าย</label>
          <select value={form.pay_type} onChange={(e) => onPatch({ pay_type: e.target.value })} className={selCls}>
            <option value="3">3 — รายเดือนปกติ</option>
            <option value="1">1 — ทุก 15 วัน</option>
            <option value="2">2 — สิ้นเดือน</option>
            <option value="0">0 — ไม่ระบุ</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>ประจำสำนักงาน / หน่วยงาน</label>
          <select value={form.office_or_factory} onChange={(e) => onPatch({ office_or_factory: e.target.value })} className={selCls}>
            <option value="O">O — สำนักงาน</option>
            <option value="F">F — โรงงาน / ศูนย์บริการ</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>กลุ่มคำนวณค่าจ้าง</label>
          <select value={form.emp_calc_class} onChange={(e) => onPatch({ emp_calc_class: e.target.value })} className={selCls}>
            <option value="">ปกติ</option>
            <option value="Y">Y — คำนวณพิเศษ</option>
            <option value="N">N — ไม่คำนวณ</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>จำนวนครั้งที่จ่ายต่อเดือน</label>
          <Input
            maxLength={2}
            value={form.pay_period_times}
            onChange={(e) => onPatch({ pay_period_times: e.target.value.replace(/\D/g, "") })}
            className="h-8 text-xs font-mono text-right"
          />
        </div>
        <div>
          <label className={lblCls}>ช่องทางการจ่ายเงิน</label>
          <select value={form.pay_method} onChange={(e) => onPatch({ pay_method: e.target.value })} className={selCls}>
            <option value="B">B — โอนเข้าบัญชีธนาคาร</option>
            <option value="S">S — เงินสด</option>
            <option value="C">C — เช็ค</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>ธนาคาร</label>
          <select value={form.bank_code} onChange={(e) => onPatch({ bank_code: e.target.value })} className={selCls}>
            <option value="">— เลือกธนาคาร —</option>
            {lookups.banks.map((b) => (
              <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={lblCls}>เลขที่บัญชีธนาคาร</label>
          <Input maxLength={10} value={form.bank_account} onChange={(e) => onPatch({ bank_account: e.target.value })} className="h-8 text-xs font-mono" />
        </div>
        <div>
          <label className={lblCls}>ผู้จ่ายภาษี</label>
          <select value={form.who_pays_tax} onChange={(e) => onPatch({ who_pays_tax: e.target.value })} className={selCls}>
            <option value="E">E — พนักงานจ่ายเอง</option>
            <option value="C">C — บริษัทออกให้</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className={lblCls}>สถานภาพการทำงาน</label>
          <select value={form.work_status} onChange={(e) => onPatch({ work_status: e.target.value })} className={selCls}>
            <option value="Y">Y — ปฏิบัติงานอยู่</option>
            <option value="N">N — ลาออก / พ้นสภาพ</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>วันที่สิ้นสุดการทำงาน (วว/ดด/ปปปป พ.ศ.)</label>
          <Input
            maxLength={10}
            value={form.resign_date}
            placeholder="วว/ดด/ปปปป"
            onChange={(e) => onPatch({ resign_date: e.target.value })}
            className="h-8 text-xs font-mono"
          />
        </div>
      </div>
    </div>
  )
}
