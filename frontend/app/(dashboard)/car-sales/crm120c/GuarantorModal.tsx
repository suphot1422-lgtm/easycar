'use client'

import React from 'react'
import { Loader2, Save, Sparkles } from 'lucide-react'
import {
  AgeYMD,
  CarIdCardItem,
  FIELD_CLS,
  GuarantorFormState,
  INPUT_CLS,
  LABEL_CLS,
  LOCKED_CLS,
  MasterLookups,
  SELECT_CLS,
} from './types'
import { GuarantorTabGeneral } from './GuarantorTabGeneral'
import { GuarantorTabFamily, GuarantorTabWork } from './GuarantorTabFamilyWork'
import { GuarantorTabAddress, GuarantorTabCards, GuarantorTabRef } from './GuarantorTabCardsAddressRef'

interface GuarantorModalProps {
  isOpen: boolean
  isEditMode: boolean
  activeTab: 1 | 2 | 3 | 4 | 5 | 6
  setActiveTab: (t: 1 | 2 | 3 | 4 | 5 | 6) => void
  form: GuarantorFormState
  setForm: React.Dispatch<React.SetStateAction<GuarantorFormState>>
  lookups: MasterLookups
  saving: boolean
  generatingCode: boolean
  guarAge: AgeYMD
  spouseAge: AgeYMD
  workTenure: AgeYMD
  onGenerateCode: () => void
  onSave: (e?: React.FormEvent) => void
  onClose: () => void
  onAddCard: () => void
  onRemoveCard: (idx: number) => void
  onUpdateCard: (idx: number, field: keyof CarIdCardItem, value: string) => void
  onCopyRegToCurrent: () => void
  onCopyCurrentToDoc: () => void
  onEnterKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void
}

