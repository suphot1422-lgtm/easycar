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

interface Props {
  form: GuarantorFormState
  setForm: React.Dispatch<React.SetStateAction<GuarantorFormState>>
  lookups: MasterLookups
  guarAge: AgeYMD
}

export function GuarantorTabGeneral({ form, setForm, lookups, guarAge }: Props) {
  return (
    <div className="space-y-2.5">
      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
          ข้อมูลส่วนบุคคลและสถานภาพ
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เพศ:</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="M">ชาย</option>
              <option value="F">หญิง</option>
            </select>
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>สถานภาพ:</label>
            <select
              value={form.marital_status}
              onChange={(e) => setForm({ ...form, marital_status: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="S">โสด</option>
              <option value="M">สมรส</option>
              <option value="W">หม้าย / หย่า</option>
            </select>
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>วันเกิด:</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                yearFormat="4digit-be"
                value={form.birth_date}
                onChange={(val) => setForm({ ...form, birth_date: val })}
              />
            </div>
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>อายุ:</label>
            <div className="flex-1 min-w-0 grid grid-cols-3 gap-1">
              <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                {guarAge.years} ปี
              </div>
              <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                {guarAge.months} ด.
              </div>
              <div className="h-7 px-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded flex items-center justify-center text-[11px] font-mono text-red-700 dark:text-red-400 font-bold">
                {guarAge.days} ว.
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>สัญชาติ:</label>
            <select
              value={form.nationality}
              onChange={(e) => setForm({ ...form, nationality: e.target.value })}
              className={SELECT_CLS}
            >
              {lookups.NA.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เชื้อชาติ:</label>
            <select
              value={form.race}
              onChange={(e) => setForm({ ...form, race: e.target.value })}
              className={SELECT_CLS}
            >
              {lookups.NT.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ศาสนา:</label>
            <select
              value={form.religion}
              onChange={(e) => setForm({ ...form, religion: e.target.value })}
              className={SELECT_CLS}
            >
              {lookups.RL.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>สถานะ:</label>
            <select
              value={form.customer_status}
              onChange={(e) => setForm({ ...form, customer_status: e.target.value })}
              className={SELECT_CLS}
            >
              {lookups.ST.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
          ที่อยู่ตามบัตรประชาชนและข้อมูลติดต่อหลัก
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-6 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ตามบัตร 1:</label>
            <input
              type="text"
              maxLength={35}
              value={form.address_line1}
              onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-6 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ตามบัตร 2:</label>
            <input
              type="text"
              maxLength={35}
              value={form.address_line2}
              onChange={(e) => setForm({ ...form, address_line2: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>รหัสไปรษณีย์:</label>
            <input
              type="text"
              maxLength={5}
              value={form.reg_zipcode}
              onChange={(e) => setForm({ ...form, reg_zipcode: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เบอร์โทรศัพท์:</label>
            <input
              type="text"
              maxLength={15}
              value={form.telephone}
              onChange={(e) => setForm({ ...form, telephone: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เลขบัตรประชาชน:</label>
            <input
              type="text"
              maxLength={15}
              value={form.id_card_tax_no}
              onChange={(e) => setForm({ ...form, id_card_tax_no: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
