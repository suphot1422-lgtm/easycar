"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { AlertCircle, CheckCircle2, Printer } from "lucide-react"
import { printElement } from "@/lib/print-utils"
import { cn } from "@/lib/utils"
import { ClearanceVoucherDetail, fmtMoney, getTodayDmy, Rgm220Options } from "./types"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: ClearanceVoucherDetail | null
  options: Rgm220Options
  onChequeSaved?: () => Promise<void> | void
}

export function Rgm220PrintModal({ open, onOpenChange, detail, options, onChequeSaved }: Props) {
  const [tab, setTab] = useState<"clearance" | "cheque">("clearance")
  const [placeCode, setPlaceCode] = useState("1")
  const [chequeDate, setChequeDate] = useState(getTodayDmy())
  const [payInType, setPayInType] = useState("L")
  const [bankCode, setBankCode] = useState("")
  const [chequeNo, setChequeNo] = useState("")
  const [savingChq, setSavingChq] = useState(false)
  const [chqErr, setChqErr] = useState("")
  const [invalidField, setInvalidField] = useState("")
  const [chequePrint, setChequePrint] = useState<ClearanceVoucherDetail["cheque_print"]>(null)

  useEffect(() => {
    if (!detail) return
    setPlaceCode(detail.header.place_code || "1")
    setChequeDate(detail.cheque?.cheque_date || getTodayDmy())
    setPayInType(detail.cheque?.pay_in_type || "L")
    setBankCode(detail.cheque?.bank_code || "")
    setChequeNo(detail.cheque?.cheque_no || "")
    setChequePrint(detail.cheque_print || null)
    setChqErr("")
    setInvalidField("")
  }, [detail])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const fetchBankOptions = useCallback(
    async (query: string): Promise<AS400LiveSearchOption<{ code: string; name: string }>[]> => {
      const q = query.trim().toLowerCase()
      return options.banks
        .filter((b) => !q || b.code.toLowerCase().includes(q) || b.name.toLowerCase().includes(q))
        .slice(0, 20)
        .map((b) => ({ key: b.code, code: b.code, label: b.name, raw: b }))
    },
    [options.banks]
  )

  if (!detail) return null
  const { header, lines, cheque } = detail
  const printId = `rgm220-print-${header.doc_no}-${tab}`
  const isPostedCheque = Boolean(cheque?.is_posted)
  const selectedBankName = options.banks.find((b) => b.code === bankCode)?.name || cheque?.bank_name || ""
  const companyName = options.companies.find((c) => c.code === header.company_code)?.name || `บริษัท ${header.company_code}`
  const fmtYmdNum = (n: number) => {
    if (!n) return "-"
    const s = String(n).padStart(6, "0")
    return `${s.slice(4, 6)}/${s.slice(2, 4)}/${s.slice(0, 2)}`
  }

  const handleSaveCheque = async () => {
    setChqErr("")
    setInvalidField("")
    if (!chequeDate.trim()) { setInvalidField("chequeDate"); return setChqErr("กรุณาระบุวันที่หน้าเช็ค") }
    if (!bankCode.trim()) { setInvalidField("bankCode"); return setChqErr("กรุณาเลือกธนาคาร") }
    if (!chequeNo.trim()) { setInvalidField("chequeNo"); return setChqErr("กรุณาระบุเลขที่เช็ค") }
    setSavingChq(true)
    try {
      const res = await fetch(
        `/api/v1/registration/rgm220c/vouchers/${header.yar}/${encodeURIComponent(header.company_code)}/${encodeURIComponent(header.branch_code)}/${header.doc_no_num}/cheque`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            place_code: placeCode,
            cheque_date: chequeDate,
            pay_in_type: payInType,
            bank_code: bankCode,
            cheque_no: chequeNo,
          }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setChqErr(data.detail || "ไม่สามารถบันทึกข้อมูลเช็คได้")
        return
      }
      setChequePrint(data.cheque_print)
      if (onChequeSaved) await onChequeSaved()
    } catch {
      setChqErr("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ")
    } finally {
      setSavingChq(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="px-5 py-3 border-b bg-slate-50 flex flex-row items-center justify-between">
          <DialogTitle className="text-base font-bold text-slate-900">
            พิมพ์เอกสารเคลียร์เงินทะเบียน ({header.doc_no})
          </DialogTitle>
          <div className="flex items-center gap-1.5 mr-6">
            <Button
              type="button"
              size="sm"
              variant={tab === "clearance" ? "default" : "outline"}
              className="h-7 text-xs"
              onClick={() => setTab("clearance")}
            >
              ใบเคลียร์เงิน
            </Button>
            {header.raw_status !== "I" && (
              <Button
                type="button"
                size="sm"
                variant={tab === "cheque" ? "default" : "outline"}
                className="h-7 text-xs"
                onClick={() => setTab("cheque")}
              >
                บันทึกและพิมพ์เช็คจ่าย
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-5 bg-slate-100">
          {tab === "clearance" ? (
            <div id={printId} className="bg-white p-6 rounded shadow-sm border border-slate-200 text-xs text-slate-900 space-y-3">
              <div className="text-center border-b border-slate-300 pb-2">
                <div className="text-sm font-bold">{companyName}</div>
                <div className="text-xs font-bold mt-0.5">*** รายการเคลียร์เงินทดรองจ่าย ***</div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div><strong>บริษัท:</strong> {header.company_code} {companyName}</div>
                <div><strong>สาขา:</strong> {header.branch_code} {header.branch_name}</div>
                <div><strong>สถานที่จดทะเบียน:</strong> {header.place_label}</div>
                <div><strong>ประเภท:</strong> {header.reg_type_label}</div>
                <div><strong>เลขที่ใบเคลียร์:</strong> <span className="font-mono font-bold">{header.doc_no}</span></div>
                <div><strong>วันที่เอกสาร:</strong> <span className="font-mono">{header.doc_date}</span> ({lines.length} คัน)</div>
              </div>

              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-1 py-1 text-center">ลำดับ</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">เลขที่ใบสั่งขาย</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">วันที่ใบสั่งขาย</th>
                    <th className="border border-slate-400 px-1 py-1 text-left">ลูกค้า</th>
                    <th className="border border-slate-400 px-1 py-1 text-left">รุ่นรถ</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">เลขตัวถัง</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">ป้ายแดง</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">จังหวัด</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">ทะเบียน</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">ใบเสร็จ</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">วันที่ใบเสร็จ</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">ยอดใบสั่งขาย</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">ค่าจดทะเบียน</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">ค่าใช้จ่ายอื่น</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">รวมจ่ายจริง</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">ส่วนต่าง</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((ln) => (
                    <tr key={ln.seq_no}>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{ln.seq_no}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{ln.order_display}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{fmtYmdNum(ln.source_date_num)}</td>
                      <td className="border border-slate-300 px-1 py-1">{ln.customer_name || ln.customer_code}</td>
                      <td className="border border-slate-300 px-1 py-1">{ln.product_name || ln.product_code}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{ln.chassis_no}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{ln.red_plate_no || "-"}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center">{ln.province_name || ln.province_code}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{ln.plate_no || "-"}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">
                        {ln.receipt_book || ln.receipt_no ? `${ln.receipt_book}-${ln.receipt_no}` : "-"}
                      </td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono">{ln.receipt_date || "-"}</td>
                      <td className="border border-slate-300 px-1 py-1 text-right font-mono">{fmtMoney(ln.co_amt)}</td>
                      <td className="border border-slate-300 px-1 py-1 text-right font-mono">{fmtMoney(ln.reg_amt)}</td>
                      <td className="border border-slate-300 px-1 py-1 text-right font-mono">{fmtMoney(ln.other_amt)}</td>
                      <td className="border border-slate-300 px-1 py-1 text-right font-mono font-bold">{fmtMoney(ln.total_amt)}</td>
                      <td className="border border-slate-300 px-1 py-1 text-right font-mono">{fmtMoney(ln.margin_amt)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={11} className="border border-slate-400 px-2 py-1 text-right">
                      รวมทั้งสิ้น ({lines.length} คัน){header.thai_baht ? ` — ${header.thai_baht}` : ""}
                    </td>
                    <td className="border border-slate-400 px-1 py-1 text-right font-mono">{fmtMoney(header.total_co_amt)}</td>
                    <td className="border border-slate-400 px-1 py-1 text-right font-mono">{fmtMoney(header.total_reg_amt)}</td>
                    <td className="border border-slate-400 px-1 py-1 text-right font-mono">{fmtMoney(header.total_other_amt)}</td>
                    <td className="border border-slate-400 px-1 py-1 text-right font-mono">{fmtMoney(header.total_amount)}</td>
                    <td className="border border-slate-400 px-1 py-1 text-right font-mono">{fmtMoney(header.total_margin)}</td>
                  </tr>
                </tfoot>
              </table>

              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                <div><div className="border-t border-slate-400 pt-1">ผู้จัดทำ / ผู้เคลียร์เงิน</div></div>
                <div><div className="border-t border-slate-400 pt-1">ผู้ตรวจสอบ</div></div>
                <div><div className="border-t border-slate-400 pt-1">ผู้อนุมัติ</div></div>
              </div>
              <div className="text-center text-[11px] font-bold text-slate-600 pt-2">*** สิ้นสุดรายงาน ***</div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-white p-3.5 rounded border border-slate-200 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">ระบุข้อมูลเช็คจ่ายค่าจดทะเบียน</span>
                  {isPostedCheque && (
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded">
                      เช็คผ่านรายการบัญชีแล้ว (แก้ไขไม่ได้ — พิมพ์สำเนาได้อย่างเดียว)
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
                  <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานที่:</label>
                    <select value={placeCode} disabled={isPostedCheque} onChange={(e) => setPlaceCode(e.target.value)} className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100">
                      <option value="1">1 — ระยอง</option>
                      <option value="2">2 — ชลบุรี</option>
                      <option value="3">3 — กรุงเทพ</option>
                    </select>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เช็ค:</label>
                    <div className={cn("flex-1 min-w-0 rounded", invalidField === "chequeDate" && "ring-1 ring-rose-400 bg-rose-50")}>
                      <AS400DatePicker value={chequeDate} disabled={isPostedCheque} onChange={(v) => { setChequeDate(v); setInvalidField(""); setChqErr("") }} className="h-7 text-xs" />
                    </div>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เขตเช็ค:</label>
                    <select value={payInType} disabled={isPostedCheque} onChange={(e) => setPayInType(e.target.value)} className="h-7 flex-1 min-w-0 px-1.5 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100">
                      <option value="L">L — ในเขต</option>
                      <option value="U">U — ต่างจังหวัด</option>
                    </select>
                  </div>
                  <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ธนาคาร:</label>
                    <div className="flex-1 min-w-0">
                      <AS400LiveSearchInput
                        value={bankCode}
                        displayValue={bankCode ? `${bankCode}${selectedBankName ? ` — ${selectedBankName}` : ""}` : ""}
                        disabled={isPostedCheque}
                        onChange={(v) => { setBankCode(v.toUpperCase()); setInvalidField(""); setChqErr("") }}
                        onSelect={(opt) => { setBankCode(opt.code); setInvalidField(""); setChqErr("") }}
                        fetchOptions={fetchBankOptions}
                        placeholder="ค้นหารหัส/ชื่อธนาคาร"
                        inputClassName={cn("h-7 text-xs", invalidField === "bankCode" && "border-rose-400 bg-rose-50")}
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขที่เช็ค:</label>
                    <Input
                      value={chequeNo}
                      disabled={isPostedCheque}
                      maxLength={8}
                      onChange={(e) => { setChequeNo(e.target.value); setInvalidField(""); setChqErr("") }}
                      className={cn("h-7 flex-1 min-w-0 text-xs font-mono", invalidField === "chequeNo" && "border-rose-400 bg-rose-50")}
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <Button type="button" size="sm" disabled={savingChq || isPostedCheque} onClick={handleSaveCheque} className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      สร้างเช็ค
                    </Button>
                  </div>
                </div>
                {chqErr && (
                  <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{chqErr}</span>
                  </div>
                )}
              </div>

              {chequePrint ? (
                <div id={printId} className="bg-white p-8 rounded shadow-sm border-2 border-dashed border-slate-400 text-xs text-slate-900 space-y-5 max-w-2xl mx-auto">
                  <div className="flex justify-between items-start">
                    <div className="text-[11px] font-bold border border-slate-700 px-2 py-0.5">
                      ขีดคร่อมเข้าบัญชีผู้รับเงินเท่านั้น (A/C PAYEE ONLY)
                    </div>
                    <div className="font-mono text-sm font-bold">
                      วันที่ {chequePrint.cheque_day} {chequePrint.cheque_month_year_be}
                    </div>
                  </div>
                  <div className="space-y-2 pt-2">
                    <div className="text-sm">
                      <span className="text-slate-500 mr-2">สั่งจ่าย:</span>
                      <strong className="text-base">{chequePrint.payee_name} ////</strong>
                    </div>
                    <div className="text-sm">
                      <span className="text-slate-500 mr-2">จำนวนเงิน:</span>
                      <strong className="font-semibold">({chequePrint.thai_baht})</strong>
                    </div>
                    <div className="text-right font-mono text-base font-bold border-t border-slate-300 pt-2">
                      {fmtMoney(chequePrint.amount)}** บาท
                    </div>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-600 pt-2 border-t border-slate-200">
                    <span>ธนาคาร: {chequePrint.bank_code || bankCode} {chequePrint.bank_name || ""} ({payInType === "U" ? "ต่างจังหวัด" : "ในเขต"})</span>
                    <span className="font-mono">เลขที่เช็ค: {chequePrint.cheque_no} · เอกสาร: {header.doc_no}</span>
                  </div>
                </div>
              ) : (
                <div className="text-center text-xs text-slate-500 py-8">กรุณาระบุข้อมูลเช็คแล้วกดปุ่ม &quot;สร้างเช็ค&quot; เพื่อสร้างแบบพิมพ์เช็คจ่าย</div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t bg-slate-50 flex items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            disabled={tab === "cheque" && !chequePrint}
            className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white gap-1"
            onClick={() => printElement(printId, tab === "cheque" ? `เช็คจ่าย-${header.doc_no}` : `ใบเคลียร์เงิน-${header.doc_no}`)}
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์เอกสาร
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            ปิด (F3)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
