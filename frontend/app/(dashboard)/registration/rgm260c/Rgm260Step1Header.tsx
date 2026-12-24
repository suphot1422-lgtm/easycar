"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { Rgm260Bank, Rgm260Options, Rgm260ReceiptDetail } from "./types"
import { CustomerHit } from "./Rgm260LookupModals"

const ERR_CLS = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"

interface Props {
  options: Rgm260Options
  editDetail: Rgm260ReceiptDetail | null
  companyCode: string
  setCompanyCode: (v: string) => void
  branchCode: string
  setBranchCode: (v: string) => void
  periodMmyy: string
  setPeriodMmyy: (v: string) => void
  receiptDate: string
  setReceiptDate: (v: string) => void
  custType: string
  setCustType: (v: string) => void
  customerCode: string
  setCustomerCode: (v: string) => void
  customerName: string
  setCustomerName: (v: string) => void
  customerAddress: string
  setCustomerAddress: (v: string) => void
  paymentMethod: string
  setPaymentMethod: (v: string) => void
  amount: string
  setAmount: (v: string) => void
  payInType: string
  setPayInType: (v: string) => void
  bankCode: string
  setBankCode: (v: string) => void
  chequeNo: string
  setChequeNo: (v: string) => void
  chequeDueDate: string
  setChequeDueDate: (v: string) => void
  refTransferNo: string
  setRefTransferNo: (v: string) => void
  notes: string
  setNotes: (v: string) => void
  errFields: Set<string>
  clearErr: (k: string) => void
  onOpenCustomerModal: () => void
}

