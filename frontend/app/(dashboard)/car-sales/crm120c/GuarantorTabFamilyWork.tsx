'use client'

import React from 'react'
import { AS400DatePicker } from '@/components/ui/as400-date-picker'
import {
  AgeYMD,
  FIELD_CLS,
  GuarantorFormState,
  INPUT_CLS,
  LABEL_CLS,
  MasterLookups,
  SELECT_CLS,
} from './types'

interface FamilyProps {
  form: GuarantorFormState
  setForm: React.Dispatch<React.SetStateAction<GuarantorFormState>>
  spouseAge: AgeYMD
}

export function GuarantorTabFamily({ form, setForm, spouseAge }: FamilyProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
        ข้อมูลคู่สมรสและบุตร
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>ชื่อคู่สมรส:</label>
          <input
            type="text"
            maxLength={15}
            value={form.spouse_first_name}
            onChange={(e) => setForm({ ...form, spouse_first_name: e.target.value })}
            className={INPUT_CLS}
          />
        </div>
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>นามสกุลคู่สมรส:</label>
          <input
            type="text"
            maxLength={25}
            value={form.spouse_last_name}
            onChange={(e) => setForm({ ...form, spouse_last_name: e.target.value })}
            className={INPUT_CLS}
          />
        </div>
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>วันเกิดคู่สมรส:</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              yearFormat="4digit-be"
              value={form.spouse_birth_date}
              onChange={(val) => setForm({ ...form, spouse_birth_date: val })}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>อายุคู่สมรส:</label>
          <div className="flex-1 min-w-0 grid grid-cols-3 gap-1">
            <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
              {spouseAge.years} ปี
            </div>
            <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
              {spouseAge.months} ด.
            </div>
            <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
              {spouseAge.days} ว.
            </div>
          </div>
        </div>
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>การทำงาน:</label>
          <div className="flex-1 min-w-0 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
            <button
              type="button"
              onClick={() => setForm({ ...form, spouse_working: 'Y' })}
              className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                form.spouse_working === 'Y' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              ทำงาน
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, spouse_working: 'N' })}
              className={`text-[11px] font-semibold rounded-xs transition-all cursor-pointer ${
                form.spouse_working === 'N' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              ไม่ทำงาน
            </button>
          </div>
        </div>
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>รายได้/เดือน:</label>
          <input
            type="number"
            step="0.01"
            value={form.spouse_income}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setForm({ ...form, spouse_income: parseFloat(e.target.value) || 0 })}
            className={`${INPUT_CLS} font-mono text-right`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>บุตรกำลังศึกษา:</label>
          <input
            type="number"
            min={0}
            max={99}
            value={form.children_studying}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setForm({ ...form, children_studying: parseInt(e.target.value, 10) || 0 })}
            className={`${INPUT_CLS} font-mono text-right`}
          />
        </div>
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>บุตรไม่ได้ศึกษา:</label>
          <input
            type="number"
            min={0}
            max={99}
            value={form.children_not_studying}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setForm({ ...form, children_not_studying: parseInt(e.target.value, 10) || 0 })}
            className={`${INPUT_CLS} font-mono text-right`}
          />
        </div>
        <div className={`md:col-span-4 ${FIELD_CLS}`}>
          <label className={LABEL_CLS}>รวมบุตร:</label>
          <input
            type="text"
            disabled
            value={`${(form.children_studying || 0) + (form.children_not_studying || 0)} คน`}
            className="h-7 flex-1 min-w-0 px-2 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs font-mono text-right text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
          />
        </div>
      </div>
    </div>
  )
}

interface WorkProps {
  form: GuarantorFormState
  setForm: React.Dispatch<React.SetStateAction<GuarantorFormState>>
  lookups: MasterLookups
  workTenure: AgeYMD
}

export function GuarantorTabWork({ form, setForm, lookups, workTenure }: WorkProps) {
  return (
    <div className="space-y-2.5">
      {/* การ์ดที่ 1: ข้อมูลที่ทำงาน */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
          ข้อมูลที่ทำงาน
        </div>

        {/* แถวที่ 1: การจ้าง / อาชีพ / ตำแหน่ง */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>การจ้าง:</label>
            <div className="flex-1 min-w-0 grid grid-cols-3 gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
              {[
                { k: 'P', l: 'ประจำ' },
                { k: 'C', l: 'สัญญา' },
                { k: 'T', l: 'ชั่วคราว' },
              ].map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setForm({ ...form, employment_type: opt.k })}
                  className={`text-[10.5px] font-semibold rounded-xs transition-all cursor-pointer ${
                    form.employment_type === opt.k ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>อาชีพ:</label>
            <select
              value={form.occupation_code}
              onChange={(e) => setForm({ ...form, occupation_code: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— เลือกอาชีพ —</option>
              {lookups.OC.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ตำแหน่ง:</label>
            <select
              value={form.position}
              onChange={(e) => setForm({ ...form, position: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— เลือกตำแหน่ง —</option>
              {lookups.PS.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* แถวที่ 2: ที่ทำงาน */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-6 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่ทำงาน:</label>
            <input
              type="text"
              maxLength={30}
              value={form.workplace_name}
              onChange={(e) => setForm({ ...form, workplace_name: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>

        {/* แถวที่ 3: ที่อยู่ 1 / ที่อยู่ 2 / ไปรษณีย์ / เบอร์โทร */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ 1:</label>
            <input
              type="text"
              maxLength={35}
              value={form.workplace_address1}
              onChange={(e) => setForm({ ...form, workplace_address1: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ 2:</label>
            <input
              type="text"
              maxLength={35}
              value={form.workplace_address2}
              onChange={(e) => setForm({ ...form, workplace_address2: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ไปรษณีย์:</label>
            <input
              type="text"
              maxLength={5}
              value={form.workplace_zipcode}
              onChange={(e) => setForm({ ...form, workplace_zipcode: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เบอร์โทร:</label>
            <input
              type="text"
              maxLength={15}
              value={form.workplace_phone}
              onChange={(e) => setForm({ ...form, workplace_phone: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>

        {/* แถวที่ 4: เริ่มทำงาน / อายุงาน / ธุรกิจประเภท */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เริ่มทำงาน:</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                yearFormat="4digit-be"
                value={form.hire_date}
                onChange={(val) => setForm({ ...form, hire_date: val })}
              />
            </div>
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>อายุงาน:</label>
            <div className="flex-1 min-w-0 grid grid-cols-3 gap-1">
              <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                {workTenure.years} ปี
              </div>
              <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                {workTenure.months} ด.
              </div>
              <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                {workTenure.days} ว.
              </div>
            </div>
          </div>
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ธุรกิจประเภท:</label>
            <select
              value={form.business_type}
              onChange={(e) => setForm({ ...form, business_type: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— เลือกประเภทธุรกิจ —</option>
              {lookups.BU.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* การ์ดที่ 2: ข้อมูลรายได้ */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
          ข้อมูลรายได้
        </div>

        {/* แถวที่ 1: เงินเดือน / โบนัส/ปี / รายได้อื่น */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เงินเดือน:</label>
            <input
              type="number"
              step="0.01"
              value={form.salary}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setForm({ ...form, salary: parseFloat(e.target.value) || 0 })}
              className={`${INPUT_CLS} font-mono text-right`}
            />
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>โบนัส/ปี:</label>
            <input
              type="number"
              step="0.01"
              value={form.bonus}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setForm({ ...form, bonus: parseFloat(e.target.value) || 0 })}
              className={`${INPUT_CLS} font-mono text-right`}
            />
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>รายได้อื่น:</label>
            <input
              type="number"
              step="0.01"
              value={form.other_income}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setForm({ ...form, other_income: parseFloat(e.target.value) || 0 })}
              className={`${INPUT_CLS} font-mono text-right`}
            />
          </div>
        </div>

        {/* แถวที่ 2: รายจ่าย/เดือน */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>รายจ่าย/เดือน:</label>
            <input
              type="number"
              step="0.01"
              value={form.expenses}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setForm({ ...form, expenses: parseFloat(e.target.value) || 0 })}
              className={`${INPUT_CLS} font-mono text-right`}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
