"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Search } from "lucide-react"

interface LookupItem {
  code: string
  name: string
  tax_id?: string
  addr1?: string
}

interface Mrm110EditModalProps {
  open: boolean
  tab: "vendors" | "customers"
  isEdit: boolean
  initialType: "P" | "S"
  initialMiraiCode: string
  initialObssCode: string
  initialObssName: string
  initialStatus: string
  onClose: () => void
  onSaved: () => void
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

export function Mrm110EditModal({
  open,
  tab,
  isEdit,
  initialType,
  initialMiraiCode,
  initialObssCode,
  initialObssName,
  initialStatus,
  onClose,
  onSaved,
}: Mrm110EditModalProps) {
  const [mappingType, setMappingType] = useState<"P" | "S">(initialType)
  const [miraiCode, setMiraiCode] = useState(initialMiraiCode)
  const [obssCode, setObssCode] = useState(initialObssCode)
  const [obssName, setObssName] = useState(initialObssName)
  const [status, setStatus] = useState(initialStatus || "A")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupQuery, setLookupQuery] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])

  useEffect(() => {
    if (!open) return
    setMappingType(initialType)
    setMiraiCode(initialMiraiCode)
    setObssCode(initialObssCode)
    setObssName(initialObssName)
    setStatus(initialStatus || "A")
    setFormError(null)
  }, [open, initialType, initialMiraiCode, initialObssCode, initialObssName, initialStatus])

  useEffect(() => {
    if (!lookupOpen) return
    const endpoint = tab === "vendors" ? "/api/v1/service-center/mrm110/obss-vendors" : "/api/v1/service-center/mrm110/obss-customers"
    const t = setTimeout(() => {
      fetch(`${API_BASE}${endpoint}?search=${encodeURIComponent(lookupQuery)}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setLookupItems(Array.isArray(d.items) ? d.items : []))
        .catch(() => setLookupItems([]))
    }, 150)
    return () => clearTimeout(t)
  }, [lookupOpen, lookupQuery, tab])

  if (!open) return null

  const partyLabel = tab === "vendors" ? "เจ้าหนี้" : "ลูกหนี้"

  const handleSave = async () => {
    setFormError(null)
    if (!miraiCode.trim()) {
      setFormError(`กรุณาระบุรหัส${partyLabel}ต้นทาง`)
      return
    }
    if (!obssCode.trim()) {
      setFormError(`กรุณาระบุรหัส${partyLabel}ในระบบบัญชี`)
      return
    }
    setSaving(true)
    try {
      const endpoint = tab === "vendors" ? "/api/v1/service-center/mrm110/vendors" : "/api/v1/service-center/mrm110/customers"
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mapping_type: mappingType,
          mirai_code: miraiCode.trim(),
          obss_code: obssCode.trim(),
          status,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "บันทึกข้อมูลไม่สำเร็จ")
      onSaved()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-lg overflow-hidden text-xs">
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isEdit ? `แก้ไขการโอนย้ายรหัส${partyLabel}` : `เพิ่มการโอนย้ายรหัส${partyLabel}`}
            </h2>
            <div className="flex items-center bg-white dark:bg-slate-900 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
              <button
                type="button"
                onClick={() => setStatus("A")}
                className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${
                  status === "A" ? "bg-emerald-600 text-white" : "text-slate-600"
                }`}
              >
                ปกติ
              </button>
              <button
                type="button"
                onClick={() => setStatus("I")}
                className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${
                  status === "I" ? "bg-rose-600 text-white" : "text-slate-600"
                }`}
              >
                ยกเลิก
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">ประเภทงาน</label>
              <select
                disabled={isEdit}
                value={mappingType}
                onChange={(e) => setMappingType(e.target.value as "P" | "S")}
                className="h-7 w-full px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100"
              >
                <option value="P">อะไหล่</option>
                <option value="S">บริการ</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                รหัส{partyLabel}ต้นทาง (ระบบศูนย์บริการ) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                disabled={isEdit}
                value={miraiCode}
                onChange={(e) => setMiraiCode(e.target.value)}
                maxLength={tab === "vendors" ? 10 : 14}
                placeholder={`ระบุรหัส${partyLabel}ต้นทาง`}
                className="h-7 w-full px-2 rounded border border-slate-300 font-mono text-xs disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                รหัส{partyLabel}ในระบบบัญชี <span className="text-rose-600">*</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={obssCode}
                  onChange={(e) => setObssCode(e.target.value)}
                  maxLength={tab === "vendors" ? 5 : 7}
                  placeholder={`รหัส${partyLabel}ในระบบบัญชี`}
                  className="h-7 w-32 px-2 rounded border border-slate-300 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    setLookupQuery("")
                    setLookupOpen(true)
                  }}
                  className="h-7 px-2.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>ค้นหา (F4)</span>
                </button>
                <span className="flex-1 text-slate-700 truncate font-medium">{obssName || "-"}</span>
              </div>
            </div>

            {formError && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-7 px-3 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              ยกเลิก (F12)
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="h-7 px-4 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
            </button>
          </div>
        </div>
      </div>

      {lookupOpen && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">ค้นหาทะเบียน{partyLabel}ในระบบบัญชี</h3>
              <input
                type="text"
                autoFocus
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder={`ค้นหารหัสหรือชื่อ${partyLabel}...`}
                className="h-7 w-64 px-2 rounded border border-slate-300 text-xs"
              />
            </div>
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 border-b border-slate-200">
                  <tr>
                    <th className="py-1.5 px-3 text-left w-28">รหัส</th>
                    <th className="py-1.5 px-3 text-left">ชื่อ{partyLabel}</th>
                    <th className="py-1.5 px-3 text-center w-20">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lookupItems.map((it) => (
                    <tr
                      key={it.code}
                      onClick={() => {
                        setObssCode(it.code)
                        setObssName(it.name)
                        setLookupOpen(false)
                      }}
                      className="hover:bg-blue-50/50 cursor-pointer"
                    >
                      <td className="py-1.5 px-3 font-mono font-bold text-red-700">{it.code}</td>
                      <td className="py-1.5 px-3">{it.name}</td>
                      <td className="py-1.5 px-3 text-center">
                        <button
                          type="button"
                          className="h-6 px-2 rounded bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          เลือก
                        </button>
                      </td>
                    </tr>
                  ))}
                  {lookupItems.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-400">
                        ไม่พบข้อมูล
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setLookupOpen(false)}
                className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                ปิด (Esc)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