export function Rgm260Step1Header({
  options, editDetail, companyCode, setCompanyCode, branchCode, setBranchCode,
  periodMmyy, setPeriodMmyy, receiptDate, setReceiptDate, custType, setCustType,
  customerCode, setCustomerCode, customerName, setCustomerName, customerAddress, setCustomerAddress,
  paymentMethod, setPaymentMethod, amount, setAmount, payInType, setPayInType,
  bankCode, setBankCode, chequeNo, setChequeNo, chequeDueDate, setChequeDueDate,
  refTransferNo, setRefTransferNo, notes, setNotes, errFields, clearErr, onOpenCustomerModal,
}: Props) {
  const branchChoices = options.branches.filter((b) => b.company_code === companyCode)
  const lockedCustType = companyCode === "88"
  const [bankDisplay, setBankDisplay] = useState("")

  useEffect(() => {
    const found = options.banks.find((b) => b.code === bankCode)
    setBankDisplay(found ? `${found.code} — ${found.name}` : bankCode)
  }, [bankCode, options.banks])

  const fetchCustomers = useCallback(async (q: string): Promise<AS400LiveSearchOption<CustomerHit>[]> => {
    const grp = lockedCustType ? "INDIVIDUAL" : (custType === "1" ? "INDIVIDUAL" : "CORPORATE")
    const res = await fetch(`/api/v1/registration/lookups/customers?q=${encodeURIComponent(q)}&customer_group=${grp}&limit=20`)
    const data = await res.json()
    return (data.items || []).map((c: CustomerHit) => ({
      key: c.customer_code,
      code: c.customer_code_formatted || c.customer_code,
      label: c.customer_name,
      sublabel: c.customer_type,
      raw: c,
    }))
  }, [lockedCustType, custType])

  const fetchBanks = useCallback(async (q: string): Promise<AS400LiveSearchOption<Rgm260Bank>[]> => {
    const ql = q.trim().toLowerCase()
    return options.banks
      .filter((b) => !ql || b.code.toLowerCase().startsWith(ql) || b.name.toLowerCase().includes(ql))
      .slice(0, 25)
      .map((b) => ({ key: b.code, code: b.code, label: b.name, sublabel: b.gl_acct, raw: b }))
  }, [options.banks])

  const hasErr = (k: string) => errFields.has(k)

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 space-y-2 shadow-sm text-xs">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
          <select
            disabled={Boolean(editDetail)}
            value={companyCode}
            onChange={(e) => {
              const nextCmp = e.target.value
              setCompanyCode(nextCmp)
              setBranchCode("00")
              if (nextCmp === "88") setCustType("1")
            }}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs disabled:bg-slate-50"
          >
            {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</label>
          <select
            disabled={Boolean(editDetail)}
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs disabled:bg-slate-50"
          >
            {branchChoices.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่รับเงิน *</label>
          <div className="flex-1 min-w-0">
            <AS400DatePicker
              value={receiptDate}
              onChange={(v) => { setReceiptDate(v); clearErr("receiptDate") }}
              className={`w-full h-7 ${hasErr("receiptDate") ? ERR_CLS : ""}`}
            />
          </div>
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">งวดบัญชี</label>
          <Input
            value={periodMmyy}
            maxLength={5}
            onChange={(e) => { setPeriodMmyy(e.target.value); clearErr("periodMmyy") }}
            placeholder="ดด/ปป"
            className={`h-7 flex-1 min-w-0 text-xs font-mono ${hasErr("periodMmyy") ? ERR_CLS : ""}`}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภทลูกค้า</label>
          <select
            disabled={lockedCustType}
            value={lockedCustType ? "1" : custType}
            onChange={(e) => {
              setCustType(e.target.value)
              setCustomerCode("")
              setCustomerName("")
              setCustomerAddress("")
            }}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs disabled:bg-slate-50"
          >
            <option value="1">1 — บุคคลธรรมดา</option>
            <option value="2">2 — นิติบุคคล / บริษัท</option>
          </select>
        </div>

        <div className="md:col-span-6 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">รหัสลูกค้า *</label>
          <div className="flex-1 min-w-0">
            <AS400LiveSearchInput<CustomerHit>
              value={customerCode}
              displayValue={customerName ? `${customerCode} — ${customerName}` : customerCode}
              onChange={(val) => {
                setCustomerCode(val)
                setCustomerName("")
                setCustomerAddress("")
                clearErr("customer")
              }}
              onSelect={(opt) => {
                setCustomerCode(opt.raw.customer_code)
                setCustomerName(opt.raw.customer_name)
                if (opt.raw.customer_group === "CORPORATE" && !lockedCustType) setCustType("2")
                else setCustType("1")
                clearErr("customer")
              }}
              fetchOptions={fetchCustomers}
              onOpenLookup={onOpenCustomerModal}
              buttonStyle="none"
              placeholder="พิมพ์รหัสหรือชื่อลูกค้า..."
              inputClassName={`h-7 text-xs ${hasErr("customer") ? ERR_CLS : ""}`}
            />
          </div>
          <Button type="button" size="sm" className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0" onClick={onOpenCustomerModal}>
            <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
          </Button>
          {customerCode && (
            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs shrink-0" onClick={() => { setCustomerCode(""); setCustomerName(""); setCustomerAddress("") }}>
              <X className="w-3 h-3 mr-0.5" /> ล้าง
            </Button>
          )}
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ยอดรับรวม *</label>
          <AS400AmountInput
            value={parseFloat(amount) || 0}
            onChange={(val) => { setAmount(String(val)); clearErr("amount") }}
            className={`h-7 flex-1 min-w-0 text-xs text-right font-mono font-semibold ${hasErr("amount") ? ERR_CLS : ""}`}
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วิธีรับเงิน</label>
          <select
            value={paymentMethod}
            onChange={(e) => {
              const pm = e.target.value
              setPaymentMethod(pm)
              clearErr("payInType")
              clearErr("chequeNo")
              clearErr("chequeDueDate")
              if (pm === "1" || pm === "4") {
                setPayInType("")
                setChequeNo("")
                setChequeDueDate("")
              }
            }}
            className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs"
          >
            <option value="1">1 — เงินสด</option>
            <option value="2">2 — โอนเงิน</option>
            <option value="3">3 — เช็ค</option>
            <option value="4">4 — บัตรเครดิต</option>
          </select>
        </div>

        <div className="md:col-span-4 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ธนาคาร/บัญชี *</label>
          <div className="flex-1 min-w-0">
            <AS400LiveSearchInput<Rgm260Bank>
              value={bankCode}
              displayValue={bankDisplay}
              onChange={(val) => {
                setBankCode(val.toUpperCase())
                setBankDisplay(val.toUpperCase())
                clearErr("bankCode")
              }}
              onSelect={(opt) => {
                setBankCode(opt.raw.code)
                setBankDisplay(`${opt.raw.code} — ${opt.raw.name}`)
                clearErr("bankCode")
              }}
              fetchOptions={fetchBanks}
              maxLength={3}
              uppercase
              placeholder="พิมพ์รหัสหรือชื่อธนาคาร..."
              inputClassName={`h-7 text-xs ${hasErr("bankCode") ? ERR_CLS : ""}`}
            />
          </div>
        </div>

        {(paymentMethod === "2" || paymentMethod === "3") ? (
          <>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เขต *</label>
              <select
                value={payInType}
                onChange={(e) => { setPayInType(e.target.value); clearErr("payInType") }}
                className={`h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs ${hasErr("payInType") ? ERR_CLS : ""}`}
              >
                <option value="">เลือก</option>
                <option value="L">ในเขต</option>
                <option value="U">ต่างจังหวัด</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขเช็ค/โอน *</label>
              <Input
                value={chequeNo}
                maxLength={8}
                onChange={(e) => { setChequeNo(e.target.value); clearErr("chequeNo") }}
                className={`h-7 flex-1 min-w-0 text-xs font-mono ${hasErr("chequeNo") ? ERR_CLS : ""}`}
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่เช็ค *</label>
              <div className="flex-1 min-w-0">
                <AS400DatePicker
                  value={chequeDueDate}
                  onChange={(v) => { setChequeDueDate(v); clearErr("chequeDueDate") }}
                  className={`w-full h-7 ${hasErr("chequeDueDate") ? ERR_CLS : ""}`}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="md:col-span-5" />
        )}

        <div className="md:col-span-3 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขอ้างอิงโอน</label>
          <Input
            value={refTransferNo}
            maxLength={20}
            onChange={(e) => setRefTransferNo(e.target.value)}
            className="h-7 flex-1 min-w-0 text-xs font-mono"
          />
        </div>

        <div className="md:col-span-6 flex items-center gap-2 min-w-0">
          <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">รายละเอียด</label>
          <Input
            value={notes}
            maxLength={50}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={companyCode === "88" ? "ว่างไว้ระบบเติม รับเงินค่าทะเบียน + ชื่อลูกค้า อัตโนมัติ" : "รายละเอียดประกอบใบรับเงิน"}
            className="h-7 flex-1 min-w-0 text-xs"
          />
        </div>
      </div>

      {(customerName || customerAddress) && (
        <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-1 text-[11px] text-slate-600">
          <span><strong className="text-slate-700">ชื่อลูกค้า:</strong> {customerName || "-"}</span>
          {customerAddress && <span><strong className="text-slate-700">ที่อยู่:</strong> {customerAddress}</span>}
        </div>
      )}
    </div>
  )
}
