'use client'

import React from 'react'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { AS400DatePicker } from '@/components/ui/as400-date-picker'
import {
  CarIdCardItem,
  CustomerFormState,
  MasterLookups,
  INPUT_CLS,
  SELECT_CLS,
  LABEL_CLS,
  FIELD_CLS,
  TABLE_INPUT_CLS,
} from './types'

interface CardsProps {
  form: CustomerFormState
  lookups: MasterLookups
  onAdd: () => void
  onRemove: (idx: number) => void
  onUpdate: (idx: number, field: keyof CarIdCardItem, value: string) => void
}

export function CustomerTabCards({ form, lookups, onAdd, onRemove, onUpdate }: CardsProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
          รายการบัตรประจำตัวผู้ซื้อ (ตารางย่อย)
        </span>
        <button
          type="button"
          onClick={onAdd}
          className="h-7 px-2.5 bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold rounded flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>เพิ่มรายการบัตร</span>
        </button>
      </div>

      <div className="max-h-[190px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
            <tr>
              <th className="py-1.5 px-2 w-8 text-center">#</th>
              <th className="py-1.5 px-2 w-48">รหัส / ประเภทบัตร</th>
              <th className="py-1.5 px-2 w-36">เลขที่บัตร</th>
              <th className="py-1.5 px-2 w-32">วันที่ออกบัตร</th>
              <th className="py-1.5 px-2 w-32">วันที่หมดอายุ</th>
              <th className="py-1.5 px-2">สถานที่ออกบัตร</th>
              <th className="py-1.5 px-2 w-10 text-center">ลบ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {form.id_cards.map((card, idx) => (
              <tr key={idx}>
                <td className="p-0.5 text-center font-mono text-slate-400">{idx + 1}</td>
                <td className="p-0.5">
                  <select
                    value={card.card_code}
                    onChange={(e) => onUpdate(idx, 'card_code', e.target.value)}
                    className={TABLE_INPUT_CLS}
                  >
                    {lookups.CR.map((cr) => (
                      <option key={cr.code} value={cr.code}>
                        {cr.code} — {cr.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-0.5">
                  <input
                    type="text"
                    maxLength={15}
                    value={card.card_no}
                    onChange={(e) => onUpdate(idx, 'card_no', e.target.value)}
                    className={`${TABLE_INPUT_CLS} font-mono`}
                  />
                </td>
                <td className="p-0.5">
                  <AS400DatePicker
                    value={card.issue_date}
                    onChange={(val) => onUpdate(idx, 'issue_date', val)}
                  />
                </td>
                <td className="p-0.5">
                  <AS400DatePicker
                    value={card.expire_date}
                    onChange={(val) => onUpdate(idx, 'expire_date', val)}
                  />
                </td>
                <td className="p-0.5">
                  <input
                    type="text"
                    maxLength={40}
                    value={card.issue_place}
                    onChange={(e) => onUpdate(idx, 'issue_place', e.target.value)}
                    className={TABLE_INPUT_CLS}
                  />
                </td>
                <td className="p-0.5 text-center">
                  {form.id_cards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemove(idx)}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      title="ลบรายการบัตร"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

interface AddressProps {
  form: CustomerFormState
  setForm: React.Dispatch<React.SetStateAction<CustomerFormState>>
  copyRegToCurrent: () => void
  copyCurrentToDoc: () => void
}

export function CustomerTabAddress({ form, setForm, copyRegToCurrent, copyCurrentToDoc }: AddressProps) {
  return (
    <div className="space-y-2.5">
      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
            ที่อยู่ปัจจุบันและสถานะที่พักอาศัย
          </span>
          <button
            type="button"
            onClick={copyRegToCurrent}
            className="h-6 px-2 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>คัดลอกจากที่อยู่ตามบัตรประชาชน</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ปัจจุบัน 1:</label>
            <input
              type="text"
              maxLength={35}
              value={form.cur_address1}
              onChange={(e) => setForm({ ...form, cur_address1: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ปัจจุบัน 2:</label>
            <input
              type="text"
              maxLength={35}
              value={form.cur_address2}
              onChange={(e) => setForm({ ...form, cur_address2: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ไปรษณีย์:</label>
            <input
              type="text"
              maxLength={5}
              value={form.cur_zipcode}
              onChange={(e) => setForm({ ...form, cur_zipcode: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เบอร์โทร:</label>
            <input
              type="text"
              maxLength={15}
              value={form.cur_phone}
              onChange={(e) => setForm({ ...form, cur_phone: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เริ่มพัก:</label>
            <div className="flex-1 min-w-0">
              <AS400DatePicker
                yearFormat="4digit-be"
                value={form.residence_start_date}
                onChange={(val) => setForm({ ...form, residence_start_date: val })}
              />
            </div>
          </div>
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ฐานะ:</label>
            <div className="flex-1 min-w-0 grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
              {[
                { k: '1', l: '1 — เจ้าของ' },
                { k: '2', l: '2 — ผู้อาศัย' },
                { k: '3', l: '3 — ผู้เช่า' },
              ].map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setForm({ ...form, residence_status: opt.k })}
                  className={`text-[10.5px] font-semibold rounded-xs transition-all cursor-pointer ${
                    form.residence_status === opt.k ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ค่าเช่า:</label>
            <input
              type="number"
              step="0.01"
              value={form.monthly_rent}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setForm({ ...form, monthly_rent: parseFloat(e.target.value) || 0 })}
              className={`${INPUT_CLS} font-mono text-right`}
            />
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
            ที่อยู่สำหรับจัดส่งเอกสาร
          </span>
          <button
            type="button"
            onClick={copyCurrentToDoc}
            className="h-6 px-2 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>คัดลอกจากที่อยู่ปัจจุบัน</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ส่งเอกสาร 1:</label>
            <input
              type="text"
              maxLength={35}
              value={form.doc_address1}
              onChange={(e) => setForm({ ...form, doc_address1: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ส่งเอกสาร 2:</label>
            <input
              type="text"
              maxLength={35}
              value={form.doc_address2}
              onChange={(e) => setForm({ ...form, doc_address2: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ไปรษณีย์:</label>
            <input
              type="text"
              maxLength={5}
              value={form.doc_zipcode}
              onChange={(e) => setForm({ ...form, doc_zipcode: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className={`md:col-span-2 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เบอร์โทร:</label>
            <input
              type="text"
              maxLength={15}
              value={form.doc_phone}
              onChange={(e) => setForm({ ...form, doc_phone: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

interface RefProps {
  form: CustomerFormState
  setForm: React.Dispatch<React.SetStateAction<CustomerFormState>>
  lookups: MasterLookups
}

export function CustomerTabRef({ form, setForm, lookups }: RefProps) {
  return (
    <div className="space-y-2.5">
      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
          ข้อมูลรถยนต์ที่ใช้และการเช่าซื้อ
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>วัตถุประสงค์:</label>
            <select
              value={form.vehicle_purpose}
              onChange={(e) => setForm({ ...form, vehicle_purpose: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— เลือกวัตถุประสงค์ —</option>
              {lookups.OB.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ยี่ห้อ/รูปแบบรถ:</label>
            <select
              value={form.vehicle_brand}
              onChange={(e) => setForm({ ...form, vehicle_brand: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— เลือกยี่ห้อ/รูปแบบรถ —</option>
              {lookups.BD.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>บัตรเครดิต:</label>
            <select
              value={form.credit_card_code}
              onChange={(e) => setForm({ ...form, credit_card_code: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— ไม่ระบุ —</option>
              {lookups.BK.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-7 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ไฟแนนซ์/ลิสซิ่ง:</label>
            <input
              type="text"
              maxLength={30}
              value={form.leasing_company}
              onChange={(e) => setForm({ ...form, leasing_company: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ผ่อนเดือนละ:</label>
            <input
              type="number"
              step="0.01"
              value={form.monthly_installment}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setForm({ ...form, monthly_installment: parseFloat(e.target.value) || 0 })}
              className={`${INPUT_CLS} font-mono text-right`}
            />
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
          บุคคลอ้างอิง / ผู้ติดต่อกรณีฉุกเฉิน
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-5 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ชื่อ-นามสกุล:</label>
            <input
              type="text"
              maxLength={40}
              value={form.reference_person}
              onChange={(e) => setForm({ ...form, reference_person: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-3 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ความสัมพันธ์:</label>
            <select
              value={form.reference_relation}
              onChange={(e) => setForm({ ...form, reference_relation: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="">— เลือกความสัมพันธ์ —</option>
              {lookups.RT.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-4 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>เบอร์โทร:</label>
            <input
              type="text"
              maxLength={15}
              value={form.reference_phone}
              onChange={(e) => setForm({ ...form, reference_phone: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className={`md:col-span-6 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ 1:</label>
            <input
              type="text"
              maxLength={35}
              value={form.reference_address1}
              onChange={(e) => setForm({ ...form, reference_address1: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className={`md:col-span-6 ${FIELD_CLS}`}>
            <label className={LABEL_CLS}>ที่อยู่ 2:</label>
            <input
              type="text"
              maxLength={35}
              value={form.reference_address2}
              onChange={(e) => setForm({ ...form, reference_address2: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export function CustomerTabOrders({ ordersHistory }: { ordersHistory: Record<string, unknown>[] }) {
  return (
    <div className="bg-white dark:bg-slate-900 p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-1">
        ประวัติการสั่งจองรถยนต์ของลูกค้ารายนี้
      </div>
      {ordersHistory.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400">
          ยังไม่มีประวัติใบจองรถยนต์สำหรับลูกค้ารายนี้
        </div>
      ) : (
        <div className="max-h-[190px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-1.5 px-3">เลขที่ใบจอง</th>
                <th className="py-1.5 px-3">วันที่จอง</th>
                <th className="py-1.5 px-3">แบบรถ</th>
                <th className="py-1.5 px-3">เลขคัสซี</th>
                <th className="py-1.5 px-3 text-right">ราคาสุทธิ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ordersHistory.map((ord) => (
                <tr key={String(ord.order_no)}>
                  <td className="py-1.5 px-3 font-mono font-bold text-red-600">#{String(ord.order_no)}</td>
                  <td className="py-1.5 px-3 font-mono">{String(ord.order_date || '-')}</td>
                  <td className="py-1.5 px-3 font-mono">{String(ord.model_code || '-')}</td>
                  <td className="py-1.5 px-3 font-mono">{String(ord.chassis_no || '-')}</td>
                  <td className="py-1.5 px-3 text-right font-mono font-semibold">
                    {Number(ord.net_price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
