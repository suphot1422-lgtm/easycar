"use client"

import React, { useState } from "react"
import { AlertCircle, CheckCircle2, Printer, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AdvanceVoucherDetail, fmtMoney, getTodayDmy, Rgm210Options } from "./types"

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
  const [savingChq, setSavingChq] = useState(false)
  const [chequePrint, setChequePrint] = useState<{
    payee_name: string
    cheque_day: string
    cheque_month_year_be: string
    amount: number
    thai_baht: string
    bank_name: string
    cheque_no: string
  } | null>(null)

  const handleIssueCheque = async () => {
    setChequeErr("")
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
      const data = await res.json()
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:bg-white print:p-0">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col print:shadow-none print:border-0">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-xl print:hidden">
          <div className="flex items-center gap-2">
            <Button size="sm" variant={tab === "voucher" ? "default" : "outline"} onClick={() => setTab("voucher")}>
              ใบขออนุมัติเบิกเงินทดรองจ่าย
            </Button>
            {!detail.is_cancelled && (
              <Button size="sm" variant={tab === "cheque" ? "default" : "outline"} onClick={() => setTab("cheque")}>
                บันทึกและพิมพ์เช็คจ่าย
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> สั่งพิมพ์หน้านี้
            </Button>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto text-xs text-slate-900 space-y-4">
          {tab === "voucher" && (
            <div className="border border-slate-300 p-5 space-y-4 rounded">
              <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                <div>
                  <h2 className="text-base font-bold">{detail.company_name}</h2>
                  <p>สาขา {detail.branch_code} {detail.branch_name} · ประเภท: {detail.reg_type_label}</p>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold">ใบขออนุมัติเบิกเงินทดรองจ่ายค่าจดทะเบียน</div>
                  <div className="font-mono font-semibold">เลขที่ใบเบิก {detail.doc_no_fmt}</div>
                  <div>วันที่ {detail.doc_date}</div>
                </div>
              </div>

              <table className="w-full border border-slate-300 text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border px-2 py-1.5">ที่</th>
                    <th className="border px-2 py-1.5 text-left">รุ่นรถ</th>
                    <th className="border px-2 py-1.5">ใบคำขอ</th>
                    <th className="border px-2 py-1.5 text-left">เลขเครื่อง / คัสซี</th>
                    <th className="border px-2 py-1.5 text-left">ชื่อลูกค้า</th>
                    <th className="border px-2 py-1.5">ใบกำกับภาษี</th>
                    <th className="border px-2 py-1.5 text-right">ยอดตั้ง/รับจริง</th>
                    <th className="border px-2 py-1.5 text-right">ค่าทะเบียน</th>
                    <th className="border px-2 py-1.5 text-right">ค่าอื่นๆ</th>
                    <th className="border px-2 py-1.5 text-right">รวมขอเบิก</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it) => (
                    <tr key={it.seq}>
                      <td className="border px-2 py-1 text-center">{it.seq}</td>
                      <td className="border px-2 py-1">{it.model_name}</td>
                      <td className="border px-2 py-1 text-center font-mono">{it.cust_order_no}</td>
                      <td className="border px-2 py-1 font-mono">{it.engine_no} / {it.chassis_no}</td>
                      <td className="border px-2 py-1">{it.customer_name}</td>
                      <td className="border px-2 py-1 text-center">{it.tax_inv_no || "-"} {it.tax_inv_date ? `(${it.tax_inv_date})` : ""}</td>
                      <td className="border px-2 py-1 text-right">{fmtMoney(it.actual_amt)}</td>
                      <td className="border px-2 py-1 text-right">{fmtMoney(it.reg_amt)}</td>
                      <td className="border px-2 py-1 text-right">{fmtMoney(it.oth_amt)}</td>
                      <td className="border px-2 py-1 text-right font-semibold">{fmtMoney(it.total_amt)} {it.has_variance_flag ? "***" : ""}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={6} className="border px-2 py-2">รวมทั้งสิ้น ({detail.totals.vehicle_count} คัน) — {detail.totals.thai_baht}</td>
                    <td className="border px-2 py-2 text-right">{fmtMoney(detail.totals.actual_total)}</td>
                    <td className="border px-2 py-2 text-right">{fmtMoney(detail.totals.reg_total)}</td>
                    <td className="border px-2 py-2 text-right">{fmtMoney(detail.totals.oth_total)}</td>
                    <td className="border px-2 py-2 text-right">{fmtMoney(detail.totals.grand_total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {tab === "cheque" && (
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3 print:hidden">
                <h4 className="font-bold text-slate-800">ข้อมูลเช็คจ่ายเงินทดรอง (ยอดเบิก {fmtMoney(detail.totals.grand_total)} บาท)</h4>
                {chequeErr && (
                  <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" /><span>{chequeErr}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">สถานที่จดทะเบียน</label>
                    <select value={place} onChange={(e) => setPlace(e.target.value)} className="w-full h-9 border rounded px-2 bg-white">
                      {options.places.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">วันที่หน้าเช็ค</label>
                    <AS400DatePicker value={chequeDate} onChange={setChequeDate} className="w-full" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">เขตเช็ค</label>
                    <select value={payInType} onChange={(e) => setPayInType(e.target.value)} className="w-full h-9 border rounded px-2 bg-white">
                      <option value="L">ในเขต</option>
                      <option value="U">ต่างจังหวัด</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">ธนาคาร</label>
                    <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className="w-full h-9 border rounded px-2 bg-white">
                      <option value="">-- เลือกธนาคาร --</option>
                      {options.banks.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">เลขที่เช็ค</label>
                    <Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} className="h-9 text-xs font-mono" />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleIssueCheque} disabled={savingChq}>
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> {savingChq ? "กำลังบันทึกเช็ค..." : "บันทึกและสร้างหน้าเช็ค"}
                  </Button>
                </div>
              </div>

              {chequePrint && (
                <div className="border-2 border-dashed border-slate-400 p-6 rounded-lg space-y-3 bg-white">
                  <div className="flex justify-between font-semibold">
                    <span>ขีดคร่อมเข้าบัญชีผู้รับเงินเท่านั้น</span>
                    <span>วันที่ {chequePrint.cheque_day} {chequePrint.cheque_month_year_be}</span>
                  </div>
                  <p>จ่าย: <strong>{chequePrint.payee_name} ////</strong></p>
                  <p>จำนวนเงิน: <strong>({chequePrint.thai_baht})</strong> — <span className="font-mono font-bold">{fmtMoney(chequePrint.amount)}** บาท</span></p>
                  <p className="text-slate-500">ธนาคาร: {chequePrint.bank_name} · เลขที่เช็ค: {chequePrint.cheque_no}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
