"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, ArrowLeft, CheckCircle2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  AdvanceVoucherDetail,
  EligibleVehicleRow,
  fmtMoney,
  getTodayDmy,
  Rgm210Options,
} from "./types"

interface Props {
  options: Rgm210Options
  editDetail: AdvanceVoucherDetail | null
  onCancel: () => void
  onSaved: (msg: string) => void
}

interface DraftAmounts {
  reg: string
  oth: string
}

const rowKey = (r: { ref_dcd: string; ref_ord: number; ref_seq: number }) =>
  `${r.ref_dcd}-${r.ref_ord}-${r.ref_seq}`

export function Rgm210EntryView({ options, editDetail, onCancel, onSaved }: Props) {
  const [companyCode, setCompanyCode] = useState(editDetail?.company_code || "88")
  const [branchCode, setBranchCode] = useState(editDetail?.branch_code || "00")
  const [department, setDepartment] = useState("01")
  const [regType, setRegType] = useState(editDetail?.reg_type || "1")
  const [place, setPlace] = useState("1")
  const [asDate, setAsDate] = useState(editDetail?.doc_date || getTodayDmy())
  const [previewDocNo, setPreviewDocNo] = useState(editDetail?.doc_no_fmt || "")

  const [eligible, setEligible] = useState<EligibleVehicleRow[]>([])
  const [selectedMap, setSelectedMap] = useState<Record<string, DraftAmounts>>(() => {
    if (!editDetail) return {}
    const init: Record<string, DraftAmounts> = {}
    editDetail.items.forEach((it) => {
      init[rowKey(it)] = { reg: String(it.reg_amt), oth: String(it.oth_amt) }
    })
    return init
  })
  const [searchVeh, setSearchVeh] = useState("")
  const [loadingVeh, setLoadingVeh] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")

  useEffect(() => {
    if (editDetail) return
    const parts = asDate.split("/")
    if (parts.length !== 3) return
    const mm = parseInt(parts[1], 10)
    const yy = parseInt(parts[2], 10)
    if (!mm || !yy) return
    fetch(`/api/v1/registration/rgm210c/preview-no?yy=${yy}&company_code=${companyCode}&branch_code=${branchCode}&month=${mm}`)
      .then((r) => r.json())
      .then((d) => { if (d.doc_no_fmt) setPreviewDocNo(d.doc_no_fmt) })
      .catch(() => {})
  }, [editDetail, companyCode, branchCode, asDate])

  const loadEligible = useCallback(async () => {
    setLoadingVeh(true)
    try {
      const sp = new URLSearchParams({ branch_code: branchCode, reg_type: regType })
      if (searchVeh.trim()) sp.set("search", searchVeh.trim())
      const res = await fetch(`/api/v1/registration/rgm210c/eligible?${sp.toString()}`)
      const data = await res.json()
      const fetched: EligibleVehicleRow[] = data.items || []
      if (editDetail && editDetail.reg_type === regType && editDetail.branch_code === branchCode) {
        const seen = new Set(fetched.map(rowKey))
        const existingExtras: EligibleVehicleRow[] = editDetail.items
          .filter((it) => !seen.has(rowKey(it)))
          .map((it) => ({
            ref_year: it.ref_year,
            ref_cmp: "99",
            ref_brn: editDetail.branch_code,
            ref_dcd: it.ref_dcd,
            ref_ord: it.ref_ord,
            ref_seq: it.ref_seq,
            ref_date: it.ref_date,
            order_ref: `${String(it.ref_year).padStart(2, "0")}-${String(it.ref_ord).padStart(6, "0")}`,
            engine_no: it.engine_no,
            chassis_no: it.chassis_no,
            customer_code: it.customer_code,
            customer_name: it.customer_name,
            model_code: "",
            model_name: it.model_name,
            std_reg_amt: it.std_reg_amt,
            std_oth_amt: it.std_oth_amt,
            std_total: it.std_reg_amt + it.std_oth_amt,
            actual_amt: it.actual_amt,
            reg_amt: it.reg_amt,
            oth_amt: it.oth_amt,
          }))
        setEligible([...existingExtras, ...fetched])
      } else {
        setEligible(fetched)
      }
    } catch {
      setEligible([])
    } finally {
      setLoadingVeh(false)
    }
  }, [branchCode, regType, searchVeh, editDetail])

  useEffect(() => {
    loadEligible()
  }, [loadEligible])

  const toggleRow = (row: EligibleVehicleRow) => {
    const k = rowKey(row)
    setSelectedMap((prev) => {
      if (prev[k]) {
        const next = { ...prev }
        delete next[k]
        return next
      }
      return { ...prev, [k]: { reg: String(row.reg_amt), oth: String(row.oth_amt) } }
    })
  }

  const totals = useMemo(() => {
    let reg = 0
    let oth = 0
    let act = 0
    let count = 0
    eligible.forEach((row) => {
      const sel = selectedMap[rowKey(row)]
      if (!sel) return
      count += 1
      reg += parseFloat(sel.reg) || 0
      oth += parseFloat(sel.oth) || 0
      act += row.actual_amt || 0
    })
    const grand = reg + oth
    return { count, reg, oth, grand, act, diff: grand - act }
  }, [eligible, selectedMap])

  const handleSave = async () => {
    setFormError("")
    const items = eligible
      .filter((row) => Boolean(selectedMap[rowKey(row)]))
      .map((row) => {
        const sel = selectedMap[rowKey(row)]
        return {
          ref_year: row.ref_year,
          ref_cmp: row.ref_cmp,
          ref_brn: row.ref_brn,
          ref_dcd: row.ref_dcd,
          ref_ord: row.ref_ord,
          ref_seq: row.ref_seq,
          ref_date: row.ref_date,
          customer_code: row.customer_code,
          engine_no: row.engine_no,
          chassis_no: row.chassis_no,
          std_reg_amt: row.std_reg_amt,
          std_oth_amt: row.std_oth_amt,
          reg_amt: parseFloat(sel.reg) || 0,
          oth_amt: parseFloat(sel.oth) || 0,
          actual_amt: row.actual_amt,
        }
      })
    if (items.length === 0) {
      return setFormError("กรุณาเลือกรถอย่างน้อย 1 คันเพื่อสร้างใบเบิกเงินทดรองจ่าย")
    }
    setSaving(true)
    try {
      const res = await fetch("/api/v1/registration/rgm210c/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_edit: Boolean(editDetail),
          doc_no: editDetail?.doc_no || null,
          company_code: companyCode,
          branch_code: branchCode,
          department,
          reg_type: regType,
          place,
          as_date: asDate,
          items,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกใบเบิกเงินทดรองจ่ายได้")
        setSaving(false)
        return
      }
      onSaved(data.message || "บันทึกใบเบิกเงินทดรองจ่ายเรียบร้อยแล้ว")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setSaving(false)
    }
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        <div className="border-b border-slate-200 pb-2.5">
          <h1 className="text-base font-bold text-slate-900">
            {editDetail ? `แก้ไขใบเบิกเงินทดรองจ่ายเลขที่ ${editDetail.doc_no_fmt}` : "สร้างใบเบิกเงินทดรองจ่ายใหม่"}
          </h1>
          <p className="text-xs text-slate-500">เลขที่ใบเบิกประมาณการ: {previewDocNo || "-"} · วันปิดงวด: {options.lock_date || "-"}</p>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center text-xs">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
            <select disabled={Boolean(editDetail)} value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</label>
            <select disabled={Boolean(editDetail)} value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.branches.filter((b) => b.company_code === "99").map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">แผนก</label>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภท</label>
            <select disabled={Boolean(editDetail)} value={regType} onChange={(e) => { setRegType(e.target.value); setSelectedMap({}) }} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.reg_types.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานที่</label>
            <select value={place} onChange={(e) => setPlace(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.places.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เบิก *</label>
            <div className="flex-1 min-w-0"><AS400DatePicker value={asDate} onChange={setAsDate} disabled={Boolean(editDetail)} className="w-full h-7" /></div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800">เลือกรายการรถที่ต้องการเบิกเงินทดรอง ({eligible.length} คัน)</h3>
            <div className="flex items-center gap-2">
              <Input value={searchVeh} onChange={(e) => setSearchVeh(e.target.value)} placeholder="ค้นหาเลขใบคำขอ คัสซี ลูกค้า..." className="h-7 text-xs w-64" />
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={loadEligible}><Search className="w-3.5 h-3.5 mr-1" /> ค้นหา</Button>
            </div>
          </div>

        <div className="border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="px-2 py-2 text-center w-10">เลือก</th>
                <th className="px-3 py-2 text-left">ใบคำขอ / รุ่นรถ</th>
                <th className="px-3 py-2 text-left">เลขเครื่อง / คัสซี</th>
                <th className="px-3 py-2 text-left">ลูกค้า</th>
                <th className="px-3 py-2 text-right">ยอดตั้ง/รับจริง</th>
                <th className="px-3 py-2 text-right w-32">ค่าทะเบียนเบิก</th>
                <th className="px-3 py-2 text-right w-32">ค่าอื่นๆ เบิก</th>
                <th className="px-3 py-2 text-right">รวมเบิก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingVeh ? (
                <tr><td colSpan={8} className="text-center py-6 text-slate-400">กำลังโหลดรายการรถ...</td></tr>
              ) : eligible.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-6 text-slate-400">ไม่พบรายการรถค้างเบิกในสาขานี้</td></tr>
              ) : eligible.map((row) => {
                const k = rowKey(row)
                const sel = selectedMap[k]
                const regVal = sel ? parseFloat(sel.reg) || 0 : row.reg_amt
                const othVal = sel ? parseFloat(sel.oth) || 0 : row.oth_amt
                return (
                  <tr key={k} className={sel ? "bg-emerald-50/50" : ""}>
                    <td className="px-2 py-2 text-center">
                      <input type="checkbox" checked={Boolean(sel)} onChange={() => toggleRow(row)} className="w-4 h-4 accent-emerald-600" />
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono font-semibold">{row.order_ref}</div>
                      <div className="text-slate-500">{row.model_name}</div>
                    </td>
                    <td className="px-3 py-2 font-mono">
                      <div>{row.chassis_no}</div>
                      <div className="text-slate-500">{row.engine_no}</div>
                    </td>
                    <td className="px-3 py-2">{row.customer_name}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(row.actual_amt)}</td>
                    <td className="px-3 py-2">
                      <AS400AmountInput
                        disabled={!sel}
                        value={parseFloat(sel ? sel.reg : String(row.reg_amt)) || 0}
                        onChange={(val) => setSelectedMap((p) => ({ ...p, [k]: { ...p[k], reg: String(val) } }))}
                        className="h-7 text-xs text-right"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <AS400AmountInput
                        disabled={!sel}
                        value={parseFloat(sel ? sel.oth : String(row.oth_amt)) || 0}
                        onChange={(val) => setSelectedMap((p) => ({ ...p, [k]: { ...p[k], oth: String(val) } }))}
                        className="h-7 text-xs text-right"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700">{fmtMoney(regVal + othVal)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        </div>

      </div>
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-4">
          <span>ที่เลือก: <strong>{totals.count} คัน</strong></span>
          <span>ค่าทะเบียนรวม: <strong>{fmtMoney(totals.reg)}</strong></span>
          <span>ค่าอื่นๆ รวม: <strong>{fmtMoney(totals.oth)}</strong></span>
          <span>รวมขอเบิก: <strong className="text-emerald-700">{fmtMoney(totals.grand)} บาท</strong></span>
          <span>ผลต่าง: <strong className={Math.abs(totals.diff) > 0 ? "text-amber-700" : ""}>{fmtMoney(totals.diff)}</strong></span>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onCancel}>
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> ย้อนกลับรายการ
          </Button>
          <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSave} disabled={saving || totals.count === 0}>
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {saving ? "กำลังบันทึก..." : editDetail ? "บันทึกการแก้ไข" : "บันทึกใบเบิก"}
          </Button>
        </div>
      </div>
    </div>
  )
}
