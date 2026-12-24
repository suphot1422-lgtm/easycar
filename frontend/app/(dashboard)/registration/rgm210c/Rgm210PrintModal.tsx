"use client"

import React, { useCallback, useEffect, useState } from "react"
import { AlertCircle, CheckCircle2, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { printElement } from "@/lib/print-utils"
import { cn } from "@/lib/utils"
import { AdvanceVoucherDetail, ChequePrintData, fmtMoney, getTodayDmy, Rgm210Options } from "./types"

interface Props {
  detail: AdvanceVoucherDetail
  options: Rgm210Options
  onClose: () => void
}

export function Rgm210PrintModal({ detail, options, onClose }: Props) {
  const [tab, setTab] = useState<"voucher" | "cheque">("voucher")
  const [place, setPlace] = useState("1")
  const [chequeDate, setChequeDate] = useState(detail.cheque?.cheque_date || getTodayDmy())
  const [payInType, setPayInType] = useState(detail.cheque?.pay_in_type || "L")
  const [bankCode, setBankCode] = useState(detail.cheque?.bank_code || "")
  const [chequeNo, setChequeNo] = useState(detail.cheque?.cheque_no || "")
  const [chequeErr, setChequeErr] = useState("")
  const [invalidField, setInvalidField] = useState<string>("")
  const [savingChq, setSavingChq] = useState(false)
  const [chequePrint, setChequePrint] = useState<ChequePrintData | null>(detail.cheque_print || null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "Escape") {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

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

  const selectedBankName = options.banks.find((b) => b.code === bankCode)?.name || detail.cheque?.bank_name || ""
  const isPostedCheque = Boolean(detail.cheque?.is_posted)

  const handleIssueCheque = async () => {
    setChequeErr("")
    setInvalidField("")
    if (!chequeDate.trim()) {
      setInvalidField("chequeDate")
      return setChequeErr("กรุณาระบุวันที่หน้าเช็ค")
    }
    if (!bankCode.trim()) {
      setInvalidField("bankCode")
      return setChequeErr("กรุณาเลือกธนาคาร")
    }
    if (!chequeNo.trim()) {
      setInvalidField("chequeNo")
      return setChequeErr("กรุณาระบุเลขที่เช็ค")
    }
    setSavingChq(true)
    try {
      const res = await fetch(
        `/api/v1/registration/rgm210c/vouchers/${detail.yar}/${detail.company_code}/${detail.branch_code}/${detail.doc_no}/cheque`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            place,
            cheque_date: chequeDate,
            pay_in_type: payInType,
            bank_code: bankCode,
            cheque_no: chequeNo,
          }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setChequeErr(data.detail || "ไม่สามารถบันทึกข้อมูลเช็คได้")
        setSavingChq(false)
        return
      }
      setChequePrint(data.cheque_print)
    } catch {
      setChequeErr("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSavingChq(false)
    }
  }

  const printId = `rgm210-print-${detail.doc_no}-${tab}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" className="h-7 text-xs" variant={tab === "voucher" ? "default" : "outline"} onClick={() => setTab("voucher")}>
              ใบขออนุมัติเบิกเงินทดรองจ่าย
            </Button>
            {!detail.is_cancelled && (
              <Button type="button" size="sm" className="h-7 text-xs" variant={tab === "cheque" ? "default" : "outline"} onClick={() => setTab("cheque")}>
                บันทึกและพิมพ์เช็คจ่าย
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
              disabled={tab === "cheque" && !chequePrint}
              onClick={() => printElement(printId, `${tab === "cheque" ? "เช็คจ่ายใบเบิก" : "ใบเบิกเงินทดรองจ่าย"} ADV-${detail.doc_no_fmt}`)}
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์เอกสาร
            </Button>
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>
              ปิด (F3)
            </Button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto text-xs text-slate-900 space-y-4 bg-slate-100">
          {tab === "voucher" && (
            <div id={printId} className="border border-slate-300 p-5 space-y-3 rounded bg-white">
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                <div>
                  <h2 className="text-base font-bold">{detail.company_name}</h2>
                  <div className="text-sm font-semibold">ใบขออนุมัติเบิกเงินทดรองจ่ายค่าจดทะเบียน</div>
                  <p className="text-[11px] text-slate-700 mt-1">
                    บริษัท {detail.company_code} · สาขา {detail.branch_code} — {detail.branch_name} · ประเภท: {detail.reg_type} — {detail.reg_type_label}
                  </p>
                </div>
                <div className="text-right font-mono text-[11px] space-y-0.5">
                  <div>เลขที่ใบสำคัญ: <strong>ADV-{detail.doc_no_fmt}</strong></div>
                  <div>วันที่เอกสาร: {detail.doc_date}</div>
                  <div>จำนวนรถ: {detail.totals.vehicle_count} คัน</div>
                </div>
              </div>

              <table className="w-full border border-slate-400 text-[11px] border-collapse">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ที่</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">รุ่นรถ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ใบคำขอ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">เลขเครื่อง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">เลขตัวถัง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-left">ชื่อลูกค้า</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">ใบกำกับภาษี</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-center">วันที่ใบกำกับ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">ยอดตั้ง/รับจริง</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">ค่าทะเบียน</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">ค่าอื่นๆ</th>
                    <th className="border border-slate-400 px-1.5 py-1 text-right">รวมขอเบิก</th>
                    <th className="border border-slate-400 px-1 py-1 text-center">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it) => (
                    <tr key={it.seq}>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{it.seq}</td>
                      <td className="border border-slate-300 px-1.5 py-1">{it.model_name}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{it.cust_order_no}</td>
                      <td className="border border-slate-300 px-1.5 py-1 font-mono">{it.engine_no}</td>
                      <td className="border border-slate-300 px-1.5 py-1 font-mono">{it.chassis_no}</td>
                      <td className="border border-slate-300 px-1.5 py-1">{it.customer_name}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{it.tax_inv_no || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-mono">{it.tax_inv_date || "-"}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(it.actual_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(it.reg_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono">{fmtMoney(it.oth_amt)}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono font-semibold">{fmtMoney(it.total_amt)}</td>
                      <td className="border border-slate-300 px-1 py-1 text-center font-mono font-bold">{it.has_variance_flag ? "***" : ""}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-800">
                    <td colSpan={8} className="border border-slate-400 px-2 py-1.5">
                      รวมทั้งสิ้น ({detail.totals.vehicle_count} คัน) — ({detail.totals.thai_baht})
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(detail.totals.actual_total)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(detail.totals.reg_total)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(detail.totals.oth_total)}</td>
                    <td className="border border-slate-400 px-1.5 py-1.5 text-right font-mono">{fmtMoney(detail.totals.grand_total)}</td>
                    <td className="border border-slate-400 px-1 py-1.5 text-right font-mono">{fmtMoney((detail.totals.actual_total || 0) - (detail.totals.grand_total || 0))}</td>
                  </tr>
                </tbody>
              </table>
              <div className="grid grid-cols-3 gap-8 pt-8 text-center text-[11px] text-slate-700">
                <div><div className="border-b border-dotted border-slate-500 pb-6 mb-1" /><div>ผู้จัดทำ</div></div>
                <div><div className="border-b border-dotted border-slate-500 pb-6 mb-1" /><div>ผู้ตรวจสอบ</div></div>
                <div><div className="border-b border-dotted border-slate-500 pb-6 mb-1" /><div>ผู้อนุมัติ</div></div>
              </div>
              <div className="pt-2 text-center text-[10px] text-slate-500">*** สิ้นสุดรายงาน ***</div>
            </div>
          )}

          {tab === "cheque" && (
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-lg p-3.5 bg-white space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-800">ข้อมูลเช็คจ่ายเงินทดรอง (ยอดเบิก {fmtMoney(detail.totals.grand_total)} บาท)</h4>
                  {isPostedCheque && <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">เช็คผ่านรายการแล้ว (พิมพ์ซ้ำได้อย่างเดียว)</span>}
                </div>
                {chequeErr && (
                  <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" /><span>{chequeErr}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สถานที่:</label>
                    <select disabled={isPostedCheque} value={place} onChange={(e) => setPlace(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs disabled:bg-slate-100">
                      {options.places.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.name}</option>)}
                    </select>
                  </div>
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เช็ค:</label>
                    <div className={cn("flex-1 min-w-0 rounded", invalidField === "chequeDate" && "ring-1 ring-rose-400 bg-rose-50")}>
                      <AS400DatePicker disabled={isPostedCheque} value={chequeDate} onChange={(v) => { setChequeDate(v); setInvalidField("") }} className="w-full h-7 text-xs" />
                    </div>
                  </div>
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เขตเช็ค:</label>
                    <select disabled={isPostedCheque} value={payInType} onChange={(e) => setPayInType(e.target.value)} className="h-7 flex-1 min-w-0 border border-slate-300 rounded px-2 bg-white text-xs disabled:bg-slate-100">
                      <option value="L">ในเขต</option>
                      <option value="U">ต่างจังหวัด</option>
                    </select>
                  </div>
                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ธนาคาร:</label>
                    <div className="flex-1 min-w-0">
                      <AS400LiveSearchInput
                        disabled={isPostedCheque}
                        value={bankCode}
                        displayValue={selectedBankName ? `${bankCode} — ${selectedBankName}` : bankCode}
                        onChange={(v) => { setBankCode(v); setInvalidField("") }}
                        onSelect={(opt) => { setBankCode(opt.code); setInvalidField("") }}
                        fetchOptions={fetchBankOptions}
                        maxLength={3}
                        placeholder="พิมพ์รหัสหรือชื่อธนาคาร..."
                        inputClassName={cn("h-7 text-xs", invalidField === "bankCode" && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300")}
                      />
                    </div>
                  </div>
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขที่เช็ค:</label>
                    <Input
                      disabled={isPostedCheque}
                      value={chequeNo}
                      maxLength={8}
                      onChange={(e) => { setChequeNo(e.target.value); setInvalidField("") }}
                      className={cn("h-7 flex-1 min-w-0 text-xs font-mono", invalidField === "chequeNo" && "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300")}
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <Button type="button" size="sm" className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white" onClick={handleIssueCheque} disabled={savingChq || isPostedCheque}>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {savingChq ? "บันทึก..." : "สร้างเช็ค"}
                    </Button>
                  </div>
                </div>
              </div>

              {chequePrint && (
                <div id={printId} className="border-2 border-dashed border-slate-400 p-6 rounded-lg space-y-3 bg-white max-w-3xl mx-auto">
                  <div className="flex justify-between font-semibold">
                    <div>
                      <div className="border-y border-slate-800 px-2 py-0.5 inline-block text-[11px]">ขีดคร่อมเข้าบัญชีผู้รับเงินเท่านั้น</div>
                    </div>
                    <span>วันที่ {chequePrint.cheque_day} {chequePrint.cheque_month_year_be}</span>
                  </div>
                  <p className="text-sm">สั่งจ่าย: <strong>{chequePrint.payee_name} ////</strong></p>
                  <p className="text-sm">จำนวนเงิน: <strong>({chequePrint.thai_baht})</strong> — <span className="font-mono font-bold">{fmtMoney(chequePrint.amount)}** บาท</span></p>
                  <p className="text-slate-600 border-t pt-2">ธนาคาร: {chequePrint.bank_name} · เลขที่เช็ค: <span className="font-mono font-semibold">{chequePrint.cheque_no}</span> · เลขที่ใบเบิก: <span className="font-mono">ADV-{detail.doc_no_fmt}</span></p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
