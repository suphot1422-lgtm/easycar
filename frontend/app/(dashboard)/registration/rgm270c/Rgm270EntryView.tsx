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
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { ConfirmBatchClearModal } from "./Rgm270Modals"
import { fmtMoney, getTodayDmy, PendingChequeItem, RegOptions } from "./types"

interface Props {
  options: RegOptions
  onBack: () => void
  onSaved: (message: string) => void
}

function rowKey(it: PendingChequeItem): string {
  return `${it.yar}|${it.company_code}|${it.branch_code}|${it.doc_code}|${it.doc_no_num}|${it.seq_no}`
}

export function Rgm270EntryView({ options, onBack, onSaved }: Props) {
  const [companyCode, setCompanyCode] = useState("ALL")
  const [branchCode, setBranchCode] = useState("ALL")
  const [bankCode, setBankCode] = useState("ALL")
  const [clearDate, setClearDate] = useState(getTodayDmy)
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<PendingChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [dateError, setDateError] = useState(false)
  const [openConfirm, setOpenConfirm] = useState(false)

  const filteredBranches =
    companyCode === "ALL"
      ? options.branches.filter((b) => !b.company_code || b.company_code === "99")
      : options.branches.filter((b) => !b.company_code || b.company_code === companyCode)

  const fetchPending = useCallback(async () => {
    setLoading(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams()
      if (companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (bankCode !== "ALL") qs.set("bank_code", bankCode)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`/api/v1/registration/rgm270c/pending?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเช็ครอหักบัญชีได้")
      const data = await res.json()
      setItems(data.items || [])
    } catch (e: any) {
      setFormError(e?.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, bankCode, search])

  useEffect(() => {
    const t = setTimeout(() => fetchPending(), 150)
    return () => clearTimeout(t)
  }, [fetchPending])

  const selectedItems = useMemo(
    () => items.filter((it) => selectedKeys[rowKey(it)]),
    [items, selectedKeys]
  )
  const selectedTotal = useMemo(
    () => selectedItems.reduce((acc, it) => acc + it.amount, 0),
    [selectedItems]
  )
  const allSelected = items.length > 0 && selectedItems.length === items.length

  const toggleAll = () => {
    if (allSelected) {
      setSelectedKeys({})
    } else {
      const next: Record<string, boolean> = {}
      items.forEach((it) => {
        next[rowKey(it)] = true
      })
      setSelectedKeys(next)
    }
  }

  const handleOpenConfirm = () => {
    setFormError(null)
    setDateError(false)
    if (!clearDate.trim()) {
      setDateError(true)
      setFormError("กรุณาระบุวันที่หักบัญชี")
      return
    }
    if (selectedItems.length === 0) {
      setFormError("กรุณาเลือกเช็คที่ต้องการหักบัญชีอย่างน้อย 1 รายการ")
      return
    }
    setOpenConfirm(true)
  }

  const handleConfirmClear = async () => {
    const res = await fetch("/api/v1/registration/rgm270c/clear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clear_date: clearDate.trim(),
        items: selectedItems.map((it) => ({
          yar: it.yar,
          company_code: it.company_code,
          branch_code: it.branch_code,
          doc_code: it.doc_code,
          doc_no_num: it.doc_no_num,
          seq_no: it.seq_no,
        })),
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.detail || "บันทึกหักบัญชีเช็คไม่สำเร็จ")
    onSaved(data.message || "บันทึกหักบัญชีเช็คเรียบร้อยแล้ว")
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (openConfirm) return
      if (e.key === "F12") {
        e.preventDefault()
        onBack()
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenConfirm()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onBack, handleOpenConfirm])

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden bg-slate-50 text-slate-800">
      <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5">
        <h1 className="text-base font-bold text-slate-900">
          บันทึกหักบัญชีธนาคารตามเลขที่เช็ค (เลือกเช็ครอหักบัญชี)
        </h1>
      </div>

      {/* Part 1: Compact Inline Header Card */}
      <div className="shrink-0 mx-3 mt-3 bg-white rounded-lg border border-slate-200 shadow-sm px-3.5 py-2.5 space-y-2 text-xs">
        <div className="font-bold text-slate-800">1. ข้อมูลเงื่อนไขและวันที่หักบัญชี</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">บริษัท:</label>
            <select
              value={companyCode}
              onChange={(e) => {
                setCompanyCode(e.target.value)
                setBranchCode("ALL")
              }}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.companies.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">สาขา:</label>
            <select
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {filteredBranches.map((b) => (
                <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-medium whitespace-nowrap">ธนาคาร:</label>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="h-7 px-2 rounded border border-slate-300 bg-white text-xs"
            >
              <option value="ALL">ทั้งหมด</option>
              {options.banks.map((b) => (
                <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-slate-700 font-semibold whitespace-nowrap">วันที่หักบัญชี *:</label>
            <div className={cn("w-28 rounded", dateError && "ring-1 ring-rose-400 bg-rose-50")}>
              <AS400DatePicker
                value={clearDate}
                onChange={(v) => {
                  setClearDate(v)
                  setDateError(false)
                  setFormError(null)
                }}
                placeholder="DD/MM/YY"
                className="h-7 text-xs"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 ml-auto">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขเช็ค, ลูกค้า, ตัวถัง..."
                className="h-7 pl-7 text-xs bg-white border-slate-300"
              />
            </div>
          </div>
        </div>
        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {/* Part 2: Pending Cheques Batch Table */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="w-10 text-center">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} className="cursor-pointer" />
                </TableHead>
                <TableHead className="text-center w-20 font-bold text-slate-700">บริษัท/สาขา</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">วันที่เช็ค</TableHead>
                <TableHead className="text-center w-28 font-bold text-slate-700">ธนาคาร</TableHead>
                <TableHead className="text-center w-28 font-bold text-slate-700">เลขที่เช็ค</TableHead>
                <TableHead className="text-center w-28 font-bold text-slate-700">เลขที่ใบสำคัญ</TableHead>
                <TableHead className="text-center w-24 font-bold text-slate-700">วันที่เอกสาร</TableHead>
                <TableHead className="font-bold text-slate-700">ลูกค้า</TableHead>
                <TableHead className="font-bold text-slate-700 w-44">เลขตัวถัง</TableHead>
                <TableHead className="text-right w-28 font-bold text-slate-700">จำนวนเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังโหลดรายการเช็ครอหักบัญชี...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                    ไม่พบเช็ครอหักบัญชีตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it) => {
                  const k = rowKey(it)
                  const checked = !!selectedKeys[k]
                  return (
                    <TableRow
                      key={k}
                      onClick={() => setSelectedKeys((prev) => ({ ...prev, [k]: !prev[k] }))}
                      className={cn(
                        "cursor-pointer border-b border-slate-100 hover:bg-blue-50/70",
                        checked && "bg-emerald-50/80"
                      )}
                    >
                      <TableCell className="text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono">{it.company_code}/{it.branch_code}</TableCell>
                      <TableCell className="text-center font-mono">{it.cheque_date || "-"}</TableCell>
                      <TableCell className="text-center">{it.bank_code}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-slate-900">{it.cheque_no || "-"}</TableCell>
                      <TableCell className="text-center font-mono">{it.doc_code}-{it.doc_no}</TableCell>
                      <TableCell className="text-center font-mono">{it.doc_date || "-"}</TableCell>
                      <TableCell className="font-medium text-slate-800">{it.customer_code} — {it.customer_name}</TableCell>
                      <TableCell className="font-mono text-slate-700">{it.chassis_no || "-"}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">{fmtMoney(it.amount)}</TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Summary & Sticky Footer */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-2 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 text-slate-700">
          <div className="flex items-center gap-4">
            <span>เลือกแล้ว <strong className="font-mono text-emerald-700">{selectedItems.length}</strong> / {items.length} ฉบับ</span>
            <span>ยอดรวม <strong className="font-mono text-emerald-700 text-sm">{fmtMoney(selectedTotal)}</strong> บาท</span>
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            คู่บัญชี: เดบิต 028999 เช็คจ่ายรอตัดบัญชี / เครดิต 020210 เงินฝากธนาคาร
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={onBack}>
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับหน้ารายการ (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
            onClick={handleOpenConfirm}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            ยืนยันหักบัญชี (F1)
          </Button>
        </div>
      </div>

      <ConfirmBatchClearModal
        open={openConfirm}
        onOpenChange={setOpenConfirm}
        clearDate={clearDate}
        selectedItems={selectedItems}
        onConfirm={handleConfirmClear}
      />
    </div>
  )
}
