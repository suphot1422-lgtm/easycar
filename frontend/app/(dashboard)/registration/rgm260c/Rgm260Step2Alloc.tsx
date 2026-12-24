"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AllocDraft, fmtMoney, OpenReceivableRow, Rgm260Options, Rgm260ReceiptType } from "./types"

interface Props {
  options: Rgm260Options
  companyCode: string
  customerName: string
  headerAmount: number
  seqFilter: string
  onChangeSeqFilter: (seq: string) => void
  openReceivables: OpenReceivableRow[]
  loadingReceivables: boolean
  allocations: AllocDraft[]
  setAllocations: React.Dispatch<React.SetStateAction<AllocDraft[]>>
  onSetError: (msg: string) => void
}

function defaultTypeForSeq(seq: number): string {
  if (seq === 1) return "03"
  if (seq === 2) return "04"
  if (seq === 3) return "05"
  return "02"
}

export function Rgm260Step2Alloc({
  options, companyCode, customerName, headerAmount, seqFilter, onChangeSeqFilter,
  openReceivables, loadingReceivables, allocations, setAllocations, onSetError,
}: Props) {
  const [manYear, setManYear] = useState(String(new Date().getFullYear()).slice(-2))
  const [manDocNo, setManDocNo] = useState("")
  const [manSeq, setManSeq] = useState(companyCode === "88" ? "2" : "0")
  const [manDep, setManDep] = useState("01")

  const fetchReceiptTypes = useCallback(async (q: string): Promise<AS400LiveSearchOption<Rgm260ReceiptType>[]> => {
    const ql = q.trim().toLowerCase()
    return options.receipt_types
      .filter((t) => !ql || t.code.toLowerCase().startsWith(ql) || t.name.toLowerCase().includes(ql))
      .slice(0, 30)
      .map((t) => ({ key: t.code, code: t.code, label: t.name, sublabel: t.is_cpn ? "หักส่วนลด/คูปอง" : t.gl_acct, raw: t }))
  }, [options.receipt_types])

  const addReceivableLine = (row: OpenReceivableRow) => {
    onSetError("")
    if (allocations.some((a) => a.ref_doc_no === row.ref_doc_no && a.ref_seq === row.ref_seq && !a.is_advance)) return
    const allocAmt = companyCode === "88" && headerAmount > 0 ? headerAmount : row.balance
    setAllocations((prev) => [
      ...prev,
      {
        department: row.department || "01",
        ref_year: row.ref_year,
        ref_dcd: row.ref_dcd || "102",
        ref_doc_no: row.ref_doc_no,
        ref_seq: row.ref_seq,
        ref_date: row.ref_date,
        receipt_type: defaultTypeForSeq(row.ref_seq),
        amount: String(allocAmt),
        is_advance: false,
        label: `ใบคำขอ ${row.ref_year}/${row.ref_doc_no}/${row.ref_seq} (${row.model_name || row.chassis_no})`,
        balance_before: row.balance,
      },
    ])
  }

  const addManualRefLine = () => {
    onSetError("")
    const docNum = parseInt(manDocNo.trim(), 10)
    const yrNum = parseInt(manYear.trim(), 10)
    const sqNum = parseInt(manSeq, 10)
    if (!docNum || docNum <= 0 || !yrNum) {
      return onSetError("กรุณาระบุปีและเลขที่ใบคำขอที่ถูกต้อง")
    }
    const allocAmt = headerAmount > 0 ? headerAmount : 0
    setAllocations((prev) => [
      ...prev,
      {
        department: manDep || "01",
        ref_year: yrNum,
        ref_dcd: "102",
        ref_doc_no: docNum,
        ref_seq: isNaN(sqNum) ? 2 : sqNum,
        ref_date: "",
        receipt_type: defaultTypeForSeq(isNaN(sqNum) ? 2 : sqNum),
        amount: String(allocAmt),
        is_advance: false,
        label: `ใบคำขอ ${String(yrNum).padStart(2, "0")}/${docNum}/${isNaN(sqNum) ? 2 : sqNum}`,
      },
    ])
    setManDocNo("")
  }

  const addAdvanceLine = useCallback(() => {
    onSetError("")
    const used = allocations.reduce((s, a) => {
      const rt = options.receipt_types.find((t) => t.code === a.receipt_type)
      const val = parseFloat(a.amount) || 0
      return s + (rt?.is_cpn ? -val : val)
    }, 0)
    const remaining = companyCode === "88" ? headerAmount : Math.max(0, headerAmount - used)
    setAllocations((prev) => [
      ...prev,
      {
        department: "01",
        ref_year: 0,
        ref_dcd: "",
        ref_doc_no: 0,
        ref_seq: 0,
        ref_date: "",
        receipt_type: "04",
        amount: String(remaining || headerAmount || 0),
        is_advance: true,
        label: "รับเงินล่วงหน้า (ไม่อ้างอิงใบคำขอ)",
      },
    ])
  }, [allocations, companyCode, headerAmount, onSetError, options.receipt_types, setAllocations])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F4" && !e.defaultPrevented) {
        e.preventDefault()
        addAdvanceLine()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [addAdvanceLine])

  const allocTotal = allocations.reduce((s, a) => {
    const rt = options.receipt_types.find((t) => t.code === a.receipt_type)
    const val = parseFloat(a.amount) || 0
    return s + (rt?.is_cpn ? -val : val)
  }, 0)

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3 text-xs">
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-col max-h-[44%] min-h-[160px] gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-slate-800">รายการค้างรับของลูกค้า ({customerName})</h3>
            <select
              value={seqFilter}
              onChange={(e) => onChangeSeqFilter(e.target.value)}
              className="h-7 rounded border border-slate-300 px-2 bg-white text-xs"
            >
              <option value="ALL">ทุกลำดับ (0/1/2/3)</option>
              <option value="2">ลำดับ 2 — ค่าทะเบียน</option>
              <option value="0">ลำดับ 0 — เงินจอง/เงินดาวน์</option>
              <option value="1">ลำดับ 1 — ค่าประกันภัย</option>
              <option value="3">ลำดับ 3 — ค่างวดแรก</option>
            </select>
          </div>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={addAdvanceLine}>
            <Plus className="w-3.5 h-3.5 mr-1" /> รับเงินล่วงหน้า (F4)
          </Button>
        </div>

        <div className="border border-slate-200 rounded-lg flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="divide-x divide-slate-200/70">
                <TableHead className="px-2 py-1 h-auto font-bold">ปี/ใบคำขอ/ลำดับ</TableHead>
                <TableHead className="px-2 py-1 h-auto font-bold">แผนก</TableHead>
                <TableHead className="px-2 py-1 h-auto font-bold">วันที่</TableHead>
                <TableHead className="px-2 py-1 h-auto font-bold">รุ่นรถ / คัสซี</TableHead>
                <TableHead className="px-2 py-1 h-auto font-bold text-right">ยอดตั้ง</TableHead>
                <TableHead className="px-2 py-1 h-auto font-bold text-right">คงเหลือ</TableHead>
                <TableHead className="px-2 py-1 h-auto font-bold text-center w-20">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingReceivables ? (
                <TableRow><TableCell colSpan={7} className="text-center py-4 text-slate-400">กำลังโหลดรายการค้างรับ...</TableCell></TableRow>
              ) : openReceivables.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-4 text-slate-400">ไม่พบรายการค้างรับที่เปิดอยู่ — สามารถกรอกอ้างอิงใบคำขอ หรือกดรับเงินล่วงหน้าได้</TableCell></TableRow>
              ) : openReceivables.map((r) => (
                <TableRow key={`${r.ref_year}-${r.ref_doc_no}-${r.ref_seq}`} className="divide-x divide-slate-100 hover:bg-emerald-50/50">
                  <TableCell className="px-2 py-1 font-mono font-semibold">{String(r.ref_year).padStart(2, "0")}/{r.ref_doc_no}/{r.ref_seq}</TableCell>
                  <TableCell className="px-2 py-1 font-mono">{r.department}</TableCell>
                  <TableCell className="px-2 py-1">{r.ref_date}</TableCell>
                  <TableCell className="px-2 py-1 truncate max-w-[240px]">{r.model_name} {r.chassis_no ? `(${r.chassis_no})` : ""}</TableCell>
                  <TableCell className="px-2 py-1 text-right font-mono">{fmtMoney(r.amount)}</TableCell>
                  <TableCell className="px-2 py-1 text-right font-mono font-semibold text-emerald-700">{fmtMoney(r.balance)}</TableCell>
                  <TableCell className="px-2 py-1 text-center">
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => addReceivableLine(r)}>เลือก</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-col flex-1 min-h-0 gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-slate-800">รายการตัดยอด ({allocations.length})</h3>
            <span className="text-slate-300">|</span>
            <label className="text-[11px] font-semibold text-slate-600">แผนก</label>
            <select value={manDep} onChange={(e) => setManDep(e.target.value)} className="h-7 rounded border border-slate-300 px-1.5 bg-white text-xs">
              {options.departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
            </select>
            <label className="text-[11px] font-semibold text-slate-600">ปี</label>
            <Input value={manYear} maxLength={2} onChange={(e) => setManYear(e.target.value)} className="h-7 w-12 text-xs font-mono text-center" />
            <label className="text-[11px] font-semibold text-slate-600">เลขใบคำขอ</label>
            <Input value={manDocNo} maxLength={6} onChange={(e) => setManDocNo(e.target.value)} className="h-7 w-24 text-xs font-mono" />
            <label className="text-[11px] font-semibold text-slate-600">ลำดับ</label>
            <select value={manSeq} onChange={(e) => setManSeq(e.target.value)} className="h-7 rounded border border-slate-300 px-1.5 bg-white text-xs">
              <option value="0">0</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={addManualRefLine}>
              <Plus className="w-3 h-3 mr-1" /> เพิ่มอ้างอิง
            </Button>
          </div>
          <div className="text-slate-700 font-mono">
            หัวเอกสาร: <strong>{fmtMoney(headerAmount)}</strong> · ตัดยอดสุทธิ: <strong className={Math.abs(headerAmount - allocTotal) < 0.01 ? "text-emerald-700" : "text-amber-700"}>{fmtMoney(allocTotal)}</strong>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg flex-1 min-h-0 overflow-auto">
          <Table className="w-full text-xs border-collapse">
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="divide-x divide-slate-200/70">
                <TableHead className="w-8 px-1 py-1 h-auto font-bold text-center">#</TableHead>
                <TableHead className="px-1.5 py-1 h-auto font-bold">รายการอ้างอิง</TableHead>
                <TableHead className="w-32 px-1.5 py-1 h-auto font-bold">แผนก</TableHead>
                <TableHead className="w-56 px-1.5 py-1 h-auto font-bold">ประเภทเงินรับแทน</TableHead>
                <TableHead className="w-28 px-1.5 py-1 h-auto font-bold text-right">ก่อนปรับปรุง</TableHead>
                <TableHead className="w-32 px-1.5 py-1 h-auto font-bold text-right">จำนวนเงิน</TableHead>
                <TableHead className="w-28 px-1.5 py-1 h-auto font-bold text-right">หลังปรับปรุง</TableHead>
                <TableHead className="w-8 px-1 py-1 h-auto font-bold text-center">ลบ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {allocations.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center py-4 text-slate-400">ยังไม่มีรายการตัดยอด</TableCell></TableRow>
              ) : allocations.map((a, idx) => {
                const rt = options.receipt_types.find((t) => t.code === a.receipt_type)
                const amtVal = parseFloat(a.amount) || 0
                const balBefore = a.balance_before ?? 0
                const balAfter = a.is_advance || rt?.is_cpn ? balBefore : Math.round((balBefore - amtVal) * 100) / 100
                const typeLocked = !a.is_advance && (a.ref_seq === 2 || a.ref_seq === 3)
                return (
                  <TableRow key={idx} className="divide-x divide-slate-200/70">
                    <TableCell className="p-0.5 text-center font-mono text-slate-500">{idx + 1}</TableCell>
                    <TableCell className="px-1.5 py-0.5 text-slate-800">{a.label}</TableCell>
                    <TableCell className="p-0.5">
                      <select
                        value={a.department}
                        onChange={(e) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, department: e.target.value } : x)))}
                        className="h-7 w-full border border-slate-300 rounded px-1.5 bg-white text-xs"
                      >
                        {options.departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
                      </select>
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400LiveSearchInput<Rgm260ReceiptType>
                        value={a.receipt_type}
                        displayValue={rt ? `${rt.code} — ${rt.name}` : a.receipt_type}
                        disabled={typeLocked}
                        onChange={(val) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, receipt_type: val.toUpperCase() } : x)))}
                        onSelect={(opt) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, receipt_type: opt.raw.code } : x)))}
                        fetchOptions={fetchReceiptTypes}
                        maxLength={2}
                        uppercase
                        placeholder="ประเภทเงินรับแทน"
                        inputClassName="h-7 text-xs"
                      />
                    </TableCell>
                    <TableCell className="px-1.5 py-0.5 text-right font-mono text-slate-500">
                      {a.is_advance ? "-" : fmtMoney(balBefore)}
                    </TableCell>
                    <TableCell className="p-0.5">
                      <AS400AmountInput
                        value={amtVal}
                        onChange={(val) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, amount: String(val) } : x)))}
                        className="h-7 text-xs text-right font-mono font-semibold"
                      />
                    </TableCell>
                    <TableCell className={`px-1.5 py-0.5 text-right font-mono ${balAfter < 0 ? "text-rose-600 font-bold" : "text-slate-700"}`}>
                      {a.is_advance ? "-" : fmtMoney(balAfter)}
                    </TableCell>
                    <TableCell className="p-0.5 text-center">
                      <button type="button" onClick={() => setAllocations((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700 p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