export function GuarantorModal({
  isOpen,
  isEditMode,
  activeTab,
  setActiveTab,
  form,
  setForm,
  lookups,
  saving,
  generatingCode,
  guarAge,
  spouseAge,
  workTenure,
  onGenerateCode,
  onSave,
  onClose,
  onAddCard,
  onRemoveCard,
  onUpdateCard,
  onCopyRegToCurrent,
  onCopyCurrentToDoc,
  onEnterKeyDown,
}: GuarantorModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 w-full max-w-5xl rounded-lg shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden text-xs">
        {/* Modal Header */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isEditMode
                  ? `แก้ไขประวัติผู้ค้ำประกัน: ${form.guarantor_code} ${form.first_name} ${form.last_name}`
                  : 'เพิ่มประวัติผู้ค้ำประกันใหม่'}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isEditMode
                    ? 'bg-amber-50 text-amber-700 border-amber-300'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                }`}
              >
                {isEditMode ? 'โหมดแก้ไขข้อมูล' : 'โหมดเพิ่มข้อมูล'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">สถานะ:</span>
              <div className="flex items-center bg-white dark:bg-slate-900 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, status: 'A' })}
                  className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs transition-colors cursor-pointer ${
                    form.status === 'A' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  ปกติ
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, status: 'I' })}
                  className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs transition-colors cursor-pointer ${
                    form.status === 'I' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          </div>

          <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center gap-1 overflow-hidden">
            {[
              { id: 1, label: '1. ข้อมูลทั่วไป/ที่อยู่' },
              { id: 2, label: '2. ครอบครัว' },
              { id: 3, label: '3. การงาน/รายได้' },
              { id: 4, label: `4. บัตรประจำตัว (${form.id_cards.length})` },
              { id: 5, label: '5. ที่พักอาศัย/ส่งเอกสาร' },
              { id: 6, label: '6. รถที่ใช้/บุคคลอ้างอิง' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as 1 | 2 | 3 | 4 | 5 | 6)}
                className={`h-7 px-2.5 text-[11px] font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact 2-Row Inline Horizontal Identity Strip */}
        <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className={`md:col-span-4 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>บริษัท:</label>
              <select
                value={form.company_code}
                disabled={isEditMode}
                onChange={(e) => setForm({ ...form, company_code: e.target.value })}
                className={`${SELECT_CLS} ${isEditMode ? LOCKED_CLS : 'font-semibold'}`}
              >
                {lookups.CM.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={`md:col-span-3 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>สาขา:</label>
              <select
                value={form.branch_code}
                disabled={isEditMode}
                onChange={(e) => setForm({ ...form, branch_code: e.target.value })}
                className={`${SELECT_CLS} ${isEditMode ? LOCKED_CLS : 'font-semibold'}`}
              >
                {lookups.BN.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={`md:col-span-3 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>ประเภท:</label>
              <div className="flex-1 min-w-0 grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
                <button
                  type="button"
                  disabled={isEditMode}
                  onClick={() => setForm({ ...form, guarantor_type: '1', prefix: '1' })}
                  className={`text-[10.5px] font-semibold rounded-xs transition-all cursor-pointer ${
                    form.guarantor_type === '1' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  1 — บุคคล
                </button>
                <button
                  type="button"
                  disabled={isEditMode}
                  onClick={() => setForm({ ...form, guarantor_type: '2', prefix: '4' })}
                  className={`text-[10.5px] font-semibold rounded-xs transition-all cursor-pointer ${
                    form.guarantor_type === '2' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  2 — นิติบุคคล
                </button>
              </div>
            </div>

            <div className={`md:col-span-2 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>รหัส:</label>
              <div className="flex-1 min-w-0 flex items-center gap-1">
                <input
                  type="text"
                  disabled={isEditMode}
                  maxLength={6}
                  value={form.guarantor_code}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setForm({ ...form, guarantor_code: e.target.value.replace(/\D/g, '') })}
                  className={`${INPUT_CLS} font-mono ${isEditMode ? LOCKED_CLS : 'font-semibold'}`}
                />
                {!isEditMode && (
                  <button
                    type="button"
                    onClick={onGenerateCode}
                    disabled={generatingCode}
                    className="h-7 px-1.5 rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-semibold flex items-center gap-0.5 shrink-0 cursor-pointer"
                    title="สร้างรหัสผู้ค้ำประกันอัตโนมัติ (F4)"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>F4</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className={`md:col-span-3 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>คำนำหน้า:</label>
              <select
                value={form.prefix}
                onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                className={SELECT_CLS}
              >
                {lookups.PE.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={`md:col-span-5 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>{form.guarantor_type === '1' ? 'ชื่อ *:' : 'ชื่อนิติบุคคล *:'}</label>
              <input
                type="text"
                required
                maxLength={form.guarantor_type === '1' ? 15 : 50}
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className={`md:col-span-4 ${FIELD_CLS}`}>
              <label className={LABEL_CLS}>{form.guarantor_type === '1' ? 'นามสกุล:' : 'ชื่อภาษาอื่น/สาขา:'}</label>
              <input
                type="text"
                maxLength={25}
                value={form.guarantor_type === '1' ? form.last_name : form.guarantor_name_eng}
                onChange={(e) =>
                  form.guarantor_type === '1'
                    ? setForm({ ...form, last_name: e.target.value })
                    : setForm({ ...form, guarantor_name_eng: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>

        {/* Form Body & Footer */}
        <form onSubmit={onSave} onKeyDown={onEnterKeyDown} className="p-3 bg-slate-50/60 dark:bg-slate-900/40">
          {activeTab === 1 && <GuarantorTabGeneral form={form} setForm={setForm} lookups={lookups} guarAge={guarAge} />}
          {activeTab === 2 && <GuarantorTabFamily form={form} setForm={setForm} spouseAge={spouseAge} />}
          {activeTab === 3 && <GuarantorTabWork form={form} setForm={setForm} lookups={lookups} workTenure={workTenure} />}
          {activeTab === 4 && (
            <GuarantorTabCards form={form} lookups={lookups} onAdd={onAddCard} onRemove={onRemoveCard} onUpdate={onUpdateCard} />
          )}
          {activeTab === 5 && (
            <GuarantorTabAddress
              form={form}
              setForm={setForm}
              copyRegToCurrent={onCopyRegToCurrent}
              copyCurrentToDoc={onCopyCurrentToDoc}
            />
          )}
          {activeTab === 6 && <GuarantorTabRef form={form} setForm={setForm} lookups={lookups} />}

          <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="text-[11px] text-slate-500">กรอกข้อมูลผู้ค้ำประกันให้ครบถ้วนแล้วกดบันทึก</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-7 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก (Esc)
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-7 px-3.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>บันทึกข้อมูล (Enter)</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
