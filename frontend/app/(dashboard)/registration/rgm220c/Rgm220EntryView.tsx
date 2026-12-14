"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AlertCircle, ArrowLeft, RefreshCw, Save, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  ClearanceEntryLine,
  ClearanceVoucherDetail,
  fmtMoney,
  getTodayDmy,
  PendingVehicleItem,
  Rgm220Options,
} from "./types"

interface Props {
  options: Rgm220Options
  editDetail: ClearanceVoucherDetail | null
  onBack: () => void
  onSaved: (message: string) => void
}

function makeLineFromPending(p: PendingVehicleItem, defaultProv: string): ClearanceEntryLine {
  return {
    ...p,
    key: `${p.source_yar}-${p.source_dcd}-${p.source_ord}-${p.source_seq}`,
    selected: false,
    province_code: defaultProv,
    plate_category: "",
    plate_number: "",
    receipt_book: "",
    receipt_no: "",
    receipt_date: "",
    reg_amt: p.std_reg_amt || p.co_amt || 0,
    other_amt: p.std_other_amt || 0,
  }
}

export function Rgm220EntryView({ options, editDetail, onBack, onSaved }: Props) {
  const isEdit = !!editDetail
  const eh = editDetail?.header

  const [companyCode, setCompanyCode] = useState(eh?.company_code || "88")
  const [branchCode, setBranchCode] = useState(eh?.branch_code || "00")
  const [departmentCode, setDepartmentCode] = useState(eh?.department_code || "01")
  const [regType, setRegType] = useState(eh?.reg_type || "2")
  const [placeCode, setPlaceCode] = useState(eh?.place_code || "1")
  const [docDate, setDocDate] = useState(eh?.doc_date || getTodayDmy())
  const [previewDocNo, setPreviewDocNo] = useState(eh?.doc_no || "")

  const [chequeDate, setChequeDate] = useState(editDetail?.cheque?.cheque_date || "")
  const [bankCode, setBankCode] = useState(editDetail?.cheque?.bank_code || "")
  const [chequeNo, setChequeNo] = useState(editDetail?.cheque?.cheque_no || "")
  const [payInType, setPayInType] = useState(editDetail?.cheque?.pay_in_type || "L")

  const [tab, setTab] = useState<"cars" | "gl">("cars")
  const [search, setSearch] = useState("")
  const [lines, setLines] = useState<ClearanceEntryLine[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [dateError, setDateError] = useState(false)

  const defaultProv = options.provinces[0]?.code || "01"

  const filteredBranches = useMemo(() => {
    const list = options.branches.filter((b) => !b.company_code || b.company_code === companyCode)
    return list.length > 0 ? list : options.branches.filter((b) => !b.company_code || b.company_code === "99")
  }, [options.branches, companyCode])

  useEffect(() => {
    if (isEdit && eh) {
      setPreviewDocNo(eh.doc_no)
      return
    }
    const qs = new URLSearchParams({
      company_code: companyCode,
      branch_code: branchCode,
      doc_date: docDate.trim() || getTodayDmy(),
    })
    fetch(`/api/v1/registration/rgm220c/preview-no?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.doc_no) setPreviewDocNo(d.doc_no)
      })
      .catch(() => {})
  }, [isEdit, eh, companyCode, branchCode, docDate])

  const loadLines = useCallback(async () => {
    setLoading(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams({
        branch_code: branchCode,
        reg_type: regType,
      })
      const res = await fetch(`/api/v1/registration/rgm220c/pending?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      const pendingLines: ClearanceEntryLine[] = (data.items || []).map((p: PendingVehicleItem) =>
        makeLineFromPending(p, defaultProv)
      )

      if (editDetail) {
        const editLines: ClearanceEntryLine[] = editDetail.lines.map((ln) => ({
          source_yar: Number(ln.order_display.split("-")[0]) || eh?.yar || 26,
          source_cmp: "99",
          source_brn: eh?.branch_code || branchCode,
          source_dcd: ln.source_dcd || "102",
          source_ord: ln.source_ord,
          source_seq: ln.source_seq,
          source_date_num: ln.source_date_num,
          order_display: ln.order_display,
          customer_code: ln.customer_code,
          customer_name: ln.customer_name,
          product_code: ln.product_code,
          product_name: ln.product_name,
          chassis_no: ln.chassis_no,
          engine_no: ln.engine_no,
          co_amt: ln.co_amt,
          std_reg_amt: ln.std_reg_amt,
          std_other_amt: ln.std_other_amt,
          receipt_no_am5: "",
          receipt_date_am5: "",
          key: `edit-${ln.seq_no}-${ln.source_ord}`,
          selected: true,
          province_code: ln.province_code || defaultProv,
          plate_category: ln.plate_category || "",
          plate_number: ln.plate_number || "",
          receipt_book: ln.receipt_book || "",
          receipt_no: ln.receipt_no || "",
          receipt_date: ln.receipt_date || "",
          reg_amt: ln.reg_amt,
          other_amt: ln.other_amt,
        }))
        setLines([...editLines, ...pendingLines])
      } else {
        setLines(pendingLines)
      }
    } catch {
      setFormError("ไม่สามารถโหลดรายการรถรอเคลียร์ได้")
    } finally {
      setLoading(false)
    }
  }, [branchCode, regType, defaultProv, editDetail, eh])

  useEffect(() => {
    loadLines()
  }, [loadLines])

  const visibleLines = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return lines
    return lines.filter((ln) =>
      [ln.order_display, ln.customer_code, ln.customer_name, ln.chassis_no, ln.engine_no, ln.product_name]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
  }, [lines, search])

  const selectedLines = useMemo(() => lines.filter((l) => l.selected), [lines])
  const totalActual = useMemo(
    () => selectedLines.reduce((acc, l) => acc + (Number(l.reg_amt) || 0) + (Number(l.other_amt) || 0), 0),
    [selectedLines]
  )
  const totalCo = useMemo(
    () => selectedLines.reduce((acc, l) => acc + (Number(l.co_amt) || 0), 0),
    [selectedLines]
  )

  const updateLine = (key: string, patch: Partial<ClearanceEntryLine>) => {
    setLines((prev) => prev.map((ln) => (ln.key === key ? { ...ln, ...patch } : ln)))
  }

  const handleSave = async () => {
    setFormError(null)
    setDateError(false)
    if (!docDate.trim()) {
      setDateError(true)
      setFormError("กรุณาระบุวันที่เคลียร์เงิน")
      return
    }
    if (selectedLines.length === 0) {
      setFormError("กรุณาเลือกรถที่ต้องการเคลียร์อย่างน้อย 1 คัน")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/registration/rgm220c/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: isEdit ? "edit" : "create",
          edit_yar: eh?.yar,
          edit_doc_no: eh?.doc_no_num,
          company_code: companyCode,
          branch_code: branchCode,
          department_code: departmentCode,
          reg_type: regType,
          place_code: placeCode,
          doc_date: docDate.trim(),
          items: selectedLines.map((ln) => ({
            source_yar: ln.source_yar,
            source_dcd: ln.source_dcd,
            source_ord: ln.source_ord,
            source_seq: ln.source_seq,
            source_date_num: ln.source_date_num,
            customer_code: ln.customer_code,
            chassis_no: ln.chassis_no,
            engine_no: ln.engine_no,
            province_code: ln.province_code,
            plate_category: ln.plate_category,
            plate_number: ln.plate_number,
            receipt_book: ln.receipt_book,
            receipt_no: ln.receipt_no,
            receipt_date: ln.receipt_date,
            reg_amt: Number(ln.reg_amt) || 0,
            other_amt: Number(ln.other_amt) || 0,
            co_amt: Number(ln.co_amt) || 0,
            std_reg_amt: Number(ln.std_reg_amt) || 0,
            std_other_amt: Number(ln.std_other_amt) || 0,
          })),
          cheque: placeCode === "1" && chequeDate.trim() ? {
            cheque_date: chequeDate.trim(),
            bank_code: bankCode.trim(),
            cheque_no: chequeNo.trim(),
            pay_in_type: payInType,
          } : null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (String(data.detail || "").includes("วันที่")) setDateError(true)
        setFormError(data.detail || "ไม่สามารถบันทึกใบเคลียร์เงินได้")
        return
      }
      onSaved(data.message || "บันทึกใบเคลียร์เงินเรียบร้อยแล้ว")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        onBack()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onBack])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between">
        <h1 className="text-base font-bold text-slate-900">
          {isEdit ? `แก้ไขใบเคลียร์เงินทะเบียน เลขที่ ${previewDocNo}` : "บันทึกเคลียร์เงินทะเบียน"}
        </h1>
        <span className="text-xs font-mono text-slate-600">
          เลขที่ใบเคลียร์: <strong className="text-emerald-700">{previewDocNo || "-"}</strong>
        </span>
      </div>

      {/* Part 1: Compact Inline Document Header */}
      <div className="shrink-0 mx-3 mt-2.5 bg-white rounded-lg border border-slate-200 shadow-sm px-3.5 py-2.5 space-y-2 text-xs">
        <div className="font-bold text-slate-800">1. ข้อมูลหัวเอกสารเคลียร์เงินทะเบียน</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">บริษัท:</label>
            <select
              value={companyCode}
              disabled={isEdit}
              onChange={(e) => setCompanyCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100"
            >
              {options.companies.filter((c) => c.code === "88" || c.code === "99").map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">สาขา:</label>
            <select
              value={branchCode}
              disabled={isEdit}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100"
            >
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">แผนก:</label>
            <select
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              {options.departments.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">ประเภท:</label>
            <select
              value={regType}
              disabled={isEdit}
              onChange={(e) => setRegType(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100"
            >
              <option value="2">2 — ลูกค้าจ่าย</option>
              <option value="1">1 — บริษัทจ่าย</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">สถานที่จดทะเบียน:</label>
            <select
              value={placeCode}
              onChange={(e) => setPlaceCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="1">1 — ระยอง</option>
              <option value="2">2 — ชลบุรี</option>
              <option value="3">3 — กรุงเทพ</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-700 font-semibold whitespace-nowrap">วันที่เคลียร์ *:</label>
            <div className={cn("w-28 rounded", dateError && "ring-1 ring-rose-400 bg-rose-50")}>
              <AS400DatePicker
                value={docDate}
                onChange={(v) => { setDocDate(v); setDateError(false); setFormError(null) }}
                placeholder="DD/MM/YY"
                className="h-7 text-xs"
              />
            </div>
          </div>
        </div>

        {placeCode === "1" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1.5 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-500">เช็คจ่าย (ถ้ามี):</span>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 whitespace-nowrap">วันที่เช็ค:</label>
              <div className="w-28">
                <AS400DatePicker value={chequeDate} onChange={setChequeDate} placeholder="DD/MM/YY" className="h-7 text-xs" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 whitespace-nowrap">ธนาคาร:</label>
              <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
                <option value="">ไม่ระบุ</option>
                {options.banks.map((b) => (
                  <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 whitespace-nowrap">เลขที่เช็ค:</label>
              <Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} maxLength={8} className="h-7 w-28 text-xs font-mono" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 whitespace-nowrap">ประเภทเช็ค:</label>
              <select value={payInType} onChange={(e) => setPayInType(e.target.value)} className="h-7 px-2 rounded border border-slate-300 bg-white text-xs">
                <option value="L">L — ในเขต</option>
                <option value="U">U — ต่างจังหวัด</option>
              </select>
            </div>
          </div>
        )}

        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {/* Part 2: Toolbar + Tabbed Detail Table */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col gap-2">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={tab === "cars" ? "default" : "outline"}
              className={cn("h-7 text-xs", tab === "cars" && "bg-slate-900 text-white")}
              onClick={() => setTab("cars")}
            >
              เลือกรถและบันทึกค่าจดทะเบียน ({lines.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === "gl" ? "default" : "outline"}
              className={cn("h-7 text-xs", tab === "gl" && "bg-slate-900 text-white")}
              onClick={() => setTab("gl")}
            >
              ตัวอย่างลงบัญชีแยกประเภท
            </Button>
          </div>
          {tab === "cars" && (
            <div className="flex items-center gap-2">
              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="กรองเลขตัวถัง, ลูกค้า, ใบสั่งขาย..."
                  className="h-7 pl-7 text-xs bg-white border-slate-300"
                />
              </div>
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={loadLines} disabled={loading}>
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                โหลดคิวรถ
              </Button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          {tab === "cars" ? (
            <Table className="w-full text-xs border-collapse">
              <TableHeader className="sticky top-0 bg-slate-100 z-10">
                <TableRow className="divide-x divide-slate-200/70">
                  <TableHead className="w-8 px-1 py-1 h-auto text-center font-bold">เลือก</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200">ใบสั่งขาย / ลูกค้า</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200">เลขตัวถัง / รุ่นรถ</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-32">จังหวัด *</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-16 text-center">หมวด</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-20 text-center">เลขทะเบียน</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-14 text-center">เล่ม/ปี</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-24 text-center">เลขที่ใบเสร็จ</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-28 text-center">วันที่ใบเสร็จ</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-24 text-right">ค่าจดทะเบียน</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-20 text-right">อื่นๆ</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-24 text-right">รวมจ่ายจริง</TableHead>
                  <TableHead className="py-1 px-1.5 h-auto font-bold border-l border-slate-200 w-24 text-right">ส่วนต่าง</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-28 text-center text-slate-400">กำลังโหลดคิวรถรอเคลียร์...</TableCell>
                  </TableRow>
                ) : visibleLines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-28 text-center text-slate-400">ไม่มีรถค้างเคลียร์ตามเงื่อนไข</TableCell>
                  </TableRow>
                ) : (
                  visibleLines.map((ln) => {
                    const tot = (Number(ln.reg_amt) || 0) + (Number(ln.other_amt) || 0)
                    const diff = (Number(ln.co_amt) || 0) - tot
                    return (
                      <TableRow key={ln.key} className={cn("divide-x divide-slate-200/70 border-b border-slate-100", ln.selected && "bg-emerald-50/60")}>
                        <TableCell className="p-0.5 text-center">
                          <input
                            type="checkbox"
                            checked={ln.selected}
                            onChange={(e) => updateLine(ln.key, { selected: e.target.checked })}
                            className="cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="p-1">
                          <div className="font-mono font-bold text-slate-900">{ln.order_display}</div>
                          <div className="text-[11px] text-slate-600 truncate max-w-[170px]">{ln.customer_code} {ln.customer_name}</div>
                        </TableCell>
                        <TableCell className="p-1">
                          <div className="font-mono text-slate-800">{ln.chassis_no}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[150px]">{ln.product_name} (C.O. {fmtMoney(ln.co_amt)})</div>
                        </TableCell>
                        <TableCell className="p-0.5">
                          <select
                            value={ln.province_code}
                            onChange={(e) => updateLine(ln.key, { province_code: e.target.value, selected: true })}
                            className="h-7 w-full px-1 text-xs rounded border border-slate-300 bg-white"
                          >
                            {options.provinces.map((p) => (
                              <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
                            ))}
                          </select>
                        </TableCell>
                        <TableCell className="p-0.5">
                          <Input
                            value={ln.plate_category}
                            maxLength={2}
                            onChange={(e) => updateLine(ln.key, { plate_category: e.target.value, selected: true })}
                            className="h-7 px-1 text-xs text-center"
                          />
                        </TableCell>
                        <TableCell className="p-0.5">
                          <Input
                            value={ln.plate_number}
                            maxLength={4}
                            onChange={(e) => updateLine(ln.key, { plate_number: e.target.value, selected: true })}
                            className="h-7 px-1 text-xs text-center font-mono"
                          />
                        </TableCell>
                        <TableCell className="p-0.5">
                          <Input
                            value={ln.receipt_book}
                            maxLength={2}
                            onChange={(e) => updateLine(ln.key, { receipt_book: e.target.value, selected: true })}
                            className="h-7 px-1 text-xs text-center font-mono"
                          />
                        </TableCell>
                        <TableCell className="p-0.5">
                          <Input
                            value={ln.receipt_no}
                            maxLength={7}
                            onChange={(e) => updateLine(ln.key, { receipt_no: e.target.value, selected: true })}
                            className="h-7 px-1 text-xs text-center font-mono"
                          />
                        </TableCell>
                        <TableCell className="p-0.5">
                          <AS400DatePicker
                            value={ln.receipt_date}
                            onChange={(v) => updateLine(ln.key, { receipt_date: v, selected: true })}
                            placeholder="DD/MM/YY"
                            className="h-7 text-xs"
                          />
                        </TableCell>
                        <TableCell className="p-0.5">
                          <Input
                            type="number"
                            step="0.01"
                            value={ln.reg_amt}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => updateLine(ln.key, { reg_amt: parseFloat(e.target.value) || 0, selected: true })}
                            className="h-7 px-1 text-xs font-mono text-right"
                          />
                        </TableCell>
                        <TableCell className="p-0.5">
                          <Input
                            type="number"
                            step="0.01"
                            value={ln.other_amt}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => updateLine(ln.key, { other_amt: parseFloat(e.target.value) || 0, selected: true })}
                            className="h-7 px-1 text-xs font-mono text-right"
                          />
                        </TableCell>
                        <TableCell className="px-1.5 py-1 text-right font-mono font-bold text-emerald-700">{fmtMoney(tot)}</TableCell>
                        <TableCell className={cn("px-1.5 py-1 text-right font-mono", diff < 0 ? "text-rose-600 font-bold" : "text-slate-700")}>{fmtMoney(diff)}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          ) : (
            <div className="p-4 text-xs space-y-3">
              {placeCode !== "1" || totalActual <= 0 ? (
                <div className="p-4 rounded border border-slate-200 bg-slate-50 text-slate-600">
                  {placeCode !== "1"
                    ? "สถานที่จดทะเบียนนอกเหนือจากระยอง ไม่มีการลงบัญชีแยกประเภทอัตโนมัติ"
                    : "กรุณาเลือกรถและระบุจำนวนเงินเพื่อแสดงตัวอย่างการลงบัญชี"}
                </div>
              ) : (
                <table className="w-full border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 px-2 py-1.5 text-center">ลำดับ</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-center">รหัสบัญชี</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">ชื่อบัญชี</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">คำอธิบาย</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right">เดบิต</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right">เครดิต</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">1</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold">582000</td>
                      <td className="border border-slate-300 px-2 py-1.5">ค่าจดทะเบียนรอตัดบัญชี</td>
                      <td className="border border-slate-300 px-2 py-1.5">จ่ายค่าทะเบียนจำนวน {selectedLines.length} คัน</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtMoney(totalActual)}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">-</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">2</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold">028999</td>
                      <td className="border border-slate-300 px-2 py-1.5">เช็คจ่ายรอตัดบัญชี</td>
                      <td className="border border-slate-300 px-2 py-1.5">จ่ายค่าทะเบียนจำนวน {selectedLines.length} คัน</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">-</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtMoney(totalActual)}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 text-slate-700">
          <div className="flex flex-wrap items-center gap-4">
            <span>เลือกแล้ว <strong className="font-mono text-emerald-700">{selectedLines.length}</strong> คัน</span>
            <span>ยอดใบสั่งขาย <strong className="font-mono">{fmtMoney(totalCo)}</strong> บาท</span>
            <span>รวมจ่ายจริง <strong className="font-mono text-emerald-700 text-sm">{fmtMoney(totalActual)}</strong> บาท</span>
            <span>ส่วนต่าง <strong className="font-mono">{fmtMoney(totalCo - totalActual)}</strong> บาท</span>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
            onClick={handleSave}
          >
            <Save className="w-3.5 h-3.5" />
            {submitting ? "กำลังบันทึก..." : "บันทึกเคลียร์เงิน"}
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={onBack}>
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับหน้ารายการ (F12)
          </Button>
        </div>
      </div>
    </div>
  )
}
