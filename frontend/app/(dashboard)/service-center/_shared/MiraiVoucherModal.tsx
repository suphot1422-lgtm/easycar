"use client"

import React, { useEffect, useState } from "react"
import { AlertCircle } from "lucide-react"
import { fmtMoney } from "./service-utils"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

export interface MiraiVoucherItem {
  year: number
  company_code: string
  branch_code: string
  doc_no: string
  doc_date: string
  party_code: string
  party_name: string
  ref_no: string
  rec_date: string
  before_vat: number
  vat_amt: number
  total_amt: number
  cost_amt: number
  parts_cost: number
  acc_cost: number
  sale_type: string
  status: string
}

interface Props {
  open: boolean
  prog: "mrm210" | "mrm220" | "mrm230" | "mrm240"
  companyCode: string
  branchCode: string
  defaultDate: string
  defaultSaleType: string
  isLocked: boolean
  editItem: MiraiVoucherItem | null
  onClose: () => void
  onSaved: () => void
}

export function MiraiVoucherModal({
  open, prog, companyCode, branchCode, defaultDate, defaultSaleType, isLocked, editItem, onClose, onSaved,
}: Props) {
  const isSales = prog === "mrm210" || prog === "mrm220"
  const partyLbl = isSales ? "ลูกค้า" : "ผู้จำหน่าย"
  const refLbl = prog === "mrm240" ? "เลขที่ใบสั่งซ่อม" : "เลขที่ใบกำกับภาษีอ้างอิง"

  const [docNo, setDocNo] = useState("")
  const [docDate, setDocDate] = useState("")
  const [recDate, setRecDate] = useState("")
  const [partyCode, setPartyCode] = useState("")
  const [partyName, setPartyName] = useState("")
  const [refNo, setRefNo] = useState("")
  const [saleType, setSaleType] = useState("1")
  const [befVat, setBefVat] = useState("0")
  const [vatAmt, setVatAmt] = useState("0")
  const [costAmt, setCostAmt] = useState("0")
  const [partsCost, setPartsCost] = useState("0")
  const [accCost, setAccCost] = useState("0")
  const [status, setStatus] = useState("A")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFormError(null)
    if (editItem) {
      setDocNo(editItem.doc_no)
      setDocDate(editItem.doc_date)
      setRecDate(editItem.rec_date)
      setPartyCode(editItem.party_code)
      setPartyName(editItem.party_name)
      setRefNo(editItem.ref_no)
      setSaleType(editItem.sale_type || "1")
      setBefVat(String(editItem.before_vat))
      setVatAmt(String(editItem.vat_amt))
      setCostAmt(String(editItem.cost_amt))
      setPartsCost(String(editItem.parts_cost))
      setAccCost(String(editItem.acc_cost))
      setStatus(editItem.status || "A")
    } else {
      setDocNo("")
      setDocDate(defaultDate)
      setRecDate(defaultDate)
      setPartyCode("")
      setPartyName("")
      setRefNo("")
      setSaleType(defaultSaleType || "1")
      setBefVat("0")
      setVatAmt("0")
      setCostAmt("0")
      setPartsCost("0")
      setAccCost("0")
      setStatus("A")
    }
  }, [open, editItem, defaultDate, defaultSaleType])

  if (!open) return null

  const totalCalc = (parseFloat(befVat) || 0) + (parseFloat(vatAmt) || 0)

  const handleSave = async () => {
    setFormError(null)
    if (!docNo.trim()) { setFormError("กรุณาระบุเลขที่เอกสาร"); return }
    if (!docDate.trim()) { setFormError("กรุณาระบุวันที่เอกสาร"); return }
    if (!partyName.trim()) { setFormError(`กรุณาระบุชื่อ${partyLbl}`); return }
    setSaving(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/service-center/${prog}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: editItem?.company_code || companyCode,
          branch_code: editItem?.branch_code || (branchCode === "ALL" ? "00" : branchCode),
          doc_no: docNo.trim(),
          doc_date: docDate.trim(),
          rec_date: recDate.trim() || docDate.trim(),
          party_code: partyCode.trim(),
          party_name: partyName.trim(),
          ref_no: refNo.trim(),
          sale_type: saleType,
          before_vat: parseFloat(befVat) || 0,
          vat_amt: parseFloat(vatAmt) || 0,
          cost_amt: parseFloat(costAmt) || 0,
          parts_cost: parseFloat(partsCost) || 0,
          acc_cost: parseFloat(accCost) || 0,
          status,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "บันทึกข้อมูลไม่สำเร็จ")
      onSaved()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const INPUT = "h-7 w-full px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-100"
  const LBL = "block text-[11px] font-semibold text-slate-600 mb-0.5"

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            {editItem ? `แก้ไขเอกสารเลขที่ ${editItem.doc_no}` : "เพิ่มรายการเอกสารใหม่"}
          </h2>
          <div className="flex items-center bg-white p-0.5 rounded border border-slate-300 h-7">
            <button type="button" onClick={() => setStatus("A")} className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${status === "A" ? "bg-emerald-600 text-white" : "text-slate-600"}`}>ปกติ</button>
            <button type="button" onClick={() => setStatus("I")} className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer ${status === "I" ? "bg-rose-600 text-white" : "text-slate-600"}`}>ยกเลิก</button>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={LBL}>เลขที่เอกสาร *</label>
            <input type="text" disabled={Boolean(editItem)} value={docNo} onChange={(e) => setDocNo(e.target.value)} maxLength={15} className={`${INPUT} font-mono`} />
          </div>
          <div>
            <label className={LBL}>วันที่เอกสาร (วว/ดด/ปป) *</label>
            <input type="text" disabled={prog === "mrm210"} value={docDate} onChange={(e) => setDocDate(e.target.value)} className={`${INPUT} font-mono`} />
          </div>
          <div>
            <label className={LBL}>รหัส{partyLbl}</label>
            <input type="text" value={partyCode} onChange={(e) => setPartyCode(e.target.value)} maxLength={14} className={`${INPUT} font-mono`} />
          </div>
          <div>
            <label className={LBL}>{refLbl}</label>
            <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} maxLength={15} className={`${INPUT} font-mono`} />
          </div>
          <div className="sm:col-span-2">
            <label className={LBL}>ชื่อ{partyLbl} *</label>
            <input type="text" value={partyName} onChange={(e) => setPartyName(e.target.value)} maxLength={80} className={INPUT} />
          </div>
          {prog === "mrm210" && (
            <div>
              <label className={LBL}>ประเภทการขาย</label>
              <select value={saleType} onChange={(e) => setSaleType(e.target.value)} className={INPUT}>
                <option value="1">1 — เงินสด</option>
                <option value="2">2 — เงินเชื่อ</option>
              </select>
            </div>
          )}
          {(prog === "mrm230" || prog === "mrm240") && (
            <div>
              <label className={LBL}>วันที่รับเอกสาร (วว/ดด/ปป)</label>
              <input type="text" value={recDate} onChange={(e) => setRecDate(e.target.value)} className={`${INPUT} font-mono`} />
            </div>
          )}
          <div>
            <label className={LBL}>ยอดเงินก่อนภาษี (บาท) *</label>
            <AS400AmountInput value={parseFloat(befVat) || 0} onChange={(val) => setBefVat(String(val))} className={`${INPUT} text-right font-mono`} />
          </div>
          <div>
            <label className={LBL}>ภาษีมูลค่าเพิ่ม (บาท)</label>
            <AS400AmountInput value={parseFloat(vatAmt) || 0} onChange={(val) => setVatAmt(String(val))} className={`${INPUT} text-right font-mono`} />
          </div>
          <div>
            <label className={LBL}>ยอดรวมทั้งสิ้น (บาท)</label>
            <div className="h-7 px-2 rounded border border-slate-200 bg-slate-100 flex items-center justify-end font-mono font-bold text-blue-700">
              {fmtMoney(totalCalc)}
            </div>
          </div>
          {prog === "mrm210" && (
            <div>
              <label className={LBL}>ต้นทุนอะไหล่ (บาท)</label>
              <AS400AmountInput value={parseFloat(costAmt) || 0} onChange={(val) => setCostAmt(String(val))} className={`${INPUT} text-right font-mono`} />
            </div>
          )}
          {prog === "mrm220" && (
            <>
              <div>
                <label className={LBL}>ต้นทุนอะไหล่ (บาท)</label>
                <AS400AmountInput value={parseFloat(partsCost) || 0} onChange={(val) => setPartsCost(String(val))} className={`${INPUT} text-right font-mono`} />
              </div>
              <div>
                <label className={LBL}>ต้นทุนวัสดุ/ตกแต่ง (บาท)</label>
                <AS400AmountInput value={parseFloat(accCost) || 0} onChange={(val) => setAccCost(String(val))} className={`${INPUT} text-right font-mono`} />
              </div>
            </>
          )}

          {isLocked && (
            <div className="sm:col-span-2 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 font-semibold">
              งวดเดือนนี้ถูกประมวลผลโอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถบันทึกเปลี่ยนแปลงได้
            </div>
          )}
          {formError && (
            <div className="sm:col-span-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-7 px-3 rounded border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer">
            ยกเลิก (F12)
          </button>
          <button type="button" disabled={saving || isLocked} onClick={handleSave} className="h-7 px-4 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
            {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
          </button>
        </div>
      </div>
    </div>
  )
}
