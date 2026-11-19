"use client"

import React, { useEffect, useState } from "react"
import { Printer, Search, X } from "lucide-react"
import { printElement } from "@/lib/print-utils"
import {
  Arq110CustomerRow,
  Arq110Tab,
  FKEY_DEFS,
  fmtMoney,
  FrameOption,
  getArApiBase,
} from "./types"

interface CustomerModalProps {
  open: boolean
  companyCode: string
  branchCode: string
  onClose: () => void
  onSelect: (code: string, name: string) => void
}

export function Arq110CustomerModal({ open, companyCode, branchCode, onClose, onSelect }: CustomerModalProps) {
  const [q, setQ] = useState("")
  const [group, setGroup] = useState<"ALL" | "1" | "2">("ALL")
  const [rows, setRows] = useState<Arq110CustomerRow[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const sp = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          customer_group: group,
          search: q,
        })
        const res = await fetch(`${getArApiBase()}/ar/arq110/customers?${sp}`)
        const data = await res.json()
        if (active) setRows(data.items || [])
      } catch {
        if (active) setRows([])
      } finally {
        if (active) setLoading(false)
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, q, group, companyCode, branchCode])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 w-full max-w-3xl max-h-[82vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
          <span className="text-sm font-bold">ค้นหาและเลือกรหัสลูกหนี้</span>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mr-1">ประเภทลูกค้า:</span>
            {(
              [
                { id: "ALL", label: "ทั้งหมด" },
                { id: "1", label: "1 — บุคคลธรรมดา" },
                { id: "2", label: "2 — บริษัท / นิติบุคคล" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGroup(opt.id)}
                className={`h-7 px-2.5 rounded text-xs font-semibold border transition-colors ${
                  group === opt.id
                    ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-8 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <span className="text-xs text-slate-500 shrink-0">{rows.length} รายการ</span>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-2 text-left font-bold">รหัสลูกหนี้</th>
                <th className="px-3 py-2 text-left font-bold">ชื่อลูกหนี้</th>
                <th className="px-3 py-2 text-left font-bold">ประเภท</th>
                <th className="px-3 py-2 text-right font-bold">ยอดค้างชำระ</th>
                <th className="px-3 py-2 text-center font-bold">เลือก</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">กำลังโหลดข้อมูล...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-400">ไม่พบข้อมูลลูกหนี้</td></tr>
              ) : (
                rows.slice(0, 100).map((r) => (
                  <tr
                    key={r.customer_code}
                    onDoubleClick={() => {
                      onSelect(r.customer_code, r.customer_name)
                      onClose()
                    }}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <td className="px-3 py-1.5 font-mono font-semibold text-blue-700">{r.customer_code_fmt}</td>
                    <td className="px-3 py-1.5 text-slate-900 dark:text-slate-100">{r.customer_name}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          r.customer_group === "2"
                            ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                            : r.customer_group === "1"
                            ? "bg-sky-50 text-sky-700 border border-sky-200"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {r.customer_group_label || r.customer_type_name || "-"}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmtMoney(r.open_balance)}</td>
                    <td className="px-3 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(r.customer_code, r.customer_name)
                          onClose()
                        }}
                        className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                      >
                        เลือก
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

interface FrameModalProps {
  open: boolean
  onClose: () => void
  onSelect: (frameNo: string) => void
}

export function Arq110FrameModal({ open, onClose, onSelect }: FrameModalProps) {
  const [q, setQ] = useState("")
  const [rows, setRows] = useState<FrameOption[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`${getArApiBase()}/ar/arq110/styles?search=${encodeURIComponent(q)}`)
        const data = await res.json()
        if (active) setRows(data.items || [])
      } catch {
        if (active) setRows([])
      } finally {
        if (active) setLoading(false)
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, q])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
          <span className="text-sm font-bold">ค้นหาเลขตัวถัง / แบบรถ</span>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-8 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <span className="text-xs text-slate-500 shrink-0">{rows.length} รายการ</span>
        </div>
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-2 text-left font-bold">เลขตัวถัง</th>
                <th className="px-3 py-2 text-left font-bold">แบบรถ / รายละเอียด</th>
                <th className="px-3 py-2 text-left font-bold">ลูกหนี้</th>
                <th className="px-3 py-2 text-center font-bold">เลือก</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="py-8 text-center text-slate-400">กำลังโหลดข้อมูล...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={4} className="py-8 text-center text-slate-400">ไม่พบเลขตัวถัง / แบบรถ</td></tr>
              ) : (
                rows.map((r) => (
                  <tr
                    key={r.frame_no}
                    onDoubleClick={() => {
                      onSelect(r.frame_no)
                      onClose()
                    }}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/70 cursor-pointer"
                  >
                    <td className="px-3 py-1.5 font-mono font-semibold text-blue-700">{r.frame_no}</td>
                    <td className="px-3 py-1.5">{r.style_desc || "-"}</td>
                    <td className="px-3 py-1.5">{r.customer_name || r.customer_code || "-"}</td>
                    <td className="px-3 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(r.frame_no)
                          onClose()
                        }}
                        className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                      >
                        เลือก
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

interface PrintModalProps {
  open: boolean
  activeTab: Arq110Tab | null
  companyLabel: string
  contextLine: string
  headers: string[]
  rows: string[][]
  footerText: string
  onClose: () => void
}

export function Arq110PrintModal({
  open,
  activeTab,
  companyLabel,
  contextLine,
  headers,
  rows,
  footerText,
  onClose,
}: PrintModalProps) {
  if (!open || !activeTab) return null
  const tabTitle = FKEY_DEFS.find((d) => d.key === activeTab)?.label || "รายงานสอบถามข้อมูลลูกหนี้"
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <span className="text-sm font-bold">ตัวอย่างก่อนพิมพ์ — {tabTitle}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => printElement("arq110-print-sheet", tabTitle)}
              className="h-7 px-3 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์เอกสาร
            </button>
            <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-6 bg-slate-100">
          <div id="arq110-print-sheet" className="bg-white p-6 shadow-sm text-slate-900">
            <div className="text-center border-b-2 border-slate-800 pb-2 mb-3">
              <div className="text-base font-bold">{companyLabel}</div>
              <div className="text-sm font-bold mt-0.5">รายงานสอบถามข้อมูลระบบลูกหนี้การค้า — {tabTitle}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">{contextLine}</div>
            </div>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-800">
                  {headers.map((h, i) => (
                    <th key={i} className="px-2 py-1.5 text-left font-bold border-x border-slate-300">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-slate-200">
                    {r.map((cell, ci) => (
                      <td key={ci} className="px-2 py-1 border-x border-slate-200">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {footerText && (
              <div className="mt-3 pt-2 border-t border-slate-800 text-xs font-bold text-right">
                {footerText}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}


export interface Arq110DocOption {
  doc_code: string
  doc_code_abb: string
  doc_code_name: string
  doc_no: string
  doc_date: string
  customer_code: string
  customer_code_fmt: string
  customer_name: string
  amount: number
  balance_amount: number
  ref_info: string
  status: string
}

interface DocumentModalProps {
  open: boolean
  companyCode: string
  branchCode: string
  customerCode: string
  onClose: () => void
  onSelect: (docNo: string, customerCode: string, customerName: string) => void
}

export function Arq110DocumentModal({
  open,
  companyCode,
  branchCode,
  customerCode,
  onClose,
  onSelect,
}: DocumentModalProps) {
  const [q, setQ] = useState("")
  const [rows, setRows] = useState<Arq110DocOption[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const sp = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          customer_code: customerCode,
          search: q,
        })
        const res = await fetch(`${getArApiBase()}/ar/arq110/documents?${sp}`)
        const data = await res.json()
        if (active) setRows(data.items || [])
      } catch {
        if (active) setRows([])
      } finally {
        if (active) setLoading(false)
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, q, companyCode, branchCode, customerCode])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 w-full max-w-4xl max-h-[82vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
          <span className="text-sm font-bold">ค้นหาเลขที่เอกสาร / ใบสั่งขาย / เช็ค</span>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-8 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <span className="text-xs text-slate-500 shrink-0">{rows.length} รายการ</span>
        </div>
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-2 text-left font-bold">ประเภท</th>
                <th className="px-3 py-2 text-left font-bold">เลขที่เอกสาร</th>
                <th className="px-3 py-2 text-left font-bold">วันที่</th>
                <th className="px-3 py-2 text-left font-bold">ลูกหนี้</th>
                <th className="px-3 py-2 text-left font-bold">เช็ค / ตัวถัง</th>
                <th className="px-3 py-2 text-right font-bold">จำนวนเงิน</th>
                <th className="px-3 py-2 text-center font-bold">เลือก</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">กำลังโหลดข้อมูล...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">ไม่พบเอกสารตามเงื่อนไขที่ระบุ</td></tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={`${r.doc_code}-${r.doc_no}-${r.customer_code}-${idx}`}
                    onDoubleClick={() => {
                      onSelect(r.doc_no, r.customer_code, r.customer_name)
                      onClose()
                    }}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <td className="px-3 py-1.5 text-slate-700">{r.doc_code_name}</td>
                    <td className="px-3 py-1.5 font-mono font-semibold text-blue-700">{r.doc_no}</td>
                    <td className="px-3 py-1.5 font-mono">{r.doc_date}</td>
                    <td className="px-3 py-1.5 max-w-[220px] truncate">
                      <span className="font-mono text-slate-500 mr-1">{r.customer_code_fmt}</span>
                      {r.customer_name}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-slate-600">{r.ref_info || "-"}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmtMoney(r.amount)}</td>
                    <td className="px-3 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(r.doc_no, r.customer_code, r.customer_name)
                          onClose()
                        }}
                        className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                      >
                        เลือก
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
