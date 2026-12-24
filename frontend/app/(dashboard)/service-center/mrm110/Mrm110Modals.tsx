"use client"

import React, { useCallback, useEffect, useState } from "react"
import { AlertCircle } from "lucide-react"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"

interface LookupItem {
  code: string
  name: string
  addr1?: string
  addr2?: string
  customer_type?: string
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
  onSaved: (savedKey: string) => void
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const ERR_CLS = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700 dark:!bg-rose-950/40 dark:!border-rose-700 dark:text-rose-200"
const LOCKED_PK_CLS = "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor] disabled:bg-slate-100 dark:disabled:bg-slate-800"

function fmtCustCode(code: string, isCustomer: boolean): string {
  const c = (code || "").trim()
  if (isCustomer && c.length === 7 && (c.startsWith("1") || c.startsWith("2"))) {
    return `${c[0]}-${c.slice(1)}`
  }
  return c
}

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
  const [errField, setErrField] = useState<"" | "mirai" | "obss">("")

  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupQuery, setLookupQuery] = useState("")
  const [custTypeFilter, setCustTypeFilter] = useState<"ALL" | "1" | "2">("ALL")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])

  const isCustomer = tab === "customers"
  const partyLabel = isCustomer ? "ลูกหนี้" : "เจ้าหนี้"
  const lookupEndpoint = isCustomer
    ? "/api/v1/service-center/mrm110/obss-customers"
    : "/api/v1/service-center/mrm110/obss-vendors"

  useEffect(() => {
    if (!open) return
    setMappingType(initialType)
    setMiraiCode(initialMiraiCode)
    setObssCode(initialObssCode)
    setObssName(initialObssName)
    setStatus(initialStatus || "A")
    setFormError(null)
    setErrField("")
    setLookupOpen(false)
  }, [open, initialType, initialMiraiCode, initialObssCode, initialObssName, initialStatus])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        if (lookupOpen) setLookupOpen(false)
        else onClose()
      } else if (e.key === "F12") {
        e.preventDefault()
        e.stopPropagation()
        if (lookupOpen) setLookupOpen(false)
        else onClose()
      } else if (e.key === "F4" && !lookupOpen) {
        e.preventDefault()
        setLookupQuery("")
        setCustTypeFilter("ALL")
        setLookupOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, lookupOpen, onClose])

  useEffect(() => {
    if (!lookupOpen) return
    const t = setTimeout(() => {
      const qs = new URLSearchParams()
      if (lookupQuery.trim()) qs.set("search", lookupQuery.trim())
      if (isCustomer && custTypeFilter !== "ALL") qs.set("customer_type", custTypeFilter)
      fetch(`${API_BASE}${lookupEndpoint}?${qs.toString()}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setLookupItems(Array.isArray(d.items) ? d.items : []))
        .catch(() => setLookupItems([]))
    }, 150)
    return () => clearTimeout(t)
  }, [lookupOpen, lookupQuery, custTypeFilter, isCustomer, lookupEndpoint])

  const fetchLiveOptions = useCallback(
    async (query: string): Promise<AS400LiveSearchOption<LookupItem>[]> => {
      const qs = new URLSearchParams({ search: query })
      const res = await fetch(`${API_BASE}${lookupEndpoint}?${qs.toString()}`)
      if (!res.ok) return []
      const data = await res.json()
      const arr: LookupItem[] = Array.isArray(data.items) ? data.items : []
      return arr.map((it) => ({
        key: it.code,
        code: fmtCustCode(it.code, isCustomer),
        label: it.name,
        sublabel: it.addr1 || "",
        raw: it,
      }))
    },
    [lookupEndpoint, isCustomer],
  )

  const handleBlurLookup = useCallback(async () => {
    const code = obssCode.trim()
    if (!code) {
      setObssName("")
      return
    }
    try {
      const res = await fetch(`${API_BASE}${lookupEndpoint}?search=${encodeURIComponent(code)}`)
      if (!res.ok) return
      const data = await res.json()
      const hit = (Array.isArray(data.items) ? data.items : []).find(
        (x: LookupItem) => x.code.toUpperCase() === code.toUpperCase(),
      )
      if (hit) setObssName(hit.name)
    } catch {}
  }, [obssCode, lookupEndpoint])

  if (!open) return null

  const handleSave = async () => {
    setFormError(null)
    setErrField("")
    if (!miraiCode.trim()) {
      setFormError(`กรุณาระบุรหัส${partyLabel}ต้นทาง`)
      setErrField("mirai")
      return
    }
    if (!obssCode.trim()) {
      setFormError(`กรุณาระบุรหัส${partyLabel}ในระบบบัญชี`)
      setErrField("obss")
      return
    }
    setSaving(true)
    try {
      const endpoint = isCustomer ? "/api/v1/service-center/mrm110/customers" : "/api/v1/service-center/mrm110/vendors"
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
      onSaved(`${mappingType}-${miraiCode.trim()}`)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
        <div
          role="dialog"
          aria-modal="true"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-xl overflow-hidden text-xs"
        >
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEdit ? `แก้ไขการโอนย้ายรหัส${partyLabel}` : `เพิ่มการโอนย้ายรหัส${partyLabel}`}
            </h2>
            <div className="flex items-center bg-white dark:bg-slate-900 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7">
              <button
                type="button"
                onClick={() => setStatus("A")}
                className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${
                  status === "A" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                ปกติ
              </button>
              <button
                type="button"
                onClick={() => setStatus("I")}
                className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${
                  status === "I" ? "bg-rose-600 text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                ยกเลิก
              </button>
            </div>
          </div>

          <div className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap w-20 text-right">
                  ประเภทงาน
                </label>
                <select
                  disabled={isEdit}
                  value={mappingType}
                  onChange={(e) => setMappingType(e.target.value as "P" | "S")}
                  className={`h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 ${
                    isEdit ? LOCKED_PK_CLS : ""
                  }`}
                >
                  <option value="P">อะไหล่</option>
                  <option value="S">บริการ</option>
                </select>
              </div>

              <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                  รหัส{partyLabel}ต้นทาง <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  disabled={isEdit}
                  value={miraiCode}
                  onChange={(e) => {
                    setMiraiCode(e.target.value.toUpperCase())
                    if (errField === "mirai") setErrField("")
                  }}
                  maxLength={isCustomer ? 14 : 10}
                  className={`h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 ${
                    isEdit ? LOCKED_PK_CLS : errField === "mirai" ? ERR_CLS : ""
                  }`}
                />
              </div>

              <div className="md:col-span-5 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap w-20 text-right">
                  รหัสบัญชี <span className="text-rose-600">*</span>
                </label>
                <AS400LiveSearchInput<LookupItem>
                  value={obssCode}
                  onChange={(val) => {
                    setObssCode(val)
                    setObssName("")
                    if (errField === "obss") setErrField("")
                  }}
                  onSelect={(opt) => {
                    setObssCode(opt.raw.code)
                    setObssName(opt.raw.name)
                    setErrField("")
                  }}
                  fetchOptions={fetchLiveOptions}
                  onBlurCustom={handleBlurLookup}
                  onOpenLookup={() => {
                    setLookupQuery("")
                    setCustTypeFilter("ALL")
                    setLookupOpen(true)
                  }}
                  maxLength={isCustomer ? 7 : 5}
                  uppercase
                  wrapperClassName="flex-1 min-w-0"
                  inputClassName={`h-7 font-mono ${errField === "obss" ? ERR_CLS : ""}`}
                />
              </div>

              <div className="md:col-span-7 flex items-center gap-2 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                  ชื่อในระบบบัญชี
                </label>
                <input
                  type="text"
                  readOnly
                  value={obssName}
                  className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 truncate"
                />
              </div>
            </div>

            {formError && (
              <div className="mt-3 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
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
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden text-xs"
          >
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  ค้นหาทะเบียน{partyLabel}ในระบบบัญชี
                </h3>
                <input
                  type="text"
                  autoFocus
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  className="h-7 w-64 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              {isCustomer && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ประเภทลูกค้า:</span>
                  {([
                    ["ALL", "ทั้งหมด"],
                    ["1", "1 — บุคคลธรรมดา"],
                    ["2", "2 — บริษัท / นิติบุคคล"],
                  ] as const).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCustTypeFilter(val)}
                      className={`h-6 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        custTypeFilter === val
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="py-1.5 px-3 text-left w-28">รหัส</th>
                    <th className="py-1.5 px-3 text-left">ชื่อ{partyLabel}</th>
                    <th className="py-1.5 px-3 text-left">ที่อยู่</th>
                    <th className="py-1.5 px-3 text-center w-16">เลือก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lookupItems.map((it) => (
                    <tr
                      key={it.code}
                      onClick={() => {
                        setObssCode(it.code)
                        setObssName(it.name)
                        setErrField("")
                        setLookupOpen(false)
                      }}
                      className="hover:bg-blue-50/50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <td className="py-1.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">
                        {fmtCustCode(it.code, isCustomer)}
                      </td>
                      <td className="py-1.5 px-3 text-slate-900 dark:text-slate-100">{it.name}</td>
                      <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400 truncate max-w-[200px]">{it.addr1 || "-"}</td>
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
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        ไม่พบข้อมูล
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-end">
              <button
                type="button"
                onClick={() => setLookupOpen(false)}
                className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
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
