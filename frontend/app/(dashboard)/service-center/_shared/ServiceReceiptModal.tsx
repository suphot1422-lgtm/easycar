"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle, Printer, Search, Trash2 } from "lucide-react"
import { ServiceOptions, fmtMoney, getTodayCeDmy } from "./service-utils"
import { ReceiptDetail } from "./ServiceReceiptPrintModal"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

interface Props {
  open: boolean
  mode: "mrm130" | "mrm260"
  options: ServiceOptions
  detail: ReceiptDetail | null
  onClose: () => void
  onSaved: (saved: ReceiptDetail) => void
  onOpenPrint: (d: ReceiptDetail) => void
}

export function ServiceReceiptModal({ open, mode, options, detail, onClose, onSaved, onOpenPrint }: Props) {
  const is415 = mode === "mrm260"
  const isView = Boolean(detail)
  const endpoint = is415 ? "/api/v1/service-center/mrm260" : "/api/v1/service-center/mrm130"

  const [companyCode, setCompanyCode] = useState(is415 ? "88" : "99")
  const [branchCode, setBranchCode] = useState("00")
  const [receiptDate, setReceiptDate] = useState(getTodayCeDmy)
  const [nextNo, setNextNo] = useState("")
  const [payType, setPayType] = useState("1")
  const [customerCode, setCustomerCode] = useState(is415 ? "2880088" : "2992299")
  const [customerName, setCustomerName] = useState("")
  const [address1, setAddress1] = useState("")
  const [address2, setAddress2] = useState("")
  const [taxId, setTaxId] = useState("")
  const [payMethod, setPayMethod] = useState("1")
  const [bankCode, setBankCode] = useState("SBH")
  const [chequeNo, setChequeNo] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [checkArea, setCheckArea] = useState("L")
  const [amount, setAmount] = useState("")

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)

  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custQuery, setCustQuery] = useState("")
  const [custResults, setCustResults] = useState<{ code: string; name: string; addr1: string; addr2: string }[]>([])

  useEffect(() => {
    if (!open) return
    setFormError(null)
    setConfirmCancelOpen(false)
    if (detail) return
    setCompanyCode(is415 ? "88" : "99")
    setBranchCode("00")
    setReceiptDate(getTodayCeDmy())
    setPayType("1")
    setCustomerCode(is415 ? "2880088" : "2992299")
    setCustomerName("")
    setAddress1("")
    setAddress2("")
    setTaxId("")
    setPayMethod("1")
    setBankCode("SUR")
    setChequeNo("")
    setDueDate("")
    setCheckArea("L")
    setAmount("")
  }, [open, detail, is415])

  useEffect(() => {
    if (!open || isView) return
    const qs = new URLSearchParams({ company_code: is415 ? "88" : companyCode, branch_code: branchCode, receipt_date: receiptDate })
    fetch(`${API_BASE}${endpoint}/next-no?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setNextNo(d.next_receipt_no || ""))
      .catch(() => {})
  }, [open, isView, is415, companyCode, branchCode, receiptDate, endpoint])

  useEffect(() => {
    if (!custModalOpen) return
    const t = setTimeout(() => {
      fetch(`${API_BASE}/api/v1/service-center/mrm110/obss-customers?search=${encodeURIComponent(custQuery)}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setCustResults(Array.isArray(d.items) ? d.items : []))
        .catch(() => setCustResults([]))
    }, 150)
    return () => clearTimeout(t)
  }, [custModalOpen, custQuery])

  if (!open) return null

  const filteredBranches = options.branches.filter((b) => !b.company_code || b.company_code === (is415 ? "88" : companyCode))

  const handleSave = async () => {
    setFormError(null)
    const amtNum = parseFloat(amount)
    if (!customerName.trim()) { setFormError("กรุณาระบุชื่อลูกค้า"); return }
    if (!address1.trim()) { setFormError("กรุณาระบุที่อยู่บรรทัดที่ 1"); return }
    if (!amtNum || amtNum <= 0) { setFormError("กรุณาระบุจำนวนเงินรับมากกว่า 0"); return }
    setSaving(true)
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: is415 ? "88" : companyCode,
          branch_code: branchCode,
          receipt_date: receiptDate,
          pay_type: payType,
          customer_code: is415 ? (payType === "1" ? "2880088" : "2880099") : customerCode.trim() || "2992299",
          customer_name: customerName.trim(),
          address_1: address1.trim(),
          address_2: address2.trim(),
          tax_id: taxId.trim(),
          pay_method: payMethod,
          bank_code: bankCode,
          cheque_no: payMethod === "2" || payMethod === "3" ? chequeNo.trim() : "",
          due_date: payMethod === "2" || payMethod === "3" ? dueDate.trim() : "",
          check_area: payMethod === "2" || payMethod === "3" ? checkArea : "",
          amount: amtNum,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "บันทึกใบรับเงินไม่สำเร็จ")
      onSaved(data)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกใบรับเงินไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const handleCancelReceipt = async () => {
    if (!detail) return
    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch(
        `${API_BASE}${endpoint}/${detail.year}/${encodeURIComponent(detail.company_code)}/${encodeURIComponent(detail.branch_code)}/${detail.receipt_no_int}/cancel`,
        { method: "POST" }
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ยกเลิกใบรับเงินไม่สำเร็จ")
      setConfirmCancelOpen(false)
      onSaved({ ...detail, status: "I", is_cancellable: false })
    } catch (err) {
      setConfirmCancelOpen(false)
      setFormError(err instanceof Error ? err.message : "ยกเลิกใบรับเงินไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const INPUT = "h-7 w-full px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100"
  const LBL = "block text-[11px] font-semibold text-slate-600 mb-0.5"

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-4xl overflow-hidden text-xs">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {isView
                  ? `รายละเอียดใบรับเงินเลขที่ ${detail?.print_no}`
                  : is415 ? "บันทึกใบรับเงินอื่นๆ ใหม่" : "บันทึกใบรับเงินมัดจำล่วงหน้าใหม่"}
              </h2>
              {isView && (
                <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${detail?.status === "A" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  {detail?.status === "A" ? "ปกติ" : "ยกเลิกแล้ว"}
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              เลขที่ใบรับเงิน: <strong className="text-red-700">{isView ? detail?.receipt_no : (nextNo || "-")}</strong>
            </span>
          </div>

          <div className="p-4 space-y-3 max-h-[76vh] overflow-auto">
            {isView && detail ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded border border-slate-200">
                  <div><span className="text-slate-500">บริษัท:</span> <strong>{detail.company_code} — {detail.company_name}</strong></div>
                  <div><span className="text-slate-500">สาขา:</span> <strong>{detail.branch_code} — {detail.branch_name}</strong></div>
                  <div><span className="text-slate-500">วันที่รับเงิน:</span> <strong className="font-mono">{detail.receipt_date}</strong></div>
                  <div><span className="text-slate-500">ประเภทเงินรับ:</span> <strong>{detail.pay_type_label}</strong></div>
                  <div className="col-span-2"><span className="text-slate-500">ลูกค้า:</span> <strong>{detail.customer_code} {detail.customer_name}</strong></div>
                  <div><span className="text-slate-500">เลขผู้เสียภาษี:</span> <strong className="font-mono">{detail.tax_id || "-"}</strong></div>
                  <div><span className="text-slate-500">จำนวนเงิน:</span> <strong className="font-mono text-blue-700">{fmtMoney(detail.amount)} บาท</strong></div>
                  <div className="col-span-2"><span className="text-slate-500">ที่อยู่:</span> {[detail.address_1, detail.address_2].filter(Boolean).join(" ") || "-"}</div>
                  <div><span className="text-slate-500">วิธีชำระ:</span> <strong>{detail.pay_method_label}</strong></div>
                  <div><span className="text-slate-500">ธนาคาร/เลขเช็ค:</span> <strong className="font-mono">{detail.bank_code} {detail.cheque_no}</strong></div>
                </div>
                {detail.gl_entries.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-slate-700 mb-1">รายการลงบัญชีแยกประเภท</div>
                    <table className="w-full text-xs border border-slate-200 rounded">
                      <thead className="bg-slate-100 text-slate-600">
                        <tr>
                          <th className="py-1 px-2 text-center w-12">ลำดับ</th>
                          <th className="py-1 px-2 text-left">รหัสบัญชี</th>
                          <th className="py-1 px-2 text-left">ชื่อบัญชี</th>
                          <th className="py-1 px-2 text-center">รหัสย่อย</th>
                          <th className="py-1 px-2 text-right">เดบิต</th>
                          <th className="py-1 px-2 text-right">เครดิต</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.gl_entries.map((g) => (
                          <tr key={g.seq}>
                            <td className="py-1 px-2 text-center font-mono">{g.seq}</td>
                            <td className="py-1 px-2 font-mono">{g.account_code}</td>
                            <td className="py-1 px-2">{g.account_name || "-"}</td>
                            <td className="py-1 px-2 text-center font-mono">{g.prefix}</td>
                            <td className="py-1 px-2 text-right font-mono">{g.dcr === "D" ? fmtMoney(g.amount) : "-"}</td>
                            <td className="py-1 px-2 text-right font-mono">{g.dcr === "C" ? fmtMoney(g.amount) : "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className={LBL}>บริษัท</label>
                  <select disabled={is415} value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("00") }} className={INPUT}>
                    {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LBL}>สาขา</label>
                  <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className={INPUT}>
                    {filteredBranches.map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LBL}>วันที่รับเงิน (วว/ดด/ปป) *</label>
                  <input type="text" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} className={`${INPUT} font-mono`} />
                </div>
                <div>
                  <label className={LBL}>ประเภทรายรับ</label>
                  <select
                    value={payType}
                    onChange={(e) => {
                      setPayType(e.target.value)
                      if (is415) setCustomerCode(e.target.value === "1" ? "2880088" : "2880099")
                    }}
                    className={INPUT}
                  >
                    {is415 ? (
                      <><option value="1">1 — น้ำมันดำ</option><option value="2">2 — อื่นๆ</option></>
                    ) : (
                      <><option value="1">1 — มัดจำค่าอะไหล่</option><option value="2">2 — ค่าบริการส่วนเกิน</option></>
                    )}
                  </select>
                </div>
                <div>
                  <label className={LBL}>รหัสลูกค้า</label>
                  <div className="flex gap-1">
                    <input type="text" disabled={is415} value={customerCode} onChange={(e) => setCustomerCode(e.target.value)} className={`${INPUT} font-mono`} />
                    {!is415 && (
                      <button type="button" onClick={() => { setCustQuery(""); setCustModalOpen(true) }} className="h-7 px-2 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer shrink-0">
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className={LBL}>เลขประจำตัวผู้เสียภาษี</label>
                  <input type="text" value={taxId} onChange={(e) => setTaxId(e.target.value)} maxLength={13} className={`${INPUT} font-mono`} />
                </div>
                <div className="sm:col-span-3">
                  <label className={LBL}>ชื่อลูกค้า *</label>
                  <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} maxLength={50} className={INPUT} />
                </div>
                <div className="sm:col-span-2">
                  <label className={LBL}>ที่อยู่บรรทัดที่ 1 *</label>
                  <input type="text" value={address1} onChange={(e) => setAddress1(e.target.value)} maxLength={50} className={INPUT} />
                </div>
                <div>
                  <label className={LBL}>ที่อยู่บรรทัดที่ 2</label>
                  <input type="text" value={address2} onChange={(e) => setAddress2(e.target.value)} maxLength={50} className={INPUT} />
                </div>
                <div>
                  <label className={LBL}>วิธีชำระเงิน *</label>
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={INPUT}>
                    <option value="1">1 — เงินสด</option>
                    <option value="2">2 — เงินโอน</option>
                    <option value="3">3 — เช็ค</option>
                    <option value="4">4 — บัตรเครดิต</option>
                  </select>
                </div>
                <div>
                  <label className={LBL}>ธนาคาร *</label>
                  <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={INPUT}>
                    {options.banks.map((bk) => <option key={bk.code} value={bk.code}>{bk.code} — {bk.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LBL}>จำนวนเงินรับ (บาท) *</label>
                  <AS400AmountInput value={parseFloat(amount) || 0} onChange={(val) => setAmount(String(val))} className={`${INPUT} text-right font-mono font-bold`} />
                </div>
                {(payMethod === "2" || payMethod === "3") && (
                  <>
                    <div>
                      <label className={LBL}>เลขที่เช็ค / อ้างอิง *</label>
                      <input type="text" value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} maxLength={8} className={`${INPUT} font-mono`} />
                    </div>
                    <div>
                      <label className={LBL}>วันที่ครบกำหนด (วว/ดด/ปป) *</label>
                      <input type="text" value={dueDate} onChange={(e) => setDueDate(e.target.value)} placeholder="วว/ดด/ปป" className={`${INPUT} font-mono`} />
                    </div>
                    <div>
                      <label className={LBL}>เขตเช็ค *</label>
                      <select value={checkArea} onChange={(e) => setCheckArea(e.target.value)} className={INPUT}>
                        <option value="L">ในเขต</option>
                        <option value="U">ต่างจังหวัด</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}

            {formError && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <div>
              {isView && detail?.status === "A" && (
                <button
                  type="button"
                  disabled={!detail.is_cancellable || saving}
                  onClick={() => setConfirmCancelOpen(true)}
                  title={detail.is_cancellable ? "ยกเลิกใบรับเงิน" : "เอกสารถูกนำไปตัดยอดแล้ว ไม่สามารถยกเลิกได้"}
                  className="h-7 px-3 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{detail.is_cancellable ? "ยกเลิกใบรับเงิน" : "ตัดยอดแล้ว (ยกเลิกไม่ได้)"}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isView && detail?.status === "A" && (
                <button type="button" onClick={() => onOpenPrint(detail)} className="h-7 px-3 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer">
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ใบเสร็จ</span>
                </button>
              )}
              <button type="button" onClick={onClose} className="h-7 px-3 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer">
                ปิด (F12)
              </button>
              {!isView && (
                <button type="button" disabled={saving} onClick={handleSave} className="h-7 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                  {saving ? "กำลังบันทึก..." : "บันทึกและลงบัญชี"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {confirmCancelOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-bold text-rose-900">ยืนยันการยกเลิกใบรับเงิน</h3>
            </div>
            <div className="p-4 text-slate-700">
              ต้องการยกเลิกใบรับเงินเลขที่ <strong className="font-mono text-rose-700">{detail?.print_no}</strong> และลบรายการลงบัญชีแยกประเภทของเอกสารนี้ใช่หรือไม่?
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmCancelOpen(false)} className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold cursor-pointer">ไม่ใช่</button>
              <button type="button" disabled={saving} onClick={handleCancelReceipt} className="h-7 px-3.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">ยืนยันยกเลิก</button>
            </div>
          </div>
        </div>
      )}

      {custModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3">
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">ค้นหาข้อมูลลูกค้า</h3>
              <input type="text" autoFocus value={custQuery} onChange={(e) => setCustQuery(e.target.value)} placeholder="ค้นหารหัสหรือชื่อลูกค้า..." className="h-7 w-64 px-2 rounded border border-slate-300 text-xs" />
            </div>
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-100 border-b">
                  <tr><th className="py-1.5 px-3 text-left w-28">รหัส</th><th className="py-1.5 px-3 text-left">ชื่อลูกค้า</th><th className="py-1.5 px-3 text-left">ที่อยู่</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {custResults.map((c) => (
                    <tr key={c.code} onClick={() => { setCustomerCode(c.code); setCustomerName(c.name); setAddress1(c.addr1); setAddress2(c.addr2); setCustModalOpen(false) }} className="hover:bg-blue-50/50 cursor-pointer">
                      <td className="py-1.5 px-3 font-mono font-bold text-red-700">{c.code}</td>
                      <td className="py-1.5 px-3 font-medium">{c.name}</td>
                      <td className="py-1.5 px-3 text-slate-500">{c.addr1}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t flex justify-end">
              <button type="button" onClick={() => setCustModalOpen(false)} className="h-7 px-3 rounded border border-slate-300 bg-white text-xs font-semibold cursor-pointer">ปิด</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
