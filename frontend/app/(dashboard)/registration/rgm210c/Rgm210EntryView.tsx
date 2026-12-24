"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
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
  const [department, setDepartment] = useState(editDetail?.department || "01")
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
  const [dateError, setDateError] = useState(false)

  const branchChoices = useMemo(() => {
    const exact = options.branches.filter((b) => b.company_code === companyCode)
    return exact.length > 0 ? exact : options.branches.filter((b) => b.company_code === "99")
  }, [options.branches, companyCode])

  useEffect(() => {
    if (editDetail) return
    const parts = asDate.split("/")
    if (parts.length !== 3) return
    const mm = parseInt(parts[1], 10)
    const yy = parseInt(parts[2], 10)
    if (!mm || !yy) return
    fetch(`/api/v1/registration/rgm210c/preview-no?yy=${yy}&company_code=${companyCode}&branch_code=${branchCode}&month=${mm}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.doc_no_fmt) setPreviewDocNo(d.doc_no_fmt) })
      .catch(() => {})
  }, [editDetail, companyCode, branchCode, asDate])

  const loadEligible = useCallback(async () => {
    setLoadingVeh(true)
    try {
      const sp = new URLSearchParams({ branch_code: branchCode, reg_type: regType })
      if (searchVeh.trim()) sp.set("search", searchVeh.trim())
      const res = await fetch(`/api/v1/registration/rgm210c/eligible?${sp.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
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
            ref_date_num: it.ref_date_num || 0,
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
    const t = setTimeout(() => loadEligible(), 180)
    return () => clearTimeout(t)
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

  const handleSave = useCallback(async () => {
    setFormError("")
    setDateError(false)
    if (!asDate.trim()) {
      setDateError(true)
      return setFormError("กรุณาระบุวันที่เบิกเงินทดรองจ่าย")
    }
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
          ref_date_num: row.ref_date_num || 0,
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
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (String(data.detail || "").includes("วันที่")) setDateError(true)
        setFormError(data.detail || "ไม่สามารถบันทึกใบเบิกเงินทดรองจ่ายได้")
        setSaving(false)
        return
      }
      onSaved(data.message || "บันทึกใบเบิกเงินทดรองจ่ายเรียบร้อยแล้ว")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setSaving(false)
    }
  }, [asDate, eligible, selectedMap, editDetail, companyCode, branchCode, department, regType, place, onSaved])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        onCancel()
      } else if (e.key === "F10") {
        e.preventDefault()
        if (!saving) handleSave()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onCancel, saving, handleSave])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800 text-xs">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between">
        <h1 className="text-base font-bold text-slate-900">
          {editDetail ? `แก้ไขใบเบิกเงินทดรองจ่าย เลขที่ ${editDetail.doc_no_fmt}` : "สร้างใบเบิกเงินทดรองจ่ายใหม่"}
        </h1>
        <span className="text-xs font-mono text-slate-600">
          เลขที่ใบเบิก: <strong className="text-emerald-700">{previewDocNo || "-"}</strong> · ปิดงวด: {options.lock_date || "-"}
        </span>
      </div>

      <div className="shrink-0 mx-3 mt-2.5 bg-white rounded-lg border border-slate-200 shadow-sm px-3.5 py-2.5 space-y-2">
        <div className="font-bold text-slate-800">1. ข้อมูลหัวเอกสารเบิกเงินทดรองจ่าย</div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท:</label>
            <select disabled={Boolean(editDetail)} value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs disabled:bg-slate-100">
              {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา:</label>
            <select disabled={Boolean(editDetail)} value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs disabled:bg-slate-100">
              {branchChoices.map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">แผนก:</label>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภท:</label>
            <select disabled={Boolean(editDetail)} value={regType} onChange={(e) => { setRegType(e.target.value); setSelectedMap({}) }} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs disabled:bg-slate-100">
              {options.reg_types.map((r) => <option key={r.code} value={r.code}>{r.code} — {r.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานที่จดทะเบียน:</label>
            <select value={place} onChange={(e) => setPlace(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs">
              {options.places.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="text-[11px] font-semibold text-slate-700 shrink-0 whitespace-nowrap">วันที่เบิก *:</label>
            <div className={cn("flex-1 min-w-0 rounded", dateError && "ring-1 ring-rose-400 bg-rose-50")}>
              <AS400DatePicker value={asDate} onChange={(v) => { setAsDate(v); setDateError(false); setFormError("") }} disabled={Boolean(editDetail)} className="w-full h-7 text-xs" />
            </div>
          </div>
        </div>
        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /><span>{formError}</span>
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col gap-2">
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div className="font-bold text-slate-800">2. เลือกรายการรถที่ต้องการเบิกเงินทดรอง ({eligible.length} คัน)</div>
          <div className="flex items-center gap-2">
            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={searchVeh} onChange={(e) => setSearchVeh(e.target.value)} placeholder="กรองใบคำขอ เลขเครื่อง ตัวถัง ลูกค้า..." className="h-7 pl-7 text-xs bg-white border-slate-300" />
            </div>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={loadEligible} disabled={loadingVeh}>
              <RefreshCw className={cn("w-3.5 h-3.5", loadingVeh && "animate-spin")} /> โหลดคิวรถ
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="divide-x divide-slate-200/70">
                <TableHead className="w-8 px-1 py-1 h-auto text-center font-bold">เลือก</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200">ใบคำขอ / รุ่นรถ</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200">เลขเครื่อง / ตัวถัง</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200">ลูกค้า</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 text-right w-24">เกณฑ์มาตรฐาน</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 text-right w-24">ยอดตั้ง/รับจริง</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 text-right w-28">ค่าทะเบียนเบิก</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 text-right w-24">ค่าอื่นๆ เบิก</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 text-right w-24">รวมเบิก</TableHead>
                <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 text-right w-24">ผลต่าง</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingVeh ? (
                <TableRow><TableCell colSpan={10} className="h-28 text-center text-slate-400">กำลังโหลดรายการรถ...</TableCell></TableRow>
              ) : eligible.length === 0 ? (
                <TableRow><TableCell colSpan={10} className="h-28 text-center text-slate-400">ไม่พบรายการรถค้างเบิกในสาขานี้</TableCell></TableRow>
              ) : eligible.map((row) => {
                const k = rowKey(row)
                const sel = selectedMap[k]
                const regVal = sel ? parseFloat(sel.reg) || 0 : row.reg_amt
                const othVal = sel ? parseFloat(sel.oth) || 0 : row.oth_amt
                const rowTot = regVal + othVal
                const rowVar = rowTot - (row.actual_amt || 0)
                const hasStdDiff = (row.std_reg_amt > 0 || row.std_oth_amt > 0) && (Math.abs(row.std_reg_amt - regVal) >= 0.01 || Math.abs(row.std_oth_amt - othVal) >= 0.01)
                return (
                  <TableRow key={k} className={cn("divide-x divide-slate-200/70 border-b border-slate-100", sel && "bg-emerald-50/60")}>
                    <TableCell className="p-0.5 text-center">
                      <input type="checkbox" checked={Boolean(sel)} onChange={() => toggleRow(row)} className="w-4 h-4 accent-emerald-600 cursor-pointer" />
                    </TableCell>
                    <TableCell className="p-1">
                      <div className="font-mono font-bold text-slate-900">{row.order_ref}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[160px]">{row.model_name}</div>
                    </TableCell>
                    <TableCell className="p-1 font-mono">
                      <div>{row.engine_no}</div>
                      <div className="text-[11px] text-slate-500">{row.chassis_no}</div>
                    </TableCell>
                    <TableCell className="p-1">{row.customer_name}</TableCell>
                    <TableCell className="px-1.5 py-1 text-right font-mono text-slate-500">{fmtMoney(row.std_total)}</TableCell>
                    <TableCell className="px-1.5 py-1 text-right font-mono">{fmtMoney(row.actual_amt)}</TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput disabled={!sel} value={regVal} onChange={(val) => setSelectedMap((p) => ({ ...p, [k]: { ...p[k], reg: String(val) } }))} className="h-7 px-1 text-xs font-mono text-right" />
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput disabled={!sel} value={othVal} onChange={(val) => setSelectedMap((p) => ({ ...p, [k]: { ...p[k], oth: String(val) } }))} className="h-7 px-1 text-xs font-mono text-right" />
                    </TableCell>
                    <TableCell className="px-1.5 py-1 text-right font-mono font-bold text-emerald-700">{fmtMoney(rowTot)}{hasStdDiff ? " ***" : ""}</TableCell>
                    <TableCell className={cn("px-1.5 py-1 text-right font-mono", Math.abs(rowVar) >= 0.01 ? "text-amber-700 font-semibold" : "text-slate-600")}>{fmtMoney(rowVar)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5">
        <div className="flex items-center gap-5 text-slate-700 overflow-x-auto whitespace-nowrap">
          <span>ที่เลือก: <strong className="font-mono text-emerald-700">{totals.count}</strong> คัน</span>
          <span>ค่าทะเบียนรวม: <strong className="font-mono">{fmtMoney(totals.reg)}</strong></span>
          <span>ค่าอื่นๆ รวม: <strong className="font-mono">{fmtMoney(totals.oth)}</strong></span>
          <span>รวมขอเบิก: <strong className="font-mono text-emerald-700 text-sm">{fmtMoney(totals.grand)}</strong> บาท</span>
          <span>ยอดตั้ง/รับจริง: <strong className="font-mono">{fmtMoney(totals.act)}</strong></span>
          <span>ผลต่าง: <strong className={cn("font-mono", Math.abs(totals.diff) >= 0.01 && "text-amber-700")}>{fmtMoney(totals.diff)}</strong></span>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 whitespace-nowrap">
          <Button type="button" size="sm" className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1" onClick={handleSave} disabled={saving || totals.count === 0}>
            <CheckCircle2 className="w-3.5 h-3.5" /> {saving ? "กำลังบันทึก..." : editDetail ? "บันทึกการแก้ไข (F10)" : "บันทึกใบเบิก (F10)"}
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={onCancel}>
            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
          </Button>
        </div>
      </div>
    </div>
  )
}
